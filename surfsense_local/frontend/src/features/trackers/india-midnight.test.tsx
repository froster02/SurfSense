import { act, cleanup, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { render } from "@/test-utils"
import { indiaDay, mondayOf } from "./india-time"
import { TrackerPage } from "./tracker-page"
import {
  deferred,
  page,
  reads,
  reply,
  setTabHidden,
  settle,
  sourceOf,
} from "./tracker-page-harness"
import type { TrackerSource, TrackerView } from "./tracker-sources"

// Every tracker's "today", week and month turn over at 00:00 in India, wherever
// the browser is. What was read before that must never pass for today's.

type Id = TrackerSource["id"]
const at = (instant: string) => vi.setSystemTime(new Date(instant))
const text = () => document.body.textContent ?? ""
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

/** What a source holds on an India day: its own day, week and month only. */
function valuesOn(id: Id, day: string): Record<string, unknown> {
  const number = Number(day.slice(8))
  switch (id) {
    case "study":
      return { completed: number, total: 50, topics: undefined }
    case "leetcode":
      return {
        reviews: 50,
        due: number,
        mastered: 0,
        queue: Array.from({ length: number }, (_, index) => ({
          slug: `p-${index}`,
          title: `Problem ${index} of ${day}`,
          dueDate: day,
        })),
      }
    case "health":
      return {
        steps: number * 100,
        sessions: 1,
        minutes: 30,
        gym: [{ day: mondayOf(day), type: "Strength", minutes: 30 }],
        days: [{ day, steps: number * 100, sleepStatus: "missing" }],
        lastImportAt: null,
      }
    case "expenses":
      return {
        spent: number * 100,
        purchases: 1,
        categories: { Groceries: number * 100 },
        daily: { [day]: number * 100 },
        weekly: { [mondayOf(day)]: number * 100 },
        monthly: { [day.slice(0, 7)]: number * 100 },
      }
  }
}
const answerNow = (id: Id) => ({
  ...reply(id, valuesOn(id, indiaDay(Date.now()))),
  updated: new Date().toISOString(),
})
/** Answers with the day it is asked on, as the backend does. */
function backend() {
  const fetch = vi.fn(async (input: string): Promise<Response> => {
    const id = sourceOf(input)
    return Response.json(id ? answerNow(id) : { links: [] })
  })
  vi.stubGlobal("fetch", fetch)
  return fetch
}

beforeEach(() => {
  vi.useFakeTimers()
  at("2026-12-26T23:59:55+05:30")
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const ZONES = ["America/Los_Angeles", "UTC", "Asia/Kolkata", "Pacific/Auckland"]
const VIEWS = ["study", "leetcode", "health", "gym", "expenses"] as const

it.each(ZONES.flatMap((zone) => VIEWS.map((view) => [view, zone] as const)))(
  "reads %s again when midnight passes over the open page, in %s",
  async (view, zone) => {
    vi.stubEnv("TZ", zone)
    const fetch = backend()
    render(page(view))
    await pass(1_000)
    expect(text()).toMatch(/Updated 23:59 IST/)
    expect(reads(fetch)).toHaveLength(1)
    await pass(9_000)
    expect(text()).toMatch(/Updated 00:00 IST/)
    expect(text()).not.toMatch(/23:59/)
    expect(reads(fetch)).toHaveLength(2)
  }
)

it("reads again on reopening a page at 00:00:05 that was read at 23:59:55", async () => {
  vi.stubEnv("TZ", "America/Los_Angeles")
  const fetch = backend()
  const shown = render(page("leetcode"))
  await pass(1_000)
  expect(text()).toMatch(/of 2026-12-26/)
  shown.rerender(page("study"))
  await pass(9_000)
  shown.rerender(page("leetcode"))
  expect(text()).not.toMatch(/of 2026-12-26/)
  await pass(10)
  expect(text()).toMatch(/of 2026-12-27/)
  expect(reads(fetch).filter((u) => sourceOf(u) === "leetcode")).toHaveLength(2)
})

it("reuses a read within the same India day and minute", async () => {
  at("2026-12-26T23:58:30+05:30")
  const fetch = backend()
  const shown = render(page("leetcode"))
  await pass(1_000)
  shown.rerender(page("study"))
  await pass(40_000)
  shown.rerender(page("leetcode"))
  await pass(1_000)
  expect(reads(fetch).filter((u) => sourceOf(u) === "leetcode")).toHaveLength(1)
})

it.each([
  // eve, the overview's date, the month spent in, the gym week's Monday
  ["2026-12-27", "Monday, December 28", "December 2026", "Mon, Dec 28"],
  ["2027-01-31", "Monday, February 1", "February 2027", "Mon, Feb 1"],
  ["2027-02-28", "Monday, March 1", "March 2027", "Mon, Mar 1"],
  ["2028-02-28", "Tuesday, February 29", "February 2028", "Mon, Feb 28"],
  ["2028-02-29", "Wednesday, March 1", "March 2028", "Mon, Feb 28"],
  ["2026-12-31", "Friday, January 1", "January 2027", "Mon, Dec 28"],
])(
  "starts the day, month and week that follow %s",
  async (eve, date, month, monday) => {
    vi.stubEnv("TZ", "America/Los_Angeles")
    for (const [view, sign] of [
      ["overview", date],
      ["expenses", `Spent in ${month} so far`],
      ["gym", monday],
    ] as const) {
      at(`${eve}T23:59:55+05:30`)
      backend()
      render(page(view))
      await pass(1_000)
      expect(text()).toMatch(/23:59 IST/)
      await pass(9_000)
      expect(text()).toContain(sign)
      expect(text()).toMatch(/00:00 IST/)
      expect(text()).not.toMatch(/23:59 IST/)
      cleanup()
    }
  }
)

it("discards an answer that was asked for before midnight and came after", async () => {
  const slow = deferred()
  const fetch = backend()
  render(page("leetcode"))
  await pass(1_000)
  const late = Response.json(answerNow("leetcode"))
  fetch.mockImplementationOnce(() => slow.promise)
  act(() => screen.getByLabelText("Refresh LeetCode").click())
  await pass(9_000)
  slow.settle(late)
  await settle()
  expect(text()).not.toMatch(/of 2026-12-26/)
  expect(text()).toMatch(/of 2026-12-27/)
})

it("shows a failure rather than yesterday when the read after midnight fails", async () => {
  const fetch = backend()
  render(page("health"))
  await pass(1_000)
  expect(text()).toMatch(/2,600/)
  fetch.mockImplementation(async () => Response.json({ status: "unavailable" }))
  await pass(9_000)
  expect(screen.getByRole("heading", { name: "Sync failed" })).toBeTruthy()
  expect(text()).not.toMatch(/2,600/)
  fetch.mockImplementation(async () => Response.json(answerNow("health")))
  await pass(60_000)
  expect(text()).toMatch(/2,700/)
})

it("asks once, for the new day, when a tab hidden overnight shows again", async () => {
  const fetch = backend()
  render(page("leetcode"))
  await pass(1_000)
  setTabHidden(true)
  await pass(9 * 3_600_000)
  expect(reads(fetch)).toHaveLength(1)
  setTabHidden(false)
  expect(text()).not.toMatch(/of 2026-12-26/)
  await pass(10)
  expect(reads(fetch)).toHaveLength(2)
  expect(text()).toMatch(/of 2026-12-27/)
})

it("does not reuse an answer that the source still dates yesterday", async () => {
  at("2026-12-27T00:00:01+05:30")
  const fetch = backend()
  const behind = Response.json({
    ...reply("leetcode", valuesOn("leetcode", "2026-12-26")),
    updated: "2026-12-26T23:59:59+05:30",
  })
  fetch.mockImplementation(async (input) =>
    sourceOf(input) === "leetcode"
      ? behind.clone()
      : Response.json(answerNow("study"))
  )
  const shown = render(page("leetcode"))
  await pass(100)
  shown.rerender(page("study"))
  await pass(100)
  shown.rerender(page("leetcode"))
  await pass(100)
  expect(reads(fetch).filter((u) => sourceOf(u) === "leetcode")).toHaveLength(2)
})

it.each([
  ["the computer slept through midnight", "2026-12-27T08:00:00+05:30", "27"],
  ["the clock was set back a day", "2026-12-25T12:00:00+05:30", "25"],
])("notices within a second that %s", async (_, wake, day) => {
  backend()
  render(page("leetcode"))
  await pass(1_000)
  // No timer runs through a sleep: only the clock reads differently after it.
  at(wake)
  await pass(1_100)
  expect(text()).not.toMatch(/of 2026-12-26/)
  expect(text()).toContain(`of 2026-12-${day}`)
})

it("renews the sidebar's due reviews at midnight", async () => {
  backend()
  const due = vi.fn()
  const shown = (view: TrackerView) => (
    <TrackerPage
      view={view}
      active
      onSelect={() => {}}
      onBack={() => {}}
      onDue={due}
    />
  )
  const { rerender } = render(shown("leetcode"))
  await pass(1_000)
  expect(due).toHaveBeenLastCalledWith(26)
  await pass(9_000)
  expect(due).toHaveBeenCalledWith(null)
  expect(due).toHaveBeenLastCalledWith(27)
  // On another page nothing asks for it, so yesterday's count just goes.
  rerender(shown("study"))
  at("2026-12-28T00:00:01+05:30")
  await pass(1_100)
  expect(due).toHaveBeenLastCalledWith(null)
})
