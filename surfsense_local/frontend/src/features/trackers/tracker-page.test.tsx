import { act, cleanup, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "@/test-utils"
import {
  deferred,
  hanging,
  page,
  pause,
  reads,
  refreshButton,
  reply,
  serve,
  setTabHidden,
  settle,
  sourceOf,
} from "./tracker-page-harness"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

it("reads every tracker on the overview but only its own source on a page", async () => {
  const fetch = serve()
  const view = render(page("overview"))
  await screen.findByText("Today’s priorities")
  expect(reads(fetch)).toEqual([
    "/trackers/study?include_details=true",
    "/trackers/leetcode?include_details=true",
    "/trackers/health?include_details=true",
    "/trackers/expenses?include_details=true",
  ])
  view.unmount()
  fetch.mockClear()
  render(page("study"))
  await screen.findByText("Continue studying")
  await settle()
  expect(reads(fetch)).toEqual(["/trackers/study?include_details=true"])
})

it("shares one Health read between Gym, Health and the overview", async () => {
  const fetch = serve()
  const view = render(page("gym"))
  await screen.findByRole("button", { name: "Log gym session" })
  view.rerender(page("health"))
  expect(await screen.findByText("Day by day")).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Log gym session" })).toBeNull()
  view.rerender(page("overview"))
  await waitFor(() => expect(reads(fetch)).toHaveLength(4))
  await pause()
  expect(reads(fetch).filter((u) => sourceOf(u) === "health")).toHaveLength(1)
})

it("polls only the open page's source, and stops when the page closes", async () => {
  vi.useFakeTimers()
  const fetch = serve({})
  const view = render(page("study"))
  await settle()
  act(() => vi.advanceTimersByTime(1))
  await settle()
  expect(reads(fetch)).toHaveLength(1)
  act(() => vi.advanceTimersByTime(60000))
  await settle()
  expect(reads(fetch)).toHaveLength(2)
  expect(reads(fetch).every((u) => sourceOf(u) === "study")).toBe(true)

  view.rerender(page("study", false))
  act(() => vi.advanceTimersByTime(180000))
  await settle()
  expect(reads(fetch)).toHaveLength(2)
  view.unmount()
  act(() => vi.advanceTimersByTime(180000))
  await settle()
  expect(reads(fetch)).toHaveLength(2)
})

it("refreshes only the open source when the window becomes visible", async () => {
  const fetch = serve({})
  render(page("study"))
  await waitFor(() => expect(reads(fetch)).toHaveLength(1))
  setTabHidden(true)
  setTabHidden(false)
  await waitFor(() => expect(reads(fetch)).toHaveLength(2))
  expect(reads(fetch).every((u) => sourceOf(u) === "study")).toBe(true)
})

it("reuses a read made within a minute and reads again after a forced refresh", async () => {
  const user = userEvent.setup()
  const fetch = serve({})
  const view = render(page("overview"))
  await waitFor(() => expect(reads(fetch)).toHaveLength(4))
  await settle()
  view.rerender(page("study"))
  view.rerender(page("overview"))
  await settle()
  expect(reads(fetch)).toHaveLength(4)

  // A round trip to the chat is not a page change: anything may have happened.
  view.rerender(page("overview", false))
  view.rerender(page("overview"))
  await waitFor(() => expect(reads(fetch)).toHaveLength(8))

  await user.click(screen.getByRole("button", { name: "Refresh all" }))
  await waitFor(() => expect(reads(fetch)).toHaveLength(12))
})

it("does not start a second read while one is still in flight", async () => {
  const user = userEvent.setup()
  const fetch = vi.fn(() => new Promise<Response>(() => {}))
  vi.stubGlobal("fetch", fetch)
  render(page("overview"))
  await waitFor(() => expect(reads(fetch)).toHaveLength(4))
  // Refresh all replaces the pending reads; coming back to the tab waits for them.
  await user.click(screen.getByRole("button", { name: "Refresh all" }))
  await waitFor(() => expect(reads(fetch)).toHaveLength(8))
  document.dispatchEvent(new Event("visibilitychange"))
  await settle()
  expect(reads(fetch)).toHaveLength(8)
})

it("clears an unfinished connection form when its page is left, and leaves no credential in the DOM", async () => {
  const user = userEvent.setup()
  serve({})
  const view = render(page("study"))
  await user.click(await screen.findByRole("button", { name: "Connect" }))
  await user.type(
    screen.getByLabelText("Publishable or anon key"),
    "sb_publishable_synthetic"
  )
  view.rerender(page("overview"))
  view.rerender(page("study"))
  expect(screen.queryByLabelText("Publishable or anon key")).toBeNull()
  expect(document.querySelector('input[type="password"]')).toBeNull()
  await user.click(await screen.findByRole("button", { name: "Connect" }))
  expect(
    screen.getByLabelText<HTMLInputElement>("Publishable or anon key").value
  ).toBe("")
})

it("clears the connection form when the owner returns to chat", async () => {
  const user = userEvent.setup()
  serve({})
  const view = render(page("study"))
  await user.click(await screen.findByRole("button", { name: "Connect" }))
  await user.type(
    screen.getByLabelText("Publishable or anon key"),
    "sb_publishable_synthetic"
  )
  view.rerender(page("study", false))
  expect(document.querySelector('input[type="password"]')).toBeNull()
  view.rerender(page("study"))
  expect(document.querySelector('input[type="password"]')).toBeNull()
})

it("clears the connection form on cancel", async () => {
  const user = userEvent.setup()
  serve({})
  render(page("study"))
  await user.click(await screen.findByRole("button", { name: "Connect" }))
  await user.type(
    screen.getByLabelText("Publishable or anon key"),
    "sb_publishable_synthetic"
  )
  await user.click(screen.getByRole("button", { name: "Cancel" }))
  expect(document.querySelector('input[type="password"]')).toBeNull()
})

it("opens the selected Supabase sign-in in a browser without persisting credentials", async () => {
  const user = userEvent.setup()
  const token = "sb_publishable_synthetic"
  const project = "a".repeat(20)
  const url =
    "https://" + project + ".supabase.co/auth/v1/authorize?provider=github"
  const opener = vi.fn()
  vi.stubGlobal("open", opener)
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) =>
      Response.json(
        init.method === "POST"
          ? {
              status: "pending",
              url,
              callback: "http://127.0.0.1:4929/api/trackers/oauth/finish",
            }
          : { status: "disconnected" }
      )
    )
  )
  render(page("study"))
  await user.click(await screen.findByRole("button", { name: "Connect" }))
  await user.type(screen.getByLabelText("Supabase project reference"), project)
  await user.type(screen.getByLabelText("Publishable or anon key"), token)
  await user.click(screen.getByRole("button", { name: "Connect" }))
  await user.click(await screen.findByText("Sign in with GitHub"))
  expect(opener).toHaveBeenCalledWith(url, "_blank", "noopener,noreferrer")
  expect(JSON.stringify(localStorage)).not.toContain(token)
})

