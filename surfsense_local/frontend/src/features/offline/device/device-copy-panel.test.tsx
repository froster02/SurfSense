import "fake-indexeddb/auto"
import { IDBFactory } from "fake-indexeddb"
import { act, cleanup, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { render } from "@/test-utils"
import { askDeviceKey } from "../device-key"
import { deviceStore, type DeviceStore } from "../device-store"
import { download } from "../download"
import { createRecord, editRecord } from "../sync/change-record"
import type { ServerRecord } from "../sync/operation"
import { sync } from "../sync/sync"
import { readRecords } from "../sync/synced-records"
import { DeviceCopyPanel } from "./device-copy-panel"

type Answer = { status?: number; outcome?: string; record?: ServerRecord }
const server = {
  signedIn: true,
  online: true,
  records: [] as ServerRecord[],
  after: 0,
  answers: [] as Answer[],
}
const theirs = (over: Partial<ServerRecord> = {}): ServerRecord => ({
  id: "r1",
  version: 1,
  deleted: false,
  fields: { text: "start", done: false },
  ...over,
})

let store: DeviceStore

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  Object.assign(server, {
    signedIn: true,
    online: true,
    records: [],
    after: 0,
    answers: [],
  })
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: { request: (_: string, work: () => unknown) => work() },
  })
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration: async () => ({ active: {} }) },
  })
  vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
    if (!server.online) throw new TypeError("offline")
    if (!server.signedIn) return new Response(null, { status: 403 })
    if (path === "/access/device-key")
      return Response.json({
        key: btoa("k".repeat(32)),
        owner: 1001,
        expiresInSeconds: 3600,
      })
    if (path.startsWith("/api/sync/rehearsal/records"))
      return Response.json({
        owner: 1001,
        history: "h",
        more: false,
        after: server.after,
        records: server.records,
      })
    const { id } = JSON.parse(String(init?.body))
    const { status = 200, ...body } = server.answers.shift() ?? { status: 500 }
    return Response.json({ id, ...body }, { status })
  })
  store = deviceStore()
})
afterEach(async () => {
  cleanup()
  await store.close()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, "serviceWorker")
})

const open = () => store.unlock(askDeviceKey)
const run = () => sync(store, askDeviceKey)

/** Both fields of one record changed here and, differently, on the server. */
async function inConflict() {
  await open()
  Object.assign(server, { records: [theirs()], after: 1 })
  await run()
  const [seen] = (await readRecords(store)).records
  await editRecord(store, seen, { text: "from here", done: true })
  const record = theirs({
    version: 2,
    fields: { text: "from there", done: null },
  })
  server.answers = [{ outcome: "conflict", record }]
  expect(await run()).toBe("undecided")
}

it("shows nothing in a browser that never opened a copy", async () => {
  const { container } = render(<DeviceCopyPanel />)
  await act(() => new Promise((later) => setTimeout(later, 50)))
  expect(container.textContent).toBe("")
})

it("says ready only after a whole download, and only with the page kept", async () => {
  await open()
  const view = render(<DeviceCopyPanel />)
  expect(await screen.findByText(/^Not ready for use offline/)).toBeTruthy()

  // Cut short: some records are there, none of them verified.
  await download(
    store,
    "v1",
    (function* () {
      yield { a: 1 }
      throw new Error("connection lost")
    })()
  ).catch(() => undefined)
  view.unmount()
  const again = render(<DeviceCopyPanel />)
  expect(await screen.findByText(/^Not ready for use offline/)).toBeTruthy()

  await download(store, "v1", [{ a: 1 }])
  again.unmount()
  const third = render(<DeviceCopyPanel />)
  expect(await screen.findByText(/^Ready for use offline until/)).toBeTruthy()

  third.unmount()
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration: async () => undefined },
  })
  render(<DeviceCopyPanel />)
  expect(await screen.findByText(/^Not ready for use offline/)).toBeTruthy()
})

