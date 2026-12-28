import { act, cleanup, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { setDestinationsEnabled } from "@/features/egress/api"
import { render } from "@/test-utils"
import { TrackerPage } from "./tracker-page"
import {
  outside,
  page,
  pause,
  reads,
  refreshButton,
  reply,
  setTabHidden,
  settle,
  sourceOf,
} from "./tracker-page-harness"
import type { TrackerView } from "./tracker-sources"

// Another client can disconnect, replace or refuse an account at any time, and
// nothing tells this page. What it read before must not pass for current.

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

/** What each page shows of its account, in the pinned replies. */
const PAGES = [
  ["study", "study", /of 50 questions/],
  ["leetcode", "leetcode", /Two Sum/],
  ["health", "health", /9,250/],
  ["gym", "health", /Workout time/],
  ["expenses", "expenses", /10,544/],
] as const satisfies [TrackerView, Parameters<typeof reply>[0], RegExp][]
const text = () => document.body.textContent ?? ""

it.each(PAGES)(
  "shows nothing of an account disconnected elsewhere on returning to %s",
  async (view, id, mark) => {
    const server = outside()
    const shown = render(page(view))
    await waitFor(() => expect(text()).toMatch(mark))

    shown.rerender(page(view, false))
    server.disconnect(id)
    const answer = server.pause()
    shown.rerender(page(view))
    // Not even for as long as the answer takes.
    expect(text()).not.toMatch(mark)
    await pause()
    expect(text()).not.toMatch(mark)
    expect(screen.getByText("Checking…")).toBeTruthy()
    answer()
    expect(
      await screen.findByRole("heading", { name: "Not connected" })
    ).toBeTruthy()
    expect(text()).not.toMatch(mark)
  }
)

it.each(PAGES)(
  "checks %s again when its hidden tab shows, and shows nothing until then",
  async (view, id, mark) => {
    const server = outside()
    render(page(view))
    await waitFor(() => expect(text()).toMatch(mark))
    setTabHidden(true)
    expect(text()).not.toMatch(mark)
    server.disconnect(id)
    const answer = server.pause()
    setTabHidden(false)
    await pause()
    expect(text()).not.toMatch(mark)
    answer()
    expect(
      await screen.findByRole("heading", { name: "Not connected" })
    ).toBeTruthy()
  }
)

it("asks for nothing while the tab is hidden and once per source when it shows", async () => {
  vi.useFakeTimers()
  const { fetch } = outside()
  render(page("overview"))
  await act(() => vi.advanceTimersByTimeAsync(10))
  expect(reads(fetch)).toHaveLength(4)
  setTabHidden(true)
  await act(() => vi.advanceTimersByTimeAsync(600_000))
  expect(reads(fetch)).toHaveLength(4)
  setTabHidden(false)
  await act(() => vi.advanceTimersByTimeAsync(10))
  expect(reads(fetch)).toHaveLength(8)
  expect(screen.getByText(/4 of 4 updated/)).toBeTruthy()
})

it.each([
  ["the source is down", () => Response.json({ status: "unavailable" })],
  ["SurfSense is down", () => Promise.reject(new TypeError("offline"))],
  ["the reply is malformed", () => Response.json({ status: "live" })],
])(
  "does not fall back on the old values when %s on returning",
  async (_, answer) => {
    outside()
    const shown = render(page("expenses"))
    await waitFor(() => expect(text()).toMatch(/10,544/))
    shown.rerender(page("expenses", false))
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        sourceOf(url) ? answer() : Response.json({ links: [] })
      )
    )
    shown.rerender(page("expenses"))
    expect(
      await screen.findByRole("button", { name: "Try again" })
    ).toBeTruthy()
    expect(text()).not.toMatch(/10,544/)
  }
)

