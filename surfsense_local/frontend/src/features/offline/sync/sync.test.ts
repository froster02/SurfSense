import "fake-indexeddb/auto"
import { IDBFactory } from "fake-indexeddb"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

import { StorageFullError } from "../device-database"
import { SignedOutError, type DeviceKey } from "../device-key"
import {
  DeviceLockedError,
  deviceStore,
  RecordChangedError,
  type DeviceStore,
} from "../device-store"
import {
  createRecord,
  deleteRecord,
  editRecord,
  EditTooLongError,
  resolveConflict,
} from "./change-record"
import type { Operation, ServerRecord } from "./operation"
import { discardRefused } from "./refused-edit"
import { joinRecovered, sync } from "./sync"
import { readRecords } from "./synced-records"

// The server's own rules are tested where they are, in modules/sync. Here it
// only says what the test tells it to.
const OWNER = 1001
const HISTORY = "history-1"

const session =
  (over: Partial<DeviceKey> = {}) =>
  async (): Promise<DeviceKey> => ({
    key: btoa("k".repeat(32)),
    owner: OWNER,
    expiresInSeconds: 3600,
    ...over,
  })

type Answer = { status?: number; body?: unknown }
const applied = (record: ServerRecord) => (id: string) => ({
  body: { id, outcome: "applied", record },
})
const conflict = (record: ServerRecord) => (id: string) => ({
  body: { id, outcome: "conflict", record },
})
const record = (over: Partial<ServerRecord> = {}): ServerRecord => ({
  id: "r1",
  version: 1,
  deleted: false,
  fields: { title: "a", done: false },
  ...over,
})

let store: DeviceStore
let answers: ((id: string) => Answer | Promise<Answer>)[]
let changes: { records: ServerRecord[]; after: number; history: string }
let sent: { id: string; iv: string; data: string; history: string }[]

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  answers = []
  sent = []
  changes = { records: [], after: 0, history: HISTORY }
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: { request: (_: string, work: () => unknown) => work() },
  })
  vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
    if (path.startsWith("/api/sync/rehearsal/records"))
      return Response.json({ owner: OWNER, more: false, ...changes })
    const body = JSON.parse(String(init?.body))
    sent.push(body)
    const next = answers.shift()
    if (!next) throw new TypeError("offline")
    const { status = 200, body: given } = await next(body.id)
    return Response.json(given ?? null, { status })
  })
  store = deviceStore("sync-test")
  await store.unlock(session())
})
afterEach(async () => {
  await store.close()
  vi.unstubAllGlobals()
})

const waiting = async () =>
  (await store.edits()).map(({ value }) => value as Operation)
const shown = async () => (await readRecords(store)).records
/** The record as the server has it, taken in by this device. */
async function known(given = record()) {
  changes = { ...changes, records: [given], after: given.version }
  expect(await sync(store, session())).toBe("done")
  return (await shown())[0]
}

test("a change is shown at once and leaves the device only when decided", async () => {
  const id = await createRecord(store, { title: "a" })
  expect(await shown()).toEqual([
    { id, version: 0, fields: { title: "a" }, waiting: true },
  ])
  expect(await sync(store, session())).toBe("offline")
  expect(await waiting()).toHaveLength(1)

  answers = [applied(record({ id, fields: { title: "a" } }))]
  expect(await sync(store, session())).toBe("done")
  expect(await waiting()).toEqual([])
  expect(await shown()).toEqual([
    { id, version: 1, fields: { title: "a" }, waiting: false },
  ])
  // The lost answer's repeat was the same operation to the last byte.
  expect(sent).toHaveLength(2)
  expect(sent[1]).toEqual(sent[0])
  expect(JSON.stringify(sent)).not.toContain("title")
})

test.each([
  ["a gateway's error", () => ({ status: 502 })],
  ["a page of something else", () => ({ body: { hello: 1 } })],
  ["an answer about another edit", () => applied(record())("another")],
  ["a missing route", () => ({ status: 404 })],
])("%s keeps the edit", async (_, answer) => {
  await createRecord(store, { title: "a" })
  answers = [answer]
  expect(await sync(store, session())).toBe("offline")
  expect(await waiting()).toHaveLength(1)
  expect((await store.status()).state).toBe("open")
})

