import "fake-indexeddb/auto"
import { IDBFactory } from "fake-indexeddb"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { StorageFullError } from "./device-database"
import { SignedOutError, type DeviceKey } from "./device-key"
import {
  DeviceLockedError,
  deviceStore,
  type DeviceStore,
} from "./device-store"
import { download, readyCopy } from "./download"

const DAY = 24 * 60 * 60_000
const START = Date.UTC(2026, 11, 27)
const NOTE = "invented private note 7f3a"
const OWNER = 1001

const keys: Record<string, string> = {
  right: btoa("k".repeat(32)),
  wrong: btoa("w".repeat(32)),
}
const session =
  (over: Partial<DeviceKey> = {}) =>
  async (): Promise<DeviceKey> => ({
    key: keys.right,
    owner: OWNER,
    expiresInSeconds: (30 * DAY) / 1000,
    ...over,
  })

const stores: DeviceStore[] = []
/** A tab, or the browser started again: nothing is shared but what is on disk. */
function tab(): DeviceStore {
  const store = deviceStore("device-test")
  stores.push(store)
  return store
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  vi.useFakeTimers({ toFake: ["Date"], now: START })
  // As the browser does it: one at a time under a name, also after a failure.
  const last = new Map<string, Promise<unknown>>()
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: {
      request: (name: string, work: () => Promise<unknown>) => {
        const mine = (last.get(name) ?? Promise.resolve()).then(work)
        last.set(
          name,
          mine.catch(() => undefined)
        )
        return mine
      },
    },
  })
})
afterEach(async () => {
  vi.useRealTimers()
  await Promise.all(stores.splice(0).map((store) => store.close()))
})

/** Everything on disk, as someone with the device but no key would read it. */
async function onDisk(): Promise<{ text: string; key: CryptoKey | undefined }> {
  const database = await new Promise<IDBDatabase>((resolve) => {
    const request = indexedDB.open("device-test")
    request.onsuccess = () => resolve(request.result)
  })
  let text = ""
  let key: CryptoKey | undefined
  for (const name of database.objectStoreNames) {
    const rows = await new Promise<unknown[]>((resolve) => {
      const request = database.transaction(name).objectStore(name).getAll()
      request.onsuccess = () => resolve(request.result)
    })
    const show = (value: unknown): string => {
      if (value instanceof ArrayBuffer || ArrayBuffer.isView(value))
        return new TextDecoder("latin1").decode(value as ArrayBuffer)
      if (Object.prototype.toString.call(value) === "[object CryptoKey]") {
        key = value as CryptoKey
        return "[key]"
      }
      if (typeof value === "object" && value !== null)
        return Object.entries(value)
          .map(([k, v]) => k + show(v))
          .join()
      return String(value)
    }
    text += rows.map(show).join()
  }
  database.close()
  return { text, key }
}

test("a database that could not be opened once is opened at the next try", async () => {
  const store = tab()
  const opening = vi.spyOn(indexedDB, "open").mockImplementationOnce(() => {
    const request = { error: new Error("busy") } as unknown as IDBOpenDBRequest
    queueMicrotask(() => request.onerror?.(new Event("error")))
    return request
  })
  await expect(store.status()).rejects.toThrow("busy")
  opening.mockRestore()
  await expect(store.status()).resolves.toMatchObject({ state: "new" })
})

test("a trusted device opens again after a restart, with no server", async () => {
  const first = tab()
  expect(await first.status()).toEqual({ state: "new", waiting: 0 })
  expect(await first.unlock(session())).toBe("open")
  await first.save({ note: { text: NOTE } }, { text: NOTE })
  await first.close()

  vi.setSystemTime(START + 5 * DAY)
  const again = tab()
  expect(await again.status()).toEqual({
    state: "open",
    expiresAt: START + 30 * DAY,
    waiting: 1,
  })
  expect(await again.read("note")).toEqual({ text: NOTE })
  expect(await again.edits()).toMatchObject([
    { id: expect.any(String), value: { text: NOTE } },
  ])
})

test("nothing readable is stored, and the key cannot be taken out", async () => {
  const store = tab()
  await store.unlock(session())
  await store.save({ note: NOTE }, { text: NOTE })
  const { text, key } = await onDisk()
  expect(text).not.toContain(NOTE)
  expect(text).not.toContain("invented")
  expect(text).not.toContain(keys.right)
  expect(key?.extractable).toBe(false)
  await expect(crypto.subtle.exportKey("raw", key!)).rejects.toThrow()
})