it("clears a page the moment its own Disconnect is pressed", async () => {
  const server = outside()
  render(page("expenses"))
  await waitFor(() => expect(text()).toMatch(/10,544/))
  const answer = server.pause()
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: "Disconnect" }))
  expect(text()).not.toMatch(/10,544/)
  answer()
  expect(
    await screen.findByRole("heading", { name: "Not connected" })
  ).toBeTruthy()
})

it("disconnects Gym with Health, and leaves the other trackers alone", async () => {
  const server = outside()
  const shown = render(page("overview"))
  await waitFor(() => expect(text()).toMatch(/1h 40m/))
  shown.rerender(page("health"))
  await userEvent
    .setup()
    .click(await screen.findByRole("button", { name: "Disconnect" }))
  await screen.findByRole("heading", { name: "Not connected" })
  shown.rerender(page("gym"))
  expect(screen.getByRole("heading", { name: "Not connected" })).toBeTruthy()
  shown.rerender(page("overview"))
  expect(text()).not.toMatch(/1h 40m|9,250/)
  expect(text()).toMatch(/10,544/)
  expect(
    reads(server.fetch).filter((url) => sourceOf(url) === "expenses")
  ).toHaveLength(1)
})

it("never restores an account from an answer that was already on its way", async () => {
  const server = outside()
  render(page("overview"))
  await waitFor(() => expect(text()).toMatch(/4 of 4 updated/))
  const answer = server.pause()
  // Asked while still connected; answered after everything was let go.
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: "Refresh all" }))
  await waitFor(() => expect(reads(server.fetch)).toHaveLength(8))
  setTabHidden(true)
  for (const id of ["study", "leetcode", "health", "expenses"] as const)
    server.disconnect(id)
  answer()
  await pause()
  setTabHidden(false)
  await waitFor(() => expect(reads(server.fetch)).toHaveLength(12))
  await settle()
  expect(text()).not.toMatch(/10,544|Two Sum|9,250|of 50 questions/)
})

it("shows only the new account after another client replaced the old one", async () => {
  const server = outside()
  const user = userEvent.setup()
  const shown = render(page("leetcode"))
  await user.click(
    await screen.findByRole("button", { name: "Show all 5 problems" })
  )
  await user.type(screen.getByRole("searchbox"), "course")
  shown.rerender(page("leetcode", false))
  server.connect("leetcode", "another", {
    due: 4,
    queue: ["a", "b", "c", "d"].map((slug) => ({
      slug,
      title: `Second owner ${slug}`,
      dueDate: "2026-12-26",
    })),
  })
  shown.rerender(page("leetcode"))
  await waitFor(() => expect(text()).toMatch(/Second owner a/))
  expect(text()).not.toMatch(/Two Sum|Course Schedule/)
  // Nor what was searched for in the old one.
  await user.click(screen.getByRole("button", { name: "Show all 4 problems" }))
  expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe("")
})

it("keeps an open queue and its search through a look at another tab", async () => {
  outside()
  const user = userEvent.setup()
  render(page("leetcode"))
  await user.click(
    await screen.findByRole("button", { name: "Show all 5 problems" })
  )
  await user.type(screen.getByRole("searchbox"), "course")
  setTabHidden(true)
  expect(screen.queryByRole("searchbox")).toBeNull()
  setTabHidden(false)
  expect((await screen.findByRole<HTMLInputElement>("searchbox")).value).toBe(
    "course"
  )
})

it("drops the reviews due from the sidebar with the account behind them", async () => {
  const server = outside()
  const due = vi.fn()
  const at = (view: TrackerView, active = true) => (
    <TrackerPage
      view={view}
      active={active}
      onSelect={() => {}}
      onBack={() => {}}
      onDue={due}
    />
  )
  const shown = render(at("leetcode"))
  await waitFor(() => expect(due).toHaveBeenLastCalledWith(5))
  // Nobody asks in the background, so the chat cannot vouch for the number.
  shown.rerender(at("leetcode", false))
  expect(due).toHaveBeenLastCalledWith(null)
  shown.rerender(at("leetcode"))
  await waitFor(() => expect(due).toHaveBeenLastCalledWith(5))
  server.disconnect("leetcode")
  await userEvent.setup().click(refreshButton("LeetCode"))
  await waitFor(() => expect(due).toHaveBeenLastCalledWith(null))
})