test("edits go in order, each after the session was proved", async () => {
  const seen = await known()
  for (const title of ["b", "c", "d"])
    await editRecord(store, { ...seen, fields: seen.fields }, { title })
  const asked = vi.fn(session())
  const proofs: number[] = []
  const answer = (id: string) => {
    proofs.push(asked.mock.calls.length)
    return applied(record({ version: 2 }))(id)
  }
  const ids = (await waiting()).map(({ id }) => id)
  answers = [answer, answer]
  expect(await sync(store, asked)).toBe("offline")
  expect(sent.map(({ id }) => id)).toEqual(ids)
  expect(proofs).toEqual([2, 3])
  expect((await waiting()).map(({ id }) => id)).toEqual(ids.slice(2))
})

describe("nothing is sent and the device locks", () => {
  test("for a session revoked between two edits", async () => {
    await createRecord(store, { title: "a" })
    await createRecord(store, { title: "b" })
    let asked = 0
    const revoked = async () => {
      if (++asked > 2) throw new SignedOutError()
      return session()()
    }
    answers = [applied(record())]
    expect(await sync(store, revoked)).toBe("signed-out")
    expect(sent).toHaveLength(1)
    expect(await store.status()).toEqual({ state: "locked", waiting: 1 })
    expect(await sync(store, revoked)).toBe("signed-out")
    expect(asked).toBe(3)
  })

  test.each([
    ["another owner", { owner: 2002 }],
    ["another installation", { key: btoa("w".repeat(32)) }],
  ])("for %s", async (_, given) => {
    await createRecord(store, { title: "a" })
    expect(await sync(store, session(given))).toBe("mismatch")
    expect(sent).toEqual([])
    expect(await store.status()).toEqual({ state: "locked", waiting: 1 })
  })

  test.each([401, 403])("for the server's own %s", async (status) => {
    await createRecord(store, { title: "a" })
    answers = [() => ({ status })]
    expect(await sync(store, session())).toBe("signed-out")
    expect(await store.status()).toEqual({ state: "locked", waiting: 1 })
  })
})

test("a lock while the server decides keeps the edit for the next time", async () => {
  await createRecord(store, { title: "a" })
  answers = [
    async (id) => {
      await store.lock()
      return applied(record())(id)
    },
  ]
  expect(await sync(store, session())).toBe("signed-out")
  await store.unlock(session())
  expect(await waiting()).toHaveLength(1)
})

test("a refused edit stays, and holds back only its own record", async () => {
  const seen = await known()
  await editRecord(store, seen, { title: "b" })
  await editRecord(store, seen, { done: true })
  const other = await createRecord(store, { title: "x" })
  answers = [
    () => ({ status: 422 }),
    applied(record({ id: other, fields: { title: "x" } })),
  ]
  expect(await sync(store, session())).toBe("undecided")
  expect(sent).toHaveLength(2)
  expect((await waiting()).map(({ record }) => record)).toEqual(["r1", "r1"])
})

test("another history is not mixed with this one", async () => {
  await known()
  await createRecord(store, { title: "x" })
  changes = { records: [], after: 0, history: "history-2" }
  expect(await sync(store, session())).toBe("other-history")
  expect(sent).toEqual([])
  expect(await shown()).toHaveLength(2)
  expect(await waiting()).toHaveLength(1)
})