it("re-enables refresh after a manual refresh is cut short by navigation", async () => {
  // Reuse requires the same India day as the pinned tracker replies.
  vi.setSystemTime(new Date("2026-12-26T09:30:00Z"))
  const user = userEvent.setup()
  let call = 0
  const fetch = vi.fn(async (input: string, init: RequestInit) => {
    if (String(input).endsWith("/links")) return Response.json({ links: [] })
    call++
    if (call === 2) return hanging(init)
    return Response.json({
      status: "live",
      updated: "2026-12-26T09:30:00Z",
      values: { completed: 17, total: 50 },
    })
  })
  vi.stubGlobal("fetch", fetch)
  const view = render(page("study"))
  const busy = () => refreshButton("Study Sprint").getAttribute("aria-disabled")
  await screen.findByText("17")
  await user.click(refreshButton("Study Sprint"))
  await waitFor(() => expect(busy()).toBe("true"))
  view.rerender(page("expenses"))
  view.rerender(page("study"))
  await waitFor(() => expect(busy()).toBe("false"))
  // Within the freshness window: no replacement read is needed, and none is made.
  expect(reads(fetch)).toHaveLength(2)
  await user.click(refreshButton("Study Sprint"))
  await waitFor(() => expect(reads(fetch)).toHaveLength(3))
})

it("keeps a disconnect that was already sent, even if the owner leaves the page", async () => {
  const user = userEvent.setup()
  const write = deferred()
  const seen: AbortSignal[] = []
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_input: string, init: RequestInit) => {
      if (init.method === "DELETE") {
        seen.push(init.signal!)
        return write.promise
      }
      return Response.json({
        status: "live",
        updated: "2026-12-26T09:30:00Z",
        values: { completed: 17, total: 50 },
      })
    })
  )
  const view = render(page("study"))
  await screen.findByText("17")
  await user.click(screen.getByRole("button", { name: "Disconnect" }))
  view.rerender(page("expenses"))
  view.rerender(page("study"))
  write.settle(Response.json({ status: "disconnected" }))
  await screen.findByText("Not connected")
  expect(seen[0].aborted).toBe(false)
})

it("keeps a pending sign-in that started before the owner left the page", async () => {
  const user = userEvent.setup()
  const write = deferred()
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_input: string, init: RequestInit) =>
      init.method === "POST"
        ? write.promise
        : Response.json({ status: "disconnected" })
    )
  )
  const view = render(page("study"))
  await user.click(await screen.findByRole("button", { name: "Connect" }))
  await user.type(
    screen.getByLabelText("Supabase project reference"),
    "a".repeat(20)
  )
  await user.type(
    screen.getByLabelText("Publishable or anon key"),
    "sb_publishable_synthetic"
  )
  await user.click(screen.getByRole("button", { name: "Connect" }))
  view.rerender(page("expenses"))
  view.rerender(page("study"))
  write.settle(
    Response.json({
      status: "pending",
      url:
        "https://" +
        "a".repeat(20) +
        ".supabase.co/auth/v1/authorize?provider=github",
      callback: "http://127.0.0.1:4929/api/trackers/oauth/finish",
    })
  )
  expect(await screen.findByText("Sign in with GitHub")).toBeTruthy()
})