it("lets go of a source no open page has checked for a minute", async () => {
  vi.useFakeTimers()
  const server = outside()
  const due = vi.fn()
  const at = (view: TrackerView) => (
    <TrackerPage
      view={view}
      active
      onSelect={() => {}}
      onBack={() => {}}
      onDue={due}
    />
  )
  const shown = render(at("leetcode"))
  await act(() => vi.advanceTimersByTimeAsync(10))
  shown.rerender(at("study"))
  await act(() => vi.advanceTimersByTimeAsync(50_000))
  expect(due).toHaveBeenLastCalledWith(5)
  await act(() => vi.advanceTimersByTimeAsync(10_000))
  expect(due).toHaveBeenLastCalledWith(null)
  server.disconnect("leetcode")
  shown.rerender(at("leetcode"))
  expect(text()).not.toMatch(/Two Sum/)
  // Only Study was polled meanwhile.
  expect(
    reads(server.fetch).filter((url) => sourceOf(url) === "leetcode")
  ).toHaveLength(1)
})

it("notices a disconnection within a minute while the page stays open", async () => {
  vi.useFakeTimers()
  const server = outside()
  render(page("health"))
  await act(() => vi.advanceTimersByTimeAsync(10))
  expect(text()).toMatch(/9,250/)
  server.disconnect("health")
  await act(() => vi.advanceTimersByTimeAsync(60_000))
  expect(text()).not.toMatch(/9,250/)
  expect(screen.getByRole("heading", { name: "Not connected" })).toBeTruthy()
})

it("drops what was read when this window changes a network permission", async () => {
  const server = outside()
  render(page("health"))
  await waitFor(() => expect(text()).toMatch(/9,250/))
  server.answer("health", { status: "disconnected" })
  // Settings › Network opens over the page, which nothing else would refresh.
  await act(() => setDestinationsEnabled(["host:example.supabase.co"], false))
  expect(text()).not.toMatch(/9,250/)
  await screen.findByRole("heading", { name: "Not connected" })
})

it("moves between tracker pages without asking twice, however fast", async () => {
  // Reuse requires the same India day as the pinned tracker replies.
  vi.setSystemTime(new Date("2026-12-26T09:30:00Z"))
  const { fetch } = outside()
  const shown = render(page("overview"))
  await waitFor(() => expect(text()).toMatch(/4 of 4 updated/))
  for (let round = 0; round < 3; round++)
    for (const [view, , mark] of PAGES) {
      shown.rerender(page(view))
      expect(text()).toMatch(mark)
    }
  await pause()
  expect(reads(fetch)).toHaveLength(4)
})

it("polls a reused reading at its original deadline after switching pages", async () => {
  vi.useFakeTimers()
  // Reuse requires the same India day as the pinned tracker replies.
  vi.setSystemTime(new Date("2026-12-26T09:30:00Z"))
  const server = outside()
  const shown = render(page("expenses"))
  const requests = () =>
    reads(server.fetch).filter((url) => sourceOf(url) === "expenses")
  await act(() => vi.advanceTimersByTimeAsync(10))
  expect(text()).toMatch(/10,544/)
  shown.rerender(page("study"))
  server.disconnect("expenses")
  await act(() => vi.advanceTimersByTimeAsync(50_000))
  shown.rerender(page("expenses"))
  await act(() => vi.advanceTimersByTimeAsync(9_900))
  expect(requests()).toHaveLength(1)
  await act(() => vi.advanceTimersByTimeAsync(100))
  expect(requests()).toHaveLength(2)
  expect(text()).not.toMatch(/10,544/)
  expect(screen.getByRole("heading", { name: "Not connected" })).toBeTruthy()
})