describe("joining a server restored from a backup", () => {
  /** What the backup held, under a new identity. */
  const recover = (records: ServerRecord[], after = 1) => {
    changes = { records, after, history: "history-2" }
  }
  const join = () => joinRecovered(store, session())
  const conflicts = async () => (await readRecords(store)).conflicts

  test("takes its records, and the next sync goes on from there", async () => {
    await known()
    recover([record(), record({ id: "r2", fields: { title: "other" } })])
    expect(await sync(store, session())).toBe("other-history")
    expect(await join()).toBe("done")
    expect((await shown()).map(({ id }) => id)).toEqual(["r1", "r2"])
    expect(await sync(store, session())).toBe("done")
  })

  test("asks about a change the backup does not have", async () => {
    await known(record({ version: 3, fields: { title: "late", done: true } }))
    recover([record({ version: 1, fields: { title: "early", by: "phone" } })])
    expect(await join()).toBe("undecided")
    expect(sent).toEqual([])
    const [asked] = await conflicts()
    expect(asked.fields).toEqual(["title", "by", "done"])
    await resolveConflict(store, asked, {
      title: "mine",
      by: "theirs",
      done: "mine",
    })
    const [{ base, was, set }] = await waiting()
    expect(base).toBe(1)
    expect(was).toEqual({ title: "early", done: null })
    expect(set).toEqual({ title: "late", done: true })
  })

  test("asks about a record made after the backup, and can bring it back", async () => {
    await known()
    recover([], 0)
    expect(await join()).toBe("undecided")
    const [asked] = await conflicts()
    expect(asked.fields).toBeNull()
    await resolveConflict(store, asked, "mine")
    expect(await waiting()).toMatchObject([
      { kind: "edit", base: 0, was: {}, set: { title: "a", done: false } },
    ])
  })

  test("asks about a deletion the backup does not have", async () => {
    await known(record({ version: 2, deleted: true, fields: {} }))
    recover([record()])
    expect(await join()).toBe("undecided")
    const [asked] = await conflicts()
    expect(asked.operation.kind).toBe("delete")
    await resolveConflict(store, asked, "mine")
    expect(await waiting()).toMatchObject([
      { kind: "delete", base: 1, was: { title: "a", done: false } },
    ])
  })

  test("the same version with other content is another change", async () => {
    await known(record({ version: 2, fields: { title: "mine" } }))
    recover([record({ version: 2, fields: { title: "theirs" } })])
    expect(await join()).toBe("undecided")
    expect((await conflicts())[0].fields).toEqual(["title"])
  })

  test("a server that is further on is taken at its word", async () => {
    await known()
    recover([record({ version: 4, fields: { title: "newer" } })])
    expect(await join()).toBe("done")
    expect((await shown())[0].fields).toEqual({ title: "newer" })
  })

  test("waiting edits go to it as they were made", async () => {
    const seen = await known()
    await editRecord(store, seen, { title: "b" })
    await createRecord(store, { title: "new" })
    const before = await waiting()
    recover([record()])
    answers = [applied(record({ version: 2 })), applied(record({ id: "n" }))]
    expect(await join()).toBe("done")
    expect(sent.map(({ id }) => id)).toEqual(before.map(({ id }) => id))
    expect(sent.every(({ history }) => history === "history-2")).toBe(true)
  })

  test("waiting edits of a record in question become part of the question", async () => {
    const seen = await known(record({ version: 3, fields: { title: "late" } }))
    await editRecord(store, seen, { title: "later" })
    recover([record({ fields: { title: "early" } })])
    expect(await join()).toBe("undecided")
    expect(sent).toEqual([])
    const [asked, ...more] = await conflicts()
    expect(more).toEqual([])
    expect(asked.operation.set).toEqual({ title: "later" })
  })

  test("a conflict with the store that is gone is decided anew", async () => {
    const seen = await known()
    await editRecord(store, seen, { title: "b" })
    const other = record({ version: 2, fields: { title: "c", done: false } })
    answers = [conflict(other)]
    expect(await sync(store, session())).toBe("undecided")
    // The other device's change is in the backup too, so it is asked again.
    recover([other])
    answers = [conflict(other)]
    expect(await join()).toBe("undecided")
    expect(await conflicts()).toHaveLength(1)
    expect(sent).toHaveLength(2)
  })

  test("an edit made while it is read is kept", async () => {
    await known()
    recover([record()])
    const edits = store.edits
    let asked = 0
    store.edits = async () => {
      const found = await edits()
      if (++asked === 1) await createRecord(store, { title: "meanwhile" })
      return found
    }
    expect(await join()).toBe("offline")
    expect((await waiting()).map(({ set }) => set)).toEqual([
      { title: "meanwhile" },
    ])
  })

  test("without an answer, or signed out, nothing changes", async () => {
    await known()
    const place = await store.read("sync")
    vi.stubGlobal("fetch", async () => Response.json(null, { status: 503 }))
    expect(await join()).toBe("offline")
    expect(await store.read("sync")).toEqual(place)
    expect(await shown()).toHaveLength(1)
    const ended = async () => {
      throw new SignedOutError()
    }
    expect(await joinRecovered(store, ended)).toBe("signed-out")
  })
})

test("a form opened before a change says what it saw", async () => {
  const seen = await known()
  await known(record({ version: 2, fields: { title: "theirs", done: true } }))
  await editRecord(store, seen, { title: "mine", done: false })
  expect(await waiting()).toMatchObject([
    { base: 1, was: { title: "a" }, set: { title: "mine" } },
  ])
  // The other field is shown as it is now.
  expect((await shown())[0].fields).toEqual({ title: "mine", done: true })
  await editRecord(store, seen, { title: "a" })
  expect(await waiting()).toHaveLength(1)
})