test("signing out locks every tab at once and keeps the edits encrypted", async () => {
  const [one, two] = [tab(), tab()]
  await one.unlock(session())
  await one.save({ note: NOTE }, NOTE)
  expect(await two.read("note")).toBe(NOTE)
  const told = new Promise((resolve) => two.onChange(resolve))

  await one.lock()
  expect(await told).toBe("locked")
  for (const store of [one, two, tab()]) {
    expect(await store.status()).toEqual({ state: "locked", waiting: 1 })
    await expect(store.read("note")).rejects.toThrow(DeviceLockedError)
    await expect(store.edits()).rejects.toThrow(DeviceLockedError)
    await expect(store.save({ note: "x" }, "x")).rejects.toThrow(
      DeviceLockedError
    )
  }
  const { text, key } = await onDisk()
  expect(key).toBeUndefined()
  expect(text).not.toContain(NOTE)

  expect(await two.unlock(session())).toBe("open")
  expect((await one.edits()).map((edit) => edit.value)).toEqual([NOTE])
})

test("it locks when the session ends, to the second, and drops the key", async () => {
  const store = tab()
  await store.unlock(session({ expiresInSeconds: 3600 }))
  await store.save({ note: NOTE }, NOTE)
  vi.setSystemTime(START + 3600_000 - 1)
  expect(await store.read("note")).toBe(NOTE)
  vi.setSystemTime(START + 3600_000)
  await expect(store.read("note")).rejects.toThrow(DeviceLockedError)
  expect((await onDisk()).key).toBeUndefined()
  // Going back to before the end does not help.
  vi.setSystemTime(START)
  expect(await store.status()).toEqual({ state: "locked", waiting: 1 })
})

test("time the server took to answer is not added to the session", async () => {
  const store = tab()
  await store.unlock(async () => {
    vi.setSystemTime(START + 8000)
    return session({ expiresInSeconds: 60 })()
  })
  expect((await store.status()).expiresAt).toBe(START + 60_000)
})

test("a clock set back locks it, a small correction does not", async () => {
  const store = tab()
  await store.unlock(session())
  vi.setSystemTime(START + 2 * DAY)
  expect((await store.status()).state).toBe("open")
  vi.setSystemTime(START + 2 * DAY - 30_000)
  expect((await store.status()).state).toBe("open")
  vi.setSystemTime(START + DAY)
  expect((await store.status()).state).toBe("locked")
  vi.setSystemTime(START + 2 * DAY)
  expect((await store.status()).state).toBe("locked")
})

test.each(["key", "authorization"])(
  "a missing %s locks it",
  async (missing) => {
    const store = tab()
    await store.unlock(session())
    await store.save({ note: NOTE }, NOTE)
    await tamper((device) => device.delete(missing))
    expect(await store.status()).toEqual({ state: "locked", waiting: 1 })
    expect((await onDisk()).key).toBeUndefined()
  }
)

test("an altered authorization, or one from another device, locks it", async () => {
  const store = tab()
  await store.unlock(session())
  await tamper((device, kept) =>
    device.put(
      { ...kept.authorization, data: new ArrayBuffer(48) },
      "authorization"
    )
  )
  expect((await store.status()).state).toBe("locked")

  await store.unlock(session())
  await tamper((device, kept) =>
    device.put({ ...kept.device, device: "another-device-0001" }, "device")
  )
  expect((await store.status()).state).toBe("locked")
})

async function tamper(
  change: (
    device: IDBObjectStore,
    kept: Record<"device" | "authorization", object>
  ) => void
) {
  const database = await new Promise<IDBDatabase>((resolve) => {
    const request = indexedDB.open("device-test")
    request.onsuccess = () => resolve(request.result)
  })
  const transaction = database.transaction("device", "readwrite")
  const store = transaction.objectStore("device")
  const kept = {} as Record<"device" | "authorization", object>
  for (const name of ["device", "authorization"] as const)
    store.get(name).onsuccess = (event) => {
      kept[name] = (event.target as IDBRequest).result
      if (name === "authorization") change(store, kept)
    }
  await new Promise((resolve) => (transaction.oncomplete = resolve))
  database.close()
}

test("another owner or another installation cannot open it or replace it", async () => {
  const store = tab()
  await store.unlock(session())
  await store.save({ note: NOTE }, NOTE)
  await store.lock()
  expect(await store.unlock(session({ owner: 2002 }))).toBe("other-owner")
  expect(await store.unlock(session({ key: keys.wrong }))).toBe("other-key")
  expect(await store.status()).toEqual({ state: "locked", waiting: 1 })
  expect(await store.unlock(session())).toBe("open")
  expect((await store.edits()).map((edit) => edit.value)).toEqual([NOTE])
})

