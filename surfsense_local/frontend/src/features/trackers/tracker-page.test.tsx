import { act, cleanup, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "@/test-utils"
import { TrackerPage } from "./tracker-page"
import type { TrackerView } from "./tracker-sources"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const page = (view: TrackerView, active = true) => (
  <TrackerPage view={view} active={active} onBack={() => {}} />
)
// Tracker reads only; the links list is read once and is no tracker.
const reads = (fetch: ReturnType<typeof vi.fn>) =>
  fetch.mock.calls
    .map(([input]) => String(input))
    .filter((url) => !url.endsWith("/links"))
// The API envelope: the workouts sit in `values`, next to the numbers.
const live = {
  status: "live",
  updated: "2026-12-26T09:30:00Z",
  values: { steps: 2010, sessions: 0, minutes: null, gym: [] },
}
function serve(
  body: (url: string) => unknown = () => ({ status: "disconnected" })
) {
  const fetch = vi.fn(async (input: string) =>
    Response.json(body(String(input)))
  )
  vi.stubGlobal("fetch", fetch)
  return fetch
}
// Lets pending fetch promises and their state updates settle under fake timers.
async function settle() {
  for (let i = 0; i < 10; i++) await act(async () => {})
}

it("refreshes independently, clears failures and never shows raw errors", async () => {
  const user = userEvent.setup()
  let fail = false
  const fetch = serve((url) => {
    if (url.endsWith("/study")) {
      if (fail) throw new Error("private diagnostic")
      return {
        status: "live",
        updated: "2026-12-26T09:30:00Z",
        values: { completed: 17 },
      }
    }
    if (url.endsWith("/expenses")) return { status: "unavailable" }
    return { status: "disconnected" }
  })
  render(page("overview"))
  expect(await screen.findByText("17")).toBeTruthy()
  expect(await screen.findByText("Sync failed")).toBeTruthy()
  expect(reads(fetch)).toHaveLength(4)
  fail = true
  await user.click(screen.getByRole("button", { name: "Refresh all" }))
  await waitFor(() => expect(screen.queryByText("17")).toBeNull())
  expect(screen.queryByText("private diagnostic")).toBeNull()
  expect(reads(fetch)).toHaveLength(8)
})

it("reads every tracker on the overview but only its own source on a page", async () => {
  const fetch = serve(() => ({ status: "disconnected" }))
  const view = render(page("overview"))
  await waitFor(() => expect(reads(fetch)).toHaveLength(4))
  view.unmount()
  cleanup()
  fetch.mockClear()
  render(page("study"))
  await waitFor(() => expect(reads(fetch)).toHaveLength(1))
  expect(reads(fetch)[0].endsWith("/trackers/study")).toBe(true)
  await settle()
  expect(reads(fetch)).toHaveLength(1)
})

it("reads a single source for the Gym page and shows the logging form only there", async () => {
  const fetch = serve((url) =>
    url.endsWith("/health") ? live : { status: "disconnected" }
  )
  const view = render(page("gym"))
  await screen.findByText("Log gym session")
  expect(reads(fetch).map((u) => u.slice(-7))).toEqual(["/health"])
  view.rerender(page("health"))
  expect(screen.queryByRole("button", { name: "Log gym session" })).toBeNull()
})

it("lists this week's workouts newest first, with totals, from the real envelope", async () => {
  serve((url) =>
    url.endsWith("/health")
      ? {
          status: "live",
          updated: "2026-12-26T09:30:00Z",
          values: {
            steps: 2010,
            sessions: 2,
            minutes: 80,
            gym: [
              { day: "2026-12-22", type: "Strength", minutes: 50 },
              { day: "2026-12-24", type: "Cardio", minutes: 30 },
            ],
          },
        }
      : { status: "disconnected" }
  )
  render(page("gym"))
  const items = await screen.findAllByRole("listitem")
  expect(items).toHaveLength(2)
  expect(items[0].textContent).toContain("Cardio")
  expect(items[1].textContent).toContain("Strength")
  expect(screen.getByText("80")).toBeTruthy()
  expect(screen.getByText("2")).toBeTruthy()
  expect(screen.queryByText("No workouts logged this week.")).toBeNull()
})

it("shows an empty state for a week with no workouts", async () => {
  serve((url) => (url.endsWith("/health") ? live : { status: "disconnected" }))
  render(page("gym"))
  expect(await screen.findByText("No workouts logged this week.")).toBeTruthy()
})

it("only submits a workout after review and confirmation", async () => {
  const user = userEvent.setup()
  // A message that cannot be formatted is reported here and shown untranslated.
  const reported = vi.spyOn(console, "error")
  const writes: RequestInit[] = []
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init: RequestInit) => {
      if (input.endsWith("/health/gym")) {
        writes.push(init)
        return Response.json({ status: "saved" })
      }
      if (input.endsWith("/health")) return Response.json(live)
      return Response.json({ status: "disconnected" })
    })
  )
  render(page("gym"))
  await user.click(await screen.findByText("Log gym session"))
  await user.click(screen.getByText("Cardio"))
  await user.type(screen.getByLabelText("Minutes"), "34")
  await user.click(screen.getByText("Review"))
  expect(writes).toHaveLength(0)
  await user.click(screen.getByText("Confirm and save"))
  expect(await screen.findByText("Session saved")).toBeTruthy()
  expect(writes).toHaveLength(1)
  expect(JSON.parse(String(writes[0].body))).toMatchObject({
    confirmed: true,
    minutes: 34,
    type: "Cardio",
  })
  expect(reported).not.toHaveBeenCalled()
})

