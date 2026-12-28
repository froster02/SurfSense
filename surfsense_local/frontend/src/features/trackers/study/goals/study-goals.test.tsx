import "fake-indexeddb/auto"
import { IDBFactory } from "fake-indexeddb"
import { act, cleanup, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { askDeviceKey } from "@/features/offline/device-key"
import { deviceStore, type DeviceStore } from "@/features/offline/device-store"
import type { Fields } from "@/features/offline/sync/operation"
import { render } from "@/test-utils"
import { StudyGoals } from "./study-goals"

// Invented records in a real, encrypted copy.
const RECORDS: Record<string, Fields> = {
  g1: { type: "goal", title: "Tea sprint", order: 1, archived: false },
  g2: { type: "goal", title: "Old kettle", order: 0, archived: true },
  t1: {
    type: "topic",
    goal: "g1",
    title: "Leaves",
    order: 1,
    body: "Read **slowly**.",
  },
  q1: {
    type: "question",
    goal: "g1",
    topic: "t1",
    title: "What is a teapot?",
    order: 1,
    answers: ["status"],
    body: "A pot. ![x](https://example.invalid/x.png) [bad](javascript:alert(1))",
    link: "https://example.invalid/teapot",
    tags: ["Easy"],
    day: "2030-01-31",
  },
  "status-q1": { type: "progress", item: "q1", kind: "status", value: 2 },
  "note-q1": { type: "note", item: "q1", text: "Mine is blue" },
  q2: {
    type: "question",
    goal: "g1",
    topic: "t1",
    title: "Pour",
    order: 2,
    answers: ["done"],
  },
  q3: { type: "question", goal: "g2", title: "Descale", order: 1 },
}

let store: DeviceStore
let asked: string[]

async function keep(where: DeviceStore) {
  await where.unlock(askDeviceKey)
  await where.save(
    Object.fromEntries(
      Object.entries(RECORDS).map(([id, fields]) => [
        `record:${id}`,
        { id, version: 1, deleted: false, fields },
      ])
    )
  )
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  asked = []
  vi.stubGlobal("fetch", async (path: string) => {
    asked.push(path)
    if (path !== "/access/device-key")
      return new Response(null, { status: 500 })
    return Response.json({
      key: btoa("k".repeat(32)),
      owner: 1001,
      expiresInSeconds: 3600,
    })
  })
  store = deviceStore(undefined, "study")
})
afterEach(async () => {
  cleanup()
  await store.close()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const goals = () =>
  screen.findByRole("region", { name: "Goals on this device" })

it("shows one goal at a time, and an item's text only once it is opened", async () => {
  await keep(store)
  const user = userEvent.setup()
  render(<StudyGoals active />)
  const panel = within(await goals())
  const choice = panel.getByRole("combobox", { name: "Goal" })
  expect(
    within(choice)
      .getAllByRole("option")
      .map((option) => option.textContent)
  ).toEqual(["Tea sprint", "Old kettle (archived)"])
  expect(panel.queryByText("What is a teapot?")).toBeNull()

  await user.click(panel.getByRole("button", { name: /Leaves/ }))
  expect(panel.getByRole("progressbar", { name: "Leaves" }).ariaValueText).toBe(
    "1 of 2"
  )
  expect(panel.getByText("slowly")).toBeTruthy()
  expect(panel.getByText("Mastered · Planned for Jan 31")).toBeTruthy()
  expect(panel.queryByText("Mine is blue")).toBeNull()
  await user.click(panel.getByRole("button", { name: "What is a teapot?" }))
  expect(panel.getByText("Mine is blue")).toBeTruthy()

  await user.selectOptions(choice, "Old kettle (archived)")
  expect(panel.queryByText("What is a teapot?")).toBeNull()
  await user.click(panel.getByRole("button", { name: /General/ }))
  expect(panel.getByText("Descale")).toBeTruthy()
  // A look at the copy fetches no record: only the session is asked about.
  expect(new Set(asked)).toEqual(new Set(["/access/device-key"]))
})

it("fetches no picture and follows no script from a saved text", async () => {
  await keep(store)
  const user = userEvent.setup()
  render(<StudyGoals active />)
  const panel = await goals()
  await user.click(within(panel).getByRole("button", { name: /Leaves/ }))
  await user.click(
    within(panel).getByRole("button", { name: "What is a teapot?" })
  )
  await within(panel).findByText(/A pot/)
  expect(panel.querySelector("img")).toBeNull()
  expect(panel.innerHTML).not.toContain("javascript:")
})

it("is gone at once when the device is locked, in any tab", async () => {
  await keep(store)
  render(<StudyGoals active />)
  await goals()
  await act(() => store.lock())
  await waitFor(() => expect(document.body.textContent).toBe(""))
})

it("shows nothing behind the chat or in a hidden tab, and keeps the place", async () => {
  await keep(store)
  const user = userEvent.setup()
  const view = render(<StudyGoals active />)
  await user.selectOptions(
    within(await goals()).getByRole("combobox"),
    "Old kettle (archived)"
  )
  view.rerender(<StudyGoals active={false} />)
  expect(screen.queryByRole("region")).toBeNull()
  view.rerender(<StudyGoals active />)
  expect(screen.getByRole<HTMLSelectElement>("combobox").value).toBe("g2")

  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true)
  act(() => void document.dispatchEvent(new Event("visibilitychange")))
  expect(screen.queryByRole("region")).toBeNull()
  hidden.mockReturnValue(false)
  act(() => void document.dispatchEvent(new Event("visibilitychange")))
  await goals()
})

it("shows nothing of the rehearsal, nor of a copy that was never opened", async () => {
  const view = render(<StudyGoals active />)
  await act(() => new Promise((later) => setTimeout(later, 50)))
  expect(document.body.textContent).toBe("")
  view.unmount()
  const rehearsal = deviceStore()
  await keep(rehearsal)
  render(<StudyGoals active />)
  await act(() => new Promise((later) => setTimeout(later, 50)))
  expect(document.body.textContent).toBe("")
  await rehearsal.close()
})
