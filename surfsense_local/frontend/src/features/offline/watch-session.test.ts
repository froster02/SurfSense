import "fake-indexeddb/auto"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { askDeviceKey } from "./device-key"
import { deviceStore, type DeviceStore } from "./device-store"
import { noteSignOut } from "./sign-out-note"
import { watchSession } from "./watch-session"

const server = { status: 200, online: true, asked: 0, signedOut: 0 }
let store: DeviceStore
let stop: () => void

beforeEach(async () => {
  Object.assign(server, { status: 200, online: true, asked: 0, signedOut: 0 })
  vi.stubGlobal("fetch", async (path: string) => {
    if (!server.online) throw new TypeError("offline")
    if (path === "/access/sign-out") {
      server.signedOut++
      return new Response(null, { status: 204 })
    }
    server.asked++
    if (server.status !== 200)
      return new Response(null, { status: server.status })
    return Response.json({
      key: btoa("k".repeat(32)),
      owner: 1,
      expiresInSeconds: 3600,
    })
  })
  store = deviceStore()
  await store.unlock(askDeviceKey)
  stop = watchSession(store, askDeviceKey)
  await vi.waitFor(() => expect(server.asked).toBe(2))
})
afterEach(async () => {
  stop()
  await store.close()
  vi.unstubAllGlobals()
  localStorage.clear()
})

const state = async () => (await store.status()).state
/** Long enough for an answer to have had its effect. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 50))

test.each([
  ["online", window],
  ["pageshow", window],
  ["visibilitychange", document],
])("%s asks again, and a refusal locks", async (event, target) => {
  server.status = 403
  target.dispatchEvent(new Event(event))
  await vi.waitFor(async () => expect(await state()).toBe("locked"))
})

test.each([500, 502, 503, 504])("a %s says nothing", async (status) => {
  server.status = status
  window.dispatchEvent(new Event("online"))
  await vi.waitFor(() => expect(server.asked).toBe(3))
  await settled()
  expect(await state()).toBe("open")
})

test("no connection says nothing, and its return asks at once", async () => {
  server.online = false
  window.dispatchEvent(new Event("pageshow"))
  await settled()
  expect(await state()).toBe("open")
  Object.assign(server, { online: true, status: 403 })
  window.dispatchEvent(new Event("online"))
  await vi.waitFor(async () => expect(await state()).toBe("locked"))
})

test("a locked copy is not opened, and an owed sign-out is paid", async () => {
  noteSignOut()
  await store.leave()
  const asked = server.asked
  window.dispatchEvent(new Event("online"))
  await vi.waitFor(() => expect(server.signedOut).toBe(1))
  await settled()
  expect(server.asked).toBe(asked)
  expect(await state()).toBe("locked")
})