it("keeps a gym draft and reads nothing again when switching between pages", async () => {
  const user = userEvent.setup()
  const fetch = serve((url) =>
    url.endsWith("/health") ? live : { status: "disconnected" }
  )
  const view = render(page("gym"))
  await user.click(await screen.findByText("Log gym session"))
  await user.type(screen.getByLabelText("Minutes"), "34")
  const calls = fetch.mock.calls.length
  view.rerender(page("expenses"))
  expect(screen.queryByRole("region", { name: "Sentry Health" })).toBeNull()
  expect(screen.getByRole("region", { name: "Expense Filer" })).toBeTruthy()
  view.rerender(page("gym"))
  expect(screen.getByLabelText<HTMLInputElement>("Minutes").value).toBe("34")
  expect(fetch.mock.calls.length).toBe(calls)
})

it("polls only the open page's source, and stops when the page closes", async () => {
  vi.useFakeTimers()
  const fetch = serve()
  const view = render(page("study"))
  await settle()
  act(() => vi.advanceTimersByTime(1))
  await settle()
  expect(reads(fetch)).toHaveLength(1)
  act(() => vi.advanceTimersByTime(60000))
  await settle()
  expect(reads(fetch)).toHaveLength(2)
  expect(reads(fetch).every((u) => u.endsWith("/trackers/study"))).toBe(true)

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
  const fetch = serve()
  render(page("study"))
  await waitFor(() => expect(reads(fetch)).toHaveLength(1))
  document.dispatchEvent(new Event("visibilitychange"))
  await waitFor(() => expect(reads(fetch)).toHaveLength(2))
  expect(reads(fetch).every((u) => u.endsWith("/trackers/study"))).toBe(true)
})

it("reuses a read made within a minute and reads again after a forced refresh", async () => {
  const user = userEvent.setup()
  const fetch = serve()
  const view = render(page("overview"))
  await waitFor(() => expect(reads(fetch)).toHaveLength(4))
  view.rerender(page("overview", false))
  view.rerender(page("overview"))
  await settle()
  expect(reads(fetch)).toHaveLength(4)

  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 61000)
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
  render(page("study"))
  await waitFor(() => expect(reads(fetch)).toHaveLength(1))
  // Refresh all replaces the pending read; the card's own refresh then waits for it.
  await user.click(screen.getByRole("button", { name: "Refresh all" }))
  await waitFor(() => expect(reads(fetch)).toHaveLength(2))
  await user.click(screen.getByRole("button", { name: "Refresh Study Sprint" }))
  await settle()
  expect(reads(fetch)).toHaveLength(2)
})

it("clears an unfinished connection form when its page is left, and leaves no credential in the DOM", async () => {
  const user = userEvent.setup()
  serve()
  const view = render(page("study"))
  await user.click((await screen.findAllByText("Connect"))[0])
  await user.type(
    screen.getByLabelText("Publishable or anon key"),
    "sb_publishable_synthetic"
  )
  view.rerender(page("overview"))
  view.rerender(page("study"))
  expect(screen.queryByLabelText("Publishable or anon key")).toBeNull()
  expect(document.querySelector('input[type="password"]')).toBeNull()
  await user.click((await screen.findAllByText("Connect"))[0])
  expect(
    screen.getByLabelText<HTMLInputElement>("Publishable or anon key").value
  ).toBe("")
})

it("clears the connection form when the owner returns to chat", async () => {
  const user = userEvent.setup()
  serve()
  const view = render(page("study"))
  await user.click((await screen.findAllByText("Connect"))[0])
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
  serve()
  render(page("study"))
  await user.click((await screen.findAllByText("Connect"))[0])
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
  await user.click((await screen.findAllByText("Connect"))[0])
  await user.type(screen.getByLabelText("Supabase project reference"), project)
  await user.type(screen.getByLabelText("Publishable or anon key"), token)
  await user.click(
    screen
      .getByLabelText("Supabase project reference")
      .closest("form")!
      .querySelector("button")!
  )
  await user.click(await screen.findByText("Sign in with GitHub"))
  expect(opener).toHaveBeenCalledWith(url, "_blank", "noopener,noreferrer")
  expect(JSON.stringify(localStorage)).not.toContain(token)
})

