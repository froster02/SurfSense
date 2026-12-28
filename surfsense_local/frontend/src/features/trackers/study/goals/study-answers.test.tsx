import "fake-indexeddb/auto"
import { IDBFactory } from "fake-indexeddb"
import { cleanup, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { askDeviceKey } from "@/features/offline/device-key"
import { deviceStore, type DeviceStore } from "@/features/offline/device-store"
import type { Fields, ServerRecord } from "@/features/offline/sync/operation"
import { readRecords } from "@/features/offline/sync/synced-records"
import { render } from "@/test-utils"
import { StudyGoals } from "./study-goals"

const question = (order: number, title: string, answers: string[]): Fields => ({
  type: "question",
  goal: "g1",
  title,
  order,
  answers,
})
const RECORDS: Record<string, Fields> = {
  g1: { type: "goal", title: "Tea sprint", order: 1, archived: false },
  q1: question(1, "Pour", ["done", "rating"]),
  q2: question(2, "What is tea?", ["status"]),
  q3: question(3, "Descale", ["closed"]),
  "closed-q3": { type: "progress", item: "q3", kind: "closed", value: 1.9e12 },
}

let store: DeviceStore
/** What the server says to the next operation, if it is reached. */
let decide: ((record: string) => object) | null

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  decide = null
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: { request: (_: string, work: () => unknown) => work() },
  })
  vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
    if (path === "/access/device-key")
      return Response.json({
        key: btoa("k".repeat(32)),
        owner: 1001,
        expiresInSeconds: 3600,
      })
    if (!decide) throw new TypeError("offline")
    if (path.startsWith("/api/sync/study/records"))
      return Response.json({
        owner: 1001,
        history: "h",
        more: false,
        after: 0,
        records: [],
      })
    const { id } = JSON.parse(String(init?.body))
    return Response.json({ id, ...decide("done-q1") })
  })
  store = deviceStore(undefined, "study")
  await store.unlock(askDeviceKey)
  await store.save(
    Object.fromEntries(
      Object.entries(RECORDS).map(([id, fields]) => [
        `record:${id}`,
        { id, version: 1, deleted: false, fields } satisfies ServerRecord,
      ])
    )
  )
})
afterEach(async () => {
  cleanup()
  // Also after a failure, or the next test has no room to write either.
  vi.restoreAllMocks()
  await store.close()
  vi.unstubAllGlobals()
})

async function open() {
  const user = userEvent.setup()
  render(<StudyGoals active />)
  await user.click(await screen.findByRole("button", { name: /General/ }))
  return user
}
const kept = async (id: string) =>
  (await readRecords(store)).records.find((one) => one.id === id)

it("ticks an item and takes it back, on this device first", async () => {
  const user = await open()
  await user.click(screen.getByRole("button", { name: "Done: Pour" }))
  await screen.findByRole("button", { name: "Done: Pour", pressed: true })
  expect(await kept("done-q1")).toMatchObject({
    fields: { type: "progress", item: "q1", kind: "done", value: true },
    waiting: true,
  })
  expect(screen.getByText("1 change waits to be sent.")).toBeTruthy()
  await user.click(screen.getByRole("button", { name: "Done: Pour" }))
  await screen.findByRole("button", { name: "Done: Pour", pressed: false })
  expect((await kept("done-q1"))?.fields.value).toBeNull()

  // One that the source ticked at a time of its own.
  await user.click(
    screen.getByRole("button", { name: "Done: Descale", pressed: true })
  )
  await screen.findByRole("button", { name: "Done: Descale", pressed: false })
  expect((await kept("closed-q3"))?.fields.value).toBeNull()
})

it("takes a status round, as Study Sprint does", async () => {
  const user = await open()
  for (const [now, value] of [
    ["Not started", undefined],
    ["Learning", 1],
    ["Mastered", 2],
    ["To revise", 3],
    ["Not started", null],
  ] as const) {
    const mark = await screen.findByRole("button", {
      name: `What is tea?: ${now}. Change status`,
    })
    expect((await kept("status-q2"))?.fields.value).toBe(value)
    await user.click(mark)
  }
})

it("rates an item in its details", async () => {
  const user = await open()
  await user.click(screen.getByRole("button", { name: "Pour" }))
  await user.selectOptions(
    screen.getByRole("combobox", { name: "How well you know it" }),
    "Rated strong"
  )
  await waitFor(async () =>
    expect((await kept("rating-q1"))?.fields.value).toBe(3)
  )
})

it("says why when an answer could not be kept", async () => {
  const user = await open()
  await user.click(screen.getByRole("button", { name: "Done: Pour" }))
  await screen.findByRole("button", { name: "Done: Pour", pressed: true })
  vi.spyOn(IDBObjectStore.prototype, "add").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError")
  })
  await user.click(screen.getByRole("button", { name: "Done: Pour" }))
  // The region is always there; its words come once the write has failed.
  await waitFor(() =>
    expect(screen.getByRole("alert").textContent).not.toBe("")
  )
  vi.restoreAllMocks()
  expect((await kept("done-q1"))?.fields.value).toBe(true)
})

it("asks about an answer two devices gave, by the item's name", async () => {
  const user = await open()
  await user.click(screen.getByRole("button", { name: "Done: Pour" }))
  await screen.findByRole("button", { name: "Done: Pour", pressed: true })
  decide = (id) => ({
    outcome: "conflict",
    record: {
      id,
      version: 2,
      deleted: false,
      fields: { type: "progress", item: "q1", kind: "done", value: null },
    },
  })
  await user.click(screen.getByRole("button", { name: "Sync now" }))
  const question = within(await screen.findByRole("form", { name: "Pour" }))
  const choice = question.getByRole("radiogroup", { name: "Done" })
  expect(
    within(choice)
      .getAllByRole("radio")
      .map((radio) => radio.closest("label")?.textContent)
  ).toEqual(["This deviceYes", "SurfSenseNo"])
  await user.click(question.getByRole("radio", { name: /SurfSense/ }))
  await user.click(question.getByRole("button", { name: "Keep selected" }))
  await screen.findByRole("button", { name: "Done: Pour", pressed: false })
  expect(document.activeElement?.textContent).toBe("Changes on this device")
})