describe("a conflict", () => {
  const theirs = record({
    version: 3,
    fields: { title: "theirs", done: false, note: "n" },
  })

  async function arise() {
    const seen = await known()
    await editRecord(store, seen, { title: "mine", done: true })
    answers = [conflict(theirs)]
    expect(await sync(store, session())).toBe("undecided")
    return (await readRecords(store)).conflicts[0]
  }

  test("waits for the person, and is not sent again", async () => {
    const found = await arise()
    expect(found).toMatchObject({ theirs, fields: ["title"] })
    expect(await sync(store, session())).toBe("undecided")
    expect(sent).toHaveLength(1)
    expect(await waiting()).toHaveLength(1)
  })

  test("kept as mine, it is a new edit of what the person was shown", async () => {
    const found = await arise()
    expect(await resolveConflict(store, found, "mine")).toBe(true)
    const [next] = await waiting()
    expect(next).toMatchObject({
      base: 3,
      was: { title: "theirs", done: false },
      set: { title: "mine", done: true },
    })
    expect(next.id).not.toBe(found.operation.id)
    // A second tab deciding the same one is told so.
    expect(await resolveConflict(store, found, "theirs")).toBe(false)
    expect(await waiting()).toEqual([next])
  })

  test("kept as theirs, the rest of the edit still goes", async () => {
    const found = await arise()
    await expect(resolveConflict(store, found, {})).rejects.toThrow()
    await resolveConflict(store, found, { title: "theirs" })
    expect(await waiting()).toMatchObject([
      { was: { done: false }, set: { done: true } },
    ])
    expect((await shown())[0].fields).toEqual({
      title: "theirs",
      done: true,
      note: "n",
    })
  })

  test("answered on values that are not the latest stays open", async () => {
    const stale = await arise()
    const newer = { ...theirs, version: 4, fields: { title: "newest" } }
    // Another tab took it in while this one still showed the old value.
    const other = deviceStore("sync-test")
    changes = { ...changes, records: [newer], after: 4 }
    expect(await sync(other, session())).toBe("undecided")
    await other.close()
    const before = await waiting()
    for (const side of ["mine", "theirs"] as const)
      await expect(resolveConflict(store, stale, side)).rejects.toThrow(
        RecordChangedError
      )
    expect(await waiting()).toEqual(before)

    const [current] = (await readRecords(store)).conflicts
    expect(current).toMatchObject({ theirs: newer })
    expect(await resolveConflict(store, current, "mine")).toBe(true)
    expect(await waiting()).toMatchObject([
      { base: 4, was: { title: "newest" } },
    ])
  })

  test("sees a newer value that arrives while the answer is being written", async () => {
    const stale = await arise()
    const encrypt = crypto.subtle.encrypt.bind(crypto.subtle)
    let raced = false
    const writing = vi
      .spyOn(crypto.subtle, "encrypt")
      .mockImplementation(async (...given) => {
        if (!raced) {
          raced = true
          await store.save({ "record:r1": { ...theirs, version: 4 } })
        }
        return encrypt(...given)
      })
    await expect(resolveConflict(store, stale, "mine")).rejects.toThrow(
      RecordChangedError
    )
    writing.mockRestore()
    expect((await readRecords(store)).conflicts).toHaveLength(1)
  })

  test("cannot be settled once the device was locked", async () => {
    const found = await arise()
    await store.leave()
    await expect(resolveConflict(store, found, "theirs")).rejects.toThrow(
      DeviceLockedError
    )
    await store.unlock(session())
    expect((await readRecords(store)).conflicts).toEqual([found])
  })

  test("over the same values is no question", async () => {
    const seen = await known()
    await editRecord(store, seen, { title: "mine" })
    const agreed = record({ version: 2, fields: { title: "mine" } })
    answers = [conflict(agreed)]
    expect(await sync(store, session())).toBe("done")
    expect(await waiting()).toEqual([])
  })

  test("without news in it asks about all of it", async () => {
    const seen = await known()
    await editRecord(store, seen, { title: "mine" })
    answers = [conflict(record({ version: 0 }))]
    expect(await sync(store, session())).toBe("undecided")
    expect((await readRecords(store)).conflicts[0].fields).toEqual(["title"])
  })
})

