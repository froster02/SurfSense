import "fake-indexeddb/auto"
import { afterEach, expect, test, vi } from "vitest"

import { askDeviceKey, SignedOutError } from "./device-key"
import { deviceStore } from "./device-store"
import { leaveDevice } from "./leave-device"
import { signOutOwed } from "./sign-out-owed"

afterEach(() => {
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
  expect(signOutOwed()).toBe(true)
  await expect(store.unlock(askDeviceKey)).rejects.toThrow("offline")

  online = true
  calls.length = 0
  await expect(store.unlock(askDeviceKey)).rejects.toThrow(SignedOutError)
  expect(calls).toEqual(["/access/sign-out", "/access/device-key"])
  expect(signOutOwed()).toBe(false)
  expect((await store.status()).state).toBe("locked")
  await store.close()
})