test.each([
  ["another owner", { owner: 2002 }, "other-owner"],
  ["another installation's key", { key: keys.wrong }, "other-key"],
] as const)(
  "%s locks an open copy in every tab and keeps its edits",
  async (_, given, answer) => {
    const [one, two] = [tab(), tab()]
    await one.unlock(session())
    await one.save({ note: NOTE }, NOTE)
    for (const prove of [one.renew, one.unlock]) {
      const told = new Promise((resolve) =>
        two.onChange((change) => change === "locked" && resolve(change))
      )
      expect(await prove(session(given))).toBe(answer)
      expect(await told).toBe("locked")
      expect(await two.status()).toEqual({ state: "locked", waiting: 1 })
      expect((await onDisk()).key).toBeUndefined()
      expect(await one.unlock(session())).toBe("open")
    }
    expect((await two.edits()).map((edit) => edit.value)).toEqual([NOTE])
  }
)

test("a refusal locks every tab, no answer locks none", async () => {
  const [one, two] = [tab(), tab()]
  await one.unlock(session())
  const unreachable = async () => {
    throw new TypeError("offline")
  }
  await expect(one.renew(unreachable)).rejects.toThrow("offline")
  expect((await two.status()).state).toBe("open")
  const refused = async () => {
    throw new SignedOutError()
  }
  await expect(one.renew(refused)).rejects.toThrow(SignedOutError)
  expect((await two.status()).state).toBe("locked")
})

test("asking again neither opens a locked copy nor moves its end", async () => {
  const store = tab()
  await store.unlock(session({ expiresInSeconds: 120 }))
  expect(await store.renew(session())).toBe("open")
  expect((await store.status()).expiresAt).toBe(START + 120_000)
  const meanwhile = store.renew(async () => {
    await store.lock()
    return session()()
  })
  expect(await meanwhile).toBe("locked-meanwhile")
  await expect(store.renew(session())).rejects.toThrow(DeviceLockedError)
  expect((await store.status()).state).toBe("locked")
})

test("a sign-out while the server answers wins over the unlock", async () => {
  const store = tab()
  await store.unlock(session())
  const unlocked = store.unlock(async () => {
    await store.lock()
    return session()()
  })
  expect(await unlocked).toBe("locked-meanwhile")
  expect((await store.status()).state).toBe("locked")
})

/** A device with no room for the next `times` edits, once the record is written. */
async function fullFor(times: number, method: "add" | "put" = "add") {
  const database = await new Promise<IDBDatabase>((resolve) => {
    const request = indexedDB.open("device-test")
    request.onsuccess = () => resolve(request.result)
  })
  const edits = database
    .transaction("rehearsal-edits")
    .objectStore("rehearsal-edits")
  database.close()
  const prototype = Object.getPrototypeOf(edits) as IDBObjectStore
  const write = prototype[method]
  const spy = vi.spyOn(prototype, method).mockImplementation(function (
    this: IDBObjectStore,
    ...given
  ) {
    if (!this.name.startsWith("rehearsal-") || times-- <= 0)
      return write.apply(this, given)
    const { transaction } = this
    Object.defineProperty(transaction, "error", {
      get: () => new DOMException("full", "QuotaExceededError"),
    })
    // As a browser does it: the write is taken, and fails a moment later.
    queueMicrotask(() => transaction.abort())
    return write.apply(this, given)
  })
  return () => spy.mockRestore()
}

test("a write the browser has no room for keeps neither half", async () => {
  const store = tab()
  await store.unlock(session())
  await store.save({ note: "before" }, "before")
  const free = await fullFor(1)
  await expect(store.save({ note: "after" }, "after")).rejects.toThrow(
    StorageFullError
  )
  free()
  expect(await store.read("note")).toBe("before")
  expect((await store.edits()).map((edit) => edit.value)).toEqual(["before"])
})

test("an edit on a full device takes the room a download left for it", async () => {
  const store = tab()
  await store.unlock(session())
  await download(store, "v1", [{ a: 1 }])
  expect(await store.hasReserve()).toBe(true)
  const free = await fullFor(1)
  await store.save({ note: "after" }, "after")
  free()
  expect(await store.read("note")).toBe("after")
  expect((await store.edits()).map((edit) => edit.value)).toEqual(["after"])
  expect(await store.hasReserve()).toBe(false)
})