// A read that waits until its signal aborts, like a slow network.
const hanging = (init: RequestInit) =>
  new Promise<Response>((_, reject) =>
    init.signal?.addEventListener("abort", () =>
      reject(new DOMException("aborted", "AbortError"))
    )
  )
// A write the test settles by hand; it must not be aborted by navigation.
function deferred() {
  let settle!: (response: Response) => void
  const promise = new Promise<Response>((resolve) => (settle = resolve))
  return { promise, settle }
}
const refreshButton = (name: string) =>
  screen.getByRole("button", { name: `Refresh ${name}` }) as HTMLButtonElement

it("re-enables refresh after a manual refresh is cut short by navigation", async () => {
  const user = userEvent.setup()
  let call = 0
  const fetch = vi.fn(async (input: string, init: RequestInit) => {
    if (String(input).endsWith("/links")) return Response.json({ links: [] })
    call++
    if (call === 2) return hanging(init)
    return Response.json({
      status: "live",
      updated: "2026-12-26T09:30:00Z",
      values: { completed: 17 },
    })
  })
  vi.stubGlobal("fetch", fetch)
  const view = render(page("study"))
  await screen.findByText("17")
  await user.click(refreshButton("Study Sprint"))
  await waitFor(() => expect(refreshButton("Study Sprint").disabled).toBe(true))
  view.rerender(page("expenses"))
  view.rerender(page("study"))
  await waitFor(() =>
    expect(refreshButton("Study Sprint").disabled).toBe(false)
  )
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
        values: { completed: 17 },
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
  await user.click((await screen.findAllByText("Connect"))[0])
  await user.type(
    screen.getByLabelText("Supabase project reference"),
    "a".repeat(20)
  )
  await user.type(
    screen.getByLabelText("Publishable or anon key"),
    "sb_publishable_synthetic"
  )
  await user.click(
    screen
      .getByLabelText("Supabase project reference")
      .closest("form")!
      .querySelector("button")!
  )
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
  const user = userEvent.setup()
  const signals: AbortSignal[] = []
  const fetch = vi.fn(async (input: string, init: RequestInit) => {
    if (String(input).endsWith("/links")) return Response.json({ links: [] })
    if (!String(input).endsWith("/study"))
      return Response.json({ status: "disconnected" })
    signals.push(init.signal!)
    if (signals.length === 2) return hanging(init)
    return Response.json({
      status: "live",
      updated: "2026-12-26T09:30:00Z",
      values: { completed: 17 },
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
      screen.getByLabelText<HTMLButtonElement>("Refresh Study Sprint").disabled
    ).toBe(false)
  )
})

// Real time for a zero-delay read to start, so "no read" is a real observation.
const pause = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
const week = (sessions: number, minutes: number) => ({
  status: "live",
  updated: "2026-12-26T09:30:00Z",
  values: { steps: 2010, sessions, minutes, gym: [] },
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
        if (!input.endsWith("/health"))
          return Response.json({ status: "disconnected" })
        healthReads++
        return Response.json(healthReads === 1 ? week(1, 41) : week(2, 75))
      })
    )
    const view = render(page("gym"))
    await submitWorkout(user)
    expect(writes).toHaveLength(1)
    view.rerender(page("gym", false))
    write.settle(Response.json({ status: "saved" }))
    expect(await screen.findByText("Session saved")).toBeTruthy()
    await pause()
    expect(healthReads).toBe(1)
    expect(writes[0].signal?.aborted ?? false).toBe(false)

    view.rerender(page(next))
    expect(await screen.findByText("75")).toBeTruthy()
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
      if (!input.endsWith("/health"))
        return Response.json({ status: "disconnected" })
      healthReads++
      if (healthReads === 2) return older.promise
      return Response.json(healthReads === 1 ? week(1, 41) : week(2, 75))
    })
  )
  render(page("gym"))
  await submitWorkout(user)
  await user.click(refreshButton("Sentry Health"))
  expect(healthReads).toBe(2)
  write.settle(Response.json({ status: "saved" }))
  expect(await screen.findByText("75")).toBeTruthy()
  // The older read answers last, with totals from before the save.
  older.settle(Response.json(week(1, 41)))
  await pause()
  expect(screen.getByText("75")).toBeTruthy()
  expect(screen.queryByText("41")).toBeNull()
  expect(healthReads).toBe(3)
})
