import "fake-indexeddb/auto"
import { afterEach, describe, expect, test, vi } from "vitest"

import { askDeviceKey, SignedOutError } from "./device-key"
import { deviceStore } from "./device-store"
import { leaveDevice } from "./leave-device"
import { noteSignOut } from "./sign-out-note"
import { signOutOwed } from "./sign-out-owed"

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

test("signing out offline locks now, and ends the session before it is used again", async () => {
  const calls: string[] = []
  let online = true
  let signedIn = true
  vi.stubGlobal("fetch", async (path: string) => {
    if (!online) throw new TypeError("offline")
    calls.push(path)
    if (path === "/access/sign-out") {
      signedIn = false
      return new Response(null, { status: 204 })
    }
    return signedIn
      ? Response.json({
          key: btoa("k".repeat(32)),
          owner: 1,
          expiresInSeconds: 60,
        })
      : new Response(null, { status: 403 })
  })
  const store = deviceStore()
  expect(await store.unlock(askDeviceKey)).toBe("open")

  online = false
  await expect(leaveDevice()).rejects.toThrow()
  expect((await store.status()).state).toBe("locked")
  expect(await signOutOwed()).toBe(true)
  await expect(store.unlock(askDeviceKey)).rejects.toThrow("offline")

  online = true
  calls.length = 0
  await expect(store.unlock(askDeviceKey)).rejects.toThrow(SignedOutError)
  expect(calls).toEqual(["/access/sign-out", "/access/device-key"])
  expect(await signOutOwed()).toBe(false)
  expect((await store.status()).state).toBe("locked")
  await store.close()
})

describe("with no room for the note of a sign-out", () => {
  const quota = () => new DOMException("full", "QuotaExceededError")
  const server = { online: true, signedIn: true, paths: [] as string[] }

  async function openCopy() {
    Object.assign(server, { online: true, signedIn: true, paths: [] })
    vi.stubGlobal("fetch", async (path: string) => {
      if (!server.online) throw new TypeError("offline")
      server.paths.push(path)
      if (path === "/access/sign-out") server.signedIn = false
      return server.signedIn
        ? Response.json({
            key: btoa("k".repeat(32)),
            owner: 1,
            expiresInSeconds: 60,
          })
        : new Response(null, {
            status: path === "/access/sign-out" ? 204 : 403,
          })
    })
    const store = deviceStore()
    expect(await store.unlock(askDeviceKey)).toBe("open")
    await store.save({}, "invented edit")
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw quota()
    })
    return store
  }

  /** IndexedDB then takes deletions only, as on a disk with nothing left. */
  function fillDatabase() {
    const put = IDBObjectStore.prototype.put
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
      this: IDBObjectStore,
      ...given
    ) {
      const { transaction } = this
      const request = put.apply(this, given)
      Object.defineProperty(transaction, "error", { get: quota })
      request.addEventListener("success", () => transaction.abort())
      return request
    })
  }

  test("it still locks and ends the server's session", async () => {
    const store = await openCopy()
    await leaveDevice()
    expect((await store.status()).state).toBe("locked")
    expect(server.signedIn).toBe(false)
    expect(await signOutOwed()).toBe(false)
    await store.close()
  })

  test.each([false, true])(
    "offline, the debt is kept and nothing opens again (database full: %s)",
    async (full) => {
      const store = await openCopy()
      server.online = false
      if (full) fillDatabase()
      await expect(leaveDevice()).rejects.toThrow("offline")
      vi.restoreAllMocks()
      expect((await store.status()).state).toBe("locked")
      expect(await signOutOwed()).toBe(true)

      server.online = true
      server.paths = []
      await expect(store.unlock(askDeviceKey)).rejects.toThrow(SignedOutError)
      expect(server.paths).toEqual(["/access/sign-out", "/access/device-key"])
      expect(await signOutOwed()).toBe(false)

      server.signedIn = true
      expect(await store.unlock(askDeviceKey)).toBe("open")
      expect((await store.edits()).at(-1)?.value).toBe("invented edit")
      await store.close()
    }
  )
})

test("a browser closed between the note and the lock starts locked", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json({ key: btoa("k".repeat(32)), owner: 1, expiresInSeconds: 60 })
  )
  const store = deviceStore()
  expect(await store.unlock(askDeviceKey)).toBe("open")
  noteSignOut()
  expect((await store.status()).state).toBe("locked")
  await store.close()
})