describe("a deletion", () => {
  const mark = record({ version: 2, deleted: true, fields: {} })

  test("elsewhere removes the record here", async () => {
    await known()
    changes = { ...changes, records: [mark], after: 2 }
    expect(await sync(store, session())).toBe("done")
    expect(await shown()).toEqual([])
  })

  test("elsewhere of a record edited here asks, and only a yes restores it", async () => {
    const seen = await known()
    await editRecord(store, seen, { title: "mine" })
    answers = [conflict(mark)]
    expect(await sync(store, session())).toBe("undecided")
    const [found] = (await readRecords(store)).conflicts
    expect(found.fields).toBeNull()
    await resolveConflict(store, found, "mine")
    expect(await waiting()).toMatchObject([
      { kind: "restore", base: 2, set: { title: "mine", done: false } },
    ])
  })

  test("accepted over an edit drops the edit", async () => {
    const seen = await known()
    await editRecord(store, seen, { title: "mine" })
    answers = [conflict(mark)]
    await sync(store, session())
    const [found] = (await readRecords(store)).conflicts
    await resolveConflict(store, found, "theirs")
    expect(await waiting()).toEqual([])
    expect(await shown()).toEqual([])
  })

  test("here of a record changed elsewhere asks with what it is now", async () => {
    const seen = await known()
    await deleteRecord(store, seen)
    expect(await shown()).toEqual([])
    const now = record({ version: 2, fields: { title: "news", done: false } })
    answers = [conflict(now)]
    expect(await sync(store, session())).toBe("undecided")
    const [found] = (await readRecords(store)).conflicts
    await resolveConflict(store, found, "mine")
    expect(await waiting()).toMatchObject([
      { kind: "delete", base: 2, was: now.fields },
    ])
  })
})

test("a device too full to keep the answer says so, and keeps the edit", async () => {
  await createRecord(store, { title: "a" })
  answers = [applied(record())]
  const full = {
    ...store,
    settle: () => Promise.reject(new StorageFullError()),
  }
  expect(await sync(full, session())).toBe("full")
  expect(await waiting()).toHaveLength(1)
})

test("a change too long for the server is refused before it is kept", async () => {
  const seen = await known()
  const title = "x".repeat(400_000)
  await expect(createRecord(store, { title })).rejects.toThrow(EditTooLongError)
  await expect(editRecord(store, seen, { title })).rejects.toThrow(
    EditTooLongError
  )
  expect(await waiting()).toEqual([])
  // Counted in bytes, as the server does.
  await expect(
    createRecord(store, { title: "ह".repeat(140_000) })
  ).rejects.toThrow(EditTooLongError)
  // A long note changed as a whole holds its text twice, before and after.
  await createRecord(store, { title: "x".repeat(380_000) })
  expect(await waiting()).toHaveLength(1)
})

describe("an edit the server refuses", () => {
  test("is shown as refused, sent again at the next sync, and then forgotten", async () => {
    await createRecord(store, { title: "refused" })
    answers = [() => ({ status: 422 })]
    expect(await sync(store, session())).toBe("undecided")
    const { refused, conflicts } = await readRecords(store)
    expect(refused.map(({ operation }) => operation.set)).toEqual([
      { title: "refused" },
    ])
    expect(conflicts).toEqual([])

    answers = [applied(record({ id: refused[0].operation.record }))]
    expect(await sync(store, session())).toBe("done")
    expect((await readRecords(store)).refused).toEqual([])
    expect(sent[1].id).toBe(sent[0].id)
  })

  test("can be discarded alone: a later edit of the record is kept", async () => {
    changes = { ...changes, records: [record()], after: 1 }
    answers = [() => ({ status: 422 })]
    await sync(store, session())
    const [seen] = (await readRecords(store)).records
    await editRecord(store, seen, { title: "b" })
    const [again] = (await readRecords(store)).records
    await editRecord(store, again, { done: true })
    expect(await sync(store, session())).toBe("undecided")

    const [refused] = (await readRecords(store)).refused
    expect(await discardRefused(store, refused)).toBe(true)
    expect(await discardRefused(store, refused)).toBe(false)
    const { records } = await readRecords(store)
    expect(records[0].fields).toEqual({ title: "a", done: true })
  })

  test("that turns into a conflict is only asked about once", async () => {
    await createRecord(store, { title: "mine" })
    answers = [() => ({ status: 409 })]
    await sync(store, session())
    const [{ operation }] = (await readRecords(store)).refused
    answers = [conflict(record({ id: operation.record }))]
    await sync(store, session())
    const { refused, conflicts } = await readRecords(store)
    expect(refused).toEqual([])
    expect(conflicts).toHaveLength(1)
  })
})