test("a download cut short is not ready, and keeps the edits", async () => {
  const store = tab()
  await store.unlock(session())
  await store.save({}, "waiting")
  await download(store, "v1", [{ a: 1 }, { b: 2 }])
  expect(await readyCopy(store)).toBe("v1")
  const cut = async function* () {
    yield { a: 3 }
    throw new TypeError("offline")
  }
  await expect(download(store, "v2", cut())).rejects.toThrow("offline")
  expect(await readyCopy(tab())).toBeNull()
  expect((await store.edits()).map((edit) => edit.value)).toEqual(["waiting"])
})

test.each([
  ["ends", null],
  ["fails", new TypeError("offline")],
])(
  "a download begun during one that %s waits, and leaves only its own records",
  async (_, failure) => {
    const [one, two] = [tab(), tab()]
    await one.unlock(session())
    let resume = () => {}
    const first = download(
      one,
      "one",
      (async function* () {
        yield { a: "one" }
        await new Promise<void>((resolve) => (resume = resolve))
        if (failure) throw failure
        yield { b: "one" }
      })()
    ).catch((error: unknown) => error)
    await vi.waitFor(async () => expect(await one.read("a")).toBe("one"))

    const second = download(two, "two", [{ a: "two", b: "two" }])
    // Longer than it would need if nothing held it back.
    await new Promise((later) => setTimeout(later, 50))
    expect(await two.read("a")).toBe("one")
    expect(await readyCopy(two)).toBeNull()

    resume()
    expect(await first).toBe(failure ?? undefined)
    await second
    expect([
      await readyCopy(one),
      await one.read("a"),
      await one.read("b"),
    ]).toEqual(["two", "two", "two"])
  }
)

test("a sign-out during a save or a read wins over it", async () => {
  const store = tab()
  await store.unlock(session())
  await store.save({ note: NOTE }, "kept")
  const encrypt = crypto.subtle.encrypt.bind(crypto.subtle)
  const during = vi
    .spyOn(crypto.subtle, "encrypt")
    .mockImplementationOnce(async (...given) => {
      await store.lock()
      return encrypt(...given)
    })
  await expect(store.save({ note: "late" }, "late")).rejects.toThrow(
    DeviceLockedError
  )
  during.mockRestore()
  await store.unlock(session())
  expect((await store.edits()).map((edit) => edit.value)).toEqual(["kept"])

  // The first decryption proves the authorization, the second opens the record.
  const decrypt = crypto.subtle.decrypt.bind(crypto.subtle)
  let opened = 0
  const reading = vi
    .spyOn(crypto.subtle, "decrypt")
    .mockImplementation(async (...given) => {
      if (++opened === 2) await store.lock()
      return decrypt(...given)
    })
  await expect(store.read("note")).rejects.toThrow(DeviceLockedError)
  reading.mockRestore()
})

test("an edit is settled with its record in one write, and only once", async () => {
  const [one, two] = [tab(), tab()]
  await one.unlock(session())
  for (const id of ["a", "b"]) await one.queue({ id, value: id })
  const next = { id: "a2", value: "again", local: { conflict: true } }
  expect(await one.settle("a", { r: 1 }, next)).toBe(true)
  // Another tab with an older answer changes nothing.
  expect(await two.settle("a", { r: 0 })).toBe(false)
  expect(await two.read("r")).toBe(1)
  // The follower kept its place in the order.
  expect(await two.edits()).toMatchObject([next, { id: "b", value: "b" }])
  expect(await two.settle("b")).toBe(true)

  await one.lock()
  await expect(two.settle("a2", { r: 2 })).rejects.toThrow(DeviceLockedError)
  await one.unlock(session())
  expect(await one.read("r")).toBe(1)
  expect(await one.edits()).toHaveLength(1)
})

test("the answer to an edit takes that room too, so a full device can still send", async () => {
  const store = tab()
  await store.unlock(session())
  await download(store, "v1", [{ a: 1 }])
  const id = await store.save({}, "waiting")
  const free = await fullFor(1, "put")
  expect(await store.settle(id!, { note: "decided" })).toBe(true)
  free()
  expect(await store.read("note")).toBe("decided")
  expect(await store.edits()).toEqual([])
  expect(await store.hasReserve()).toBe(false)
})

test("a copy left open does not hold up a newer version of the database", async () => {
  const store = tab()
  await store.unlock(session())
  const newer = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("device-test", 99)
    request.onsuccess = () => resolve(request.result)
    request.onblocked = () => reject(new Error("the open copy blocks it"))
  })
  newer.close()
})
