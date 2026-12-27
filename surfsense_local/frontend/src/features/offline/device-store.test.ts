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
import { replay } from "./replay"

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
  expect(await again.edits()).toEqual([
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
async function fullFor(times: number) {
  const database = await new Promise<IDBDatabase>((resolve) => {
    const request = indexedDB.open("device-test")
    request.onsuccess = () => resolve(request.result)
  })
  const edits = database.transaction("edits").objectStore("edits")
  database.close()
  const prototype = Object.getPrototypeOf(edits) as IDBObjectStore
  const add = prototype.add
  const spy = vi.spyOn(prototype, "add").mockImplementation(function (
    this: IDBObjectStore,
    ...given
  ) {
    if (times-- <= 0) return add.apply(this, given)
    const { transaction } = this
    Object.defineProperty(transaction, "error", {
      get: () => new DOMException("full", "QuotaExceededError"),
    })
    transaction.abort()
    return undefined as never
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

test("edits are sent in order, each once, after the session was proved", async () => {
  const store = tab()
  await store.unlock(session())
  for (const value of ["one", "two", "three"]) await store.save({}, value)
  const asked = vi.fn(session())
  const sent: unknown[] = []
  const send = async ({ value }: { value: unknown }) => {
    expect(asked).toHaveBeenCalledTimes(sent.length + 1)
    if (sent.length === 2) throw new TypeError("offline")
    sent.push(value)
  }
  expect(await replay(store, asked, send)).toBe("offline")
  expect(sent).toEqual(["one", "two"])
  expect((await store.edits()).map((edit) => edit.value)).toEqual(["three"])
})

test("a session revoked elsewhere sends nothing and locks the device", async () => {
  const store = tab()
  await store.unlock(session())
  await store.save({}, "one")
  await store.save({}, "two")
  let asked = 0
  const revokedAfterOne = async () => {
    if (++asked > 1) throw new SignedOutError()
    return session()()
  }
  const send = vi.fn(async () => {})
  expect(await replay(store, revokedAfterOne, send)).toBe("signed-out")
  expect(send).toHaveBeenCalledTimes(1)
  expect(await store.status()).toEqual({ state: "locked", waiting: 1 })
  // Locked, it does not even ask.
  expect(await replay(store, revokedAfterOne, send)).toBe("signed-out")
  expect(asked).toBe(2)
})

test("an unlock that turns out to be another owner's sends nothing", async () => {
  const store = tab()
  await store.unlock(session())
  await store.save({}, "one")
  const send = vi.fn(async () => {})
  expect(await replay(store, session({ owner: 2002 }), send)).toBe("refused")
  expect(send).not.toHaveBeenCalled()
  expect(await store.status()).toEqual({ state: "locked", waiting: 1 })
})

test("a lock while an edit is being sent stops the next one", async () => {
  const store = tab()
  await store.unlock(session())
  await store.save({}, "one")
  await store.save({}, "two")
  const send = vi.fn(() => store.lock())
  expect(await replay(store, session(), send)).toBe("signed-out")
  expect(send).toHaveBeenCalledTimes(1)
  expect(await store.status()).toEqual({ state: "locked", waiting: 2 })
})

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