it("never runs two reads at once through rapid navigation", async () => {
  let open = 0
  let peak = 0
  const fetch = vi.fn((input: string, init: RequestInit) => {
    if (String(input).endsWith("/links"))
      return Promise.resolve(Response.json({ links: [] }))
    open++
    peak = Math.max(peak, open)
    return hanging(init).finally(() => {
      open--
    })
  })
  vi.stubGlobal("fetch", fetch)
  const view = render(page("study"))
  await waitFor(() => expect(reads(fetch)).toHaveLength(1))
  for (const next of [false, true, false, true]) {
    view.rerender(page("study", next))
    await settle()
  }
  // Every abandoned read was replaced by one new read, never two at once.
  expect(reads(fetch).length).toBeGreaterThanOrEqual(2)
  expect(peak).toBe(1)
})

it("cancels a manual refresh on leaving, even when the page opened on a reused read", async () => {
  // Reuse requires the same India day as the pinned tracker replies.
  vi.setSystemTime(new Date("2026-12-26T09:30:00Z"))
  const user = userEvent.setup()
  const signals: AbortSignal[] = []
  const fetch = vi.fn(async (input: string, init: RequestInit) => {
    if (String(input).endsWith("/links")) return Response.json({ links: [] })
    if (sourceOf(String(input)) !== "study")
      return Response.json({ status: "disconnected" })
    signals.push(init.signal!)
    if (signals.length === 2) return hanging(init)
    return Response.json({
      status: "live",
      updated: "2026-12-26T09:30:00Z",
      values: { completed: 17, total: 50 },
    })
  })
  vi.stubGlobal("fetch", fetch)
  const view = render(page("study"))
  await screen.findByText("17")
  view.rerender(page("expenses"))
  view.rerender(page("study"))
  await pause()
  expect(signals).toHaveLength(1)
  await user.click(refreshButton("Study Sprint"))
  await waitFor(() => expect(signals).toHaveLength(2))
  view.rerender(page("study", false))
  expect(signals[1].aborted).toBe(true)
  await waitFor(() =>
    expect(
      screen
        .getByLabelText("Refresh Study Sprint")
        .getAttribute("aria-disabled")
    ).toBe("false")
  )
})

const week = (minutes: number) =>
  reply("health", {
    sessions: 1,
    minutes,
    gym: [{ day: "2026-12-21", type: "Mixed", minutes }],
  })
async function submitWorkout(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByText("Log gym session"))
  await user.type(screen.getByLabelText("Minutes"), "34")
  await user.click(screen.getByText("Review"))
  await user.click(screen.getByText("Confirm and save"))
}

it.each(["gym", "health", "overview"] as const)(
  "reads no hidden Health data after a save, then reads it when %s opens",
  async (next) => {
    const user = userEvent.setup()
    const write = deferred()
    const writes: RequestInit[] = []
    let healthReads = 0
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string, init: RequestInit) => {
        if (input.endsWith("/health/gym")) {
          writes.push(init)
          return write.promise
        }
        if (sourceOf(input) !== "health")
          return Response.json({ status: "disconnected" })
        healthReads++
        return Response.json(healthReads === 1 ? week(41) : week(52))
      })
    )
    const view = render(page("gym"))
    await submitWorkout(user)
    expect(writes).toHaveLength(1)
    view.rerender(page("gym", false))
    write.settle(Response.json({ status: "saved" }))
    await pause()
    expect(healthReads).toBe(1)
    expect(writes[0].signal?.aborted ?? false).toBe(false)

    view.rerender(page(next))
    if (next === "gym")
      expect(await screen.findByText("Session saved")).toBeTruthy()
    expect(await screen.findAllByText(/52m/)).toBeTruthy()
    expect(healthReads).toBe(2)
  }
)

it("replaces a read that began before a workout was saved", async () => {
  const user = userEvent.setup()
  const write = deferred()
  const older = deferred()
  let healthReads = 0
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      if (input.endsWith("/health/gym")) return write.promise
      if (sourceOf(input) !== "health")
        return Response.json({ status: "disconnected" })
      healthReads++
      if (healthReads === 2) return older.promise
      return Response.json(healthReads === 1 ? week(41) : week(52))
    })
  )
  render(page("gym"))
  await submitWorkout(user)
  await user.click(refreshButton("Gym"))
  expect(healthReads).toBe(2)
  write.settle(Response.json({ status: "saved" }))
  expect(await screen.findAllByText(/52m/)).toBeTruthy()
  // The older read answers last, with totals from before the save.
  older.settle(Response.json(week(41)))
  await pause()
  expect(screen.getAllByText(/52m/)[0]).toBeTruthy()
  expect(screen.queryByText(/41m/)).toBeNull()
  expect(healthReads).toBe(3)
})