it("retries a sync that found no connection", async () => {
  await open()
  await createRecord(store, { text: "a" })
  const user = userEvent.setup()
  render(<DeviceCopyPanel />)
  expect(await screen.findByText("1 change waits to be sent.")).toBeTruthy()
  server.online = false
  await user.click(screen.getByRole("button", { name: "Sync now" }))
  expect((await screen.findByText(/can’t be reached/)).role).toBe("status")
  expect(screen.getByText("1 change waits to be sent.")).toBeTruthy()

  server.online = true
  server.answers = [{ outcome: "applied", record: theirs() }]
  await user.click(screen.getByRole("button", { name: "Sync now" }))
  expect(await screen.findByText("Synced. Nothing is waiting.")).toBeTruthy()
  expect(screen.queryByText(/waits to be sent/)).toBeNull()
})

it("decides a conflict field by field, with nothing picked beforehand", async () => {
  await inConflict()
  const user = userEvent.setup()
  render(<DeviceCopyPanel />)
  const text = await screen.findByRole("radiogroup", { name: "Text" })
  const done = screen.getByRole("radiogroup", { name: "Done" })
  expect(text.textContent).toContain("from here")
  expect(text.textContent).toContain("from there")
  expect(screen.queryByRole("radio", { checked: true })).toBeNull()

  const keep = screen.getByRole("button", { name: "Keep selected" })
  await user.click(within(text).getByRole("radio", { name: /from here/ }))
  await user.click(keep)
  expect(screen.getByRole("alert").textContent).toBe(
    "Choose which value to keep."
  )
  expect(done.contains(document.activeElement)).toBe(true)

  await user.click(within(done).getByRole("radio", { name: /SurfSense/ }))
  await user.click(keep)
  expect(await screen.findByText(/^Decided/)).toBeTruthy()
  expect(screen.queryByRole("radiogroup")).toBeNull()
  expect(document.activeElement).toBe(
    screen.getByRole("heading", { name: "Offline copy on this device" })
  )
  const [record] = (await readRecords(store)).records
  expect(record.fields).toEqual({ text: "from here", done: null })
})

it("asks before it discards a change the server refused", async () => {
  await open()
  await createRecord(store, { text: "refused words" })
  server.answers = [{ status: 422 }]
  await run()
  const user = userEvent.setup()
  render(<DeviceCopyPanel />)
  await user.click(
    await screen.findByRole("button", {
      name: "Discard this change: refused words",
    })
  )
  const asked = await screen.findByRole("alertdialog")
  expect(asked.textContent).not.toContain("refused words")
  await user.click(within(asked).getByRole("button", { name: "Cancel" }))
  expect((await readRecords(store)).refused).toHaveLength(1)

  await user.click(
    screen.getByRole("button", { name: "Discard this change: refused words" })
  )
  await user.click(await screen.findByRole("button", { name: "Discard" }))
  expect(await screen.findByText("Discarded.")).toBeTruthy()
  await waitFor(() =>
    expect(document.activeElement?.textContent).toBe(
      "Offline copy on this device"
    )
  )
  expect((await readRecords(store)).refused).toEqual([])
})

it("leaves nothing private behind a lock made in another tab", async () => {
  await inConflict()
  render(<DeviceCopyPanel />)
  await screen.findByRole("radiogroup", { name: "Text" })
  await act(() => store.lock())
  expect(await screen.findByText(/^Locked/)).toBeTruthy()
  expect(document.body.textContent).not.toMatch(/from (here|there)/)
  expect(screen.queryByRole("button", { name: "Sync now" })).toBeNull()
  expect(screen.getByText("1 change waits to be sent.")).toBeTruthy()
})

it("locks as soon as the server says the session is over", async () => {
  await inConflict()
  server.signedIn = false
  render(<DeviceCopyPanel />)
  expect(await screen.findByText(/^Locked/)).toBeTruthy()
  expect(document.body.textContent).not.toMatch(/from (here|there)/)
})

it("shows nothing private while the page is put away, and keeps the choice", async () => {
  await inConflict()
  const user = userEvent.setup()
  render(<DeviceCopyPanel />)
  await user.click(await screen.findByRole("radio", { name: /from here/ }))
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true)
  act(() => void document.dispatchEvent(new Event("visibilitychange")))
  expect(screen.queryByRole("radio")).toBeNull()

  hidden.mockReturnValue(false)
  act(() => void document.dispatchEvent(new Event("visibilitychange")))
  await waitFor(() =>
    expect(
      screen
        .getByRole("radio", { name: /from here/ })
        .getAttribute("aria-checked")
    ).toBe("true")
  )
})
