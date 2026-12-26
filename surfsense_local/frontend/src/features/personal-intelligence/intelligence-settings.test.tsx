import { QueryClientProvider } from "@tanstack/react-query"
import { act, cleanup, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  deferred,
  setTabHidden,
} from "@/features/trackers/tracker-page-harness"
import { createQueryClient } from "@/lib/query-client"
import { render } from "@/test-utils"

import { IntelligenceSettings } from "./intelligence-settings"
import { contract, serve, type Id } from "./stand-in"

const TITLES: Record<Id, string> = {
  study: "Study Sprint",
  leetcode: "LeetcodeAgain",
  health: "Sentry Health",
  expenses: "Expense Filer",
}
const ALLOWED = { allowed: true }
const ALL = {
  study: ALLOWED,
  leetcode: ALLOWED,
  health: ALLOWED,
  expenses: ALLOWED,
}

const main = () =>
  screen.findByRole("switch", { name: "Use personal intelligence" })
const permission = (id: Id) =>
  screen.getByRole("switch", { name: `Use ${TITLES[id]}` })
const show = (id: Id) =>
  screen.getByRole("button", { name: `Show facts from ${TITLES[id]}` })
const clear = (id: Id) =>
  screen.getByRole("button", { name: `Clear facts from ${TITLES[id]}` })
const facts = (id: Id) =>
  screen.queryByRole("region", { name: `Facts from ${TITLES[id]}` })
const row = (id: Id) => screen.getByRole("listitem", { name: TITLES[id] })
const on = (toggle: HTMLElement) =>
  toggle.getAttribute("aria-checked") === "true"
const html = () => document.documentElement.outerHTML

/** The page with everything on, and the facts of some trackers showing. */
async function showing(...ids: Id[]) {
  const server = serve(ALL)
  server.now.enabled = true
  const user = userEvent.setup()
  const client = createQueryClient()
  const view = render(
    <QueryClientProvider client={client}>
      <IntelligenceSettings />
    </QueryClientProvider>
  )
  await main()
  for (const id of ids) {
    await user.click(show(id))
    await waitFor(() => expect(facts(id)?.querySelector("dl")).toBeTruthy())
  }
  return { ...server, ...view, client, user }
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["Date", "setInterval", "clearInterval"],
    shouldAdvanceTime: true,
    now: Date.parse("2026-12-26T14:30:00+05:30"),
  })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe("personal intelligence settings", () => {
  it("starts with everything off and asks no tracker for anything", async () => {
    const { calls } = serve()
    render(<IntelligenceSettings />)
    expect(on(await main())).toBe(false)
    for (const id of Object.keys(TITLES) as Id[]) {
      expect(on(permission(id))).toBe(false)
      expect(within(row(id)).queryByRole("button")).toBeNull()
    }
    expect(calls("facts")).toEqual([])
    expect(screen.getByText(/keeps no copy/)).toBeTruthy()
  })

  it("names the account that was on screen when it is allowed", async () => {
    const { calls } = serve()
    const user = userEvent.setup()
    render(<IntelligenceSettings />)
    await user.click(await main())
    await waitFor(async () => expect(on(await main())).toBe(true))
    await user.click(permission("health"))
    await screen.findByRole("button", { name: "Show facts from Sentry Health" })
    expect(on(permission("health"))).toBe(true)
    expect(on(permission("study"))).toBe(false)
    expect(
      calls("settings", "PUT").map(([url, init]) => [
        String(url).replace(/^\/api/, ""),
        JSON.parse(String(init?.body)),
      ])
    ).toEqual([
      ["/trackers/intelligence/settings", { enabled: true }],
      [
        "/trackers/intelligence/settings/health",
        { allowed: true, connection: "health-1" },
      ],
    ])
    expect(calls("facts")).toEqual([])
  })

  it("reads one tracker, once, when its facts are asked for", async () => {
    const { calls } = await showing("study")
    expect(calls("facts").map(([url]) => String(url))).toEqual([
      expect.stringContaining("/facts/study"),
    ])
    const shown = within(facts("study")!)
    expect(
      shown.getByText("Questions completed").nextSibling?.textContent
    ).toBe("8")
    expect(shown.getByText("Progress").nextSibling?.textContent).toBe("16%")
    expect(shown.getByText(/^Number of Islands/)).toBeTruthy()
    expect(shown.getByText(/14:30 IST/)).toBeTruthy()
  })

  it("shows Health and Gym from one read, and unknown never as zero", async () => {
    const { calls } = await showing("health")
    const shown = within(facts("health")!)
    const value = (label: string) =>
      shown.getByText(label).nextSibling?.textContent
    expect(value("Last night’s sleep")).toBe("Processing")
    expect(value("Average sleep")).toContain("6h 55m")
    expect(value("Average steps")).toContain("6,941")
    expect(value("Workouts")).toContain("3")
    expect(value("Workout time")).toContain("1h 40m")
    expect(calls("facts")).toHaveLength(1)
  })

  it("keeps money hidden where the owner hid it, for screen readers too", async () => {
    localStorage.setItem("surfsense:tracker-amounts:v1", "hidden")
    await showing("expenses")
    expect(
      within(facts("expenses")!).getAllByText("Amount hidden").length
    ).toBe(
      // This month, seven categories, the largest one, five months, the change.
      15
    )
    expect(html()).not.toMatch(/₹\d|10,544|2,650/)
  })

  it("shows money in rupees otherwise", async () => {
    await showing("expenses")
    const shown = within(facts("expenses")!)
    expect(shown.getByText("₹10,544.50", { selector: "dd" })).toBeTruthy()
    expect(shown.getByText(/\+₹2,650/)).toBeTruthy()
  })

  it("clears facts on request and does not read them again by itself", async () => {
    const { calls, user } = await showing("study")
    await user.click(clear("study"))
    expect(html()).not.toContain("Number of Islands")
    // The same button, so a keyboard keeps its place.
    expect(document.activeElement).toBe(show("study"))
    await act(() => vi.advanceTimersByTimeAsync(60_000))
    expect(calls("facts")).toHaveLength(1)
  })

  it("takes one tracker's facts away at once and leaves the others", async () => {
    const { now, user } = await showing("study", "leetcode")
    const answer = deferred()
    now.change = () => answer.promise
    await user.click(permission("study"))
    // Before the backend has answered.
    expect(html()).not.toContain("Number of Islands")
    expect(facts("leetcode")).toBeTruthy()
    now.sources.study.allowed = false
    answer.settle(Response.json({}))
    await waitFor(() => expect(row("study").querySelector("button")).toBeNull())
    expect(facts("leetcode")).toBeTruthy()
  })

  it("does not bring facts back when a tracker is allowed again", async () => {
    const { calls, user } = await showing("study")
    await user.click(permission("study"))
    await waitFor(() => expect(on(permission("study"))).toBe(false))
    await user.click(permission("study"))
    await screen.findByRole("button", { name: "Show facts from Study Sprint" })
    expect(facts("study")).toBeNull()
    expect(calls("facts")).toHaveLength(1)
  })

  it("takes all facts away when the feature is turned off", async () => {
    const { user } = await showing("study", "leetcode")
    await user.click(await main())
    expect(facts("study")).toBeNull()
    expect(facts("leetcode")).toBeNull()
    await waitFor(async () => expect(on(await main())).toBe(false))
    // The choice of trackers stays, and can still be taken back.
    expect(on(permission("study"))).toBe(true)
  })

  it.each([
    ["turned off", (s: Server) => void (s.now.enabled = false)],
    [
      "revoked",
      (s: Server) =>
        void Object.assign(s.now.sources.study, s.permission(false)),
    ],
    [
      "allowed for another account",
      (s: Server) =>
        void (s.now.sources.study = {
          connection: "study-2",
          network: true,
          ...s.permission(true),
        }),
    ],
    [
      "withdrawn and allowed again",
      (s: Server) =>
        void Object.assign(s.now.sources.study, s.permission(true)),
    ],
    [
      "cut off from the network",
      (s: Server) => void (s.now.sources.study.network = false),
    ],
    ["impossible to check", (s: Server) => void (s.now.down = true)],
  ])("drops facts soon after they are %s elsewhere", async (_, change) => {
    const server = await showing("study")
    change(server)
    await act(() => vi.advanceTimersByTimeAsync(11_000))
    await waitFor(() => expect(html()).not.toContain("Number of Islands"))
    // Found out from SurfSense alone.
    expect(server.calls("facts")).toHaveLength(1)
  })

  it("checks nothing in the background while no facts are showing", async () => {
    const { calls } = serve(ALL)
    render(<IntelligenceSettings />)
    await main()
    await act(() => vi.advanceTimersByTimeAsync(120_000))
    expect(calls("settings")).toHaveLength(1)
    expect(calls("facts")).toEqual([])
  })

  it("drops facts when the tab is hidden and at midnight in India", async () => {
    const { user, calls } = await showing("study")
    setTabHidden(true)
    expect(html()).not.toContain("Number of Islands")
    setTabHidden(false)
    expect(html()).not.toContain("Number of Islands")
    await user.click(show("study"))
    await screen.findByText(/^Number of Islands/)
    vi.setSystemTime(Date.parse("2026-12-27T00:00:01+05:30"))
    await act(() => vi.advanceTimersByTimeAsync(1_100))
    expect(html()).not.toContain("Number of Islands")
    expect(calls("facts")).toHaveLength(2)
  })

  it("cancels a read that is no longer wanted and ignores its answer", async () => {
    const server = serve(ALL)
    server.now.enabled = true
    const answer = deferred()
    let signal: AbortSignal | null | undefined
    server.now.facts = (init) => {
      signal = init?.signal
      return answer.promise
    }
    const user = userEvent.setup()
    render(<IntelligenceSettings />)
    await main()
    await user.click(show("study"))
    expect(within(facts("study")!).getByRole("status").textContent).toBe(
      "Checking…"
    )
    await user.click(clear("study"))
    expect(signal?.aborted).toBe(true)
    answer.settle(
      Response.json({ status: "live", facts: [], provenance: null })
    )
    await act(async () => {})
    expect(facts("study")).toBeNull()
  })

  it.each([
    ["expired", /no longer accepts the saved sign-in/],
    ["unavailable", /did not answer/],
    ["stale", /did not answer/],
  ])("says so when a source is %s, and only there", async (status, words) => {
    const { now, user } = await showing("leetcode")
    now.facts = async () =>
      Response.json({ status, facts: [], provenance: null })
    await user.click(show("study"))
    expect(await within(row("study")).findByText(words)).toBeTruthy()
    expect(facts("leetcode")?.querySelector("dl")).toBeTruthy()
  })

  it("never shows facts read under another permission than the one seen here", async () => {
    const { now, user } = await showing()
    now.facts = async () => Response.json(contract.study)
    await user.click(show("study"))
    await within(row("study")).findByText(/did not answer/)
    expect(html()).not.toContain("Number of Islands")
  })

  it("says when a change was not saved and shows what holds", async () => {
    const { now } = serve()
    now.change = async () => Response.json({ detail: "x" }, { status: 409 })
    const user = userEvent.setup()
    render(<IntelligenceSettings />)
    await main()
    await user.click(permission("study"))
    expect((await screen.findByRole("alert")).textContent).toMatch(/not saved/)
    expect(on(permission("study"))).toBe(false)
  })

  it("cannot allow a tracker without an account, and says why", async () => {
    serve({
      study: { connection: null, network: false },
      health: { allowed: true, network: false },
    }).now.enabled = true
    render(<IntelligenceSettings />)
    await main()
    expect(permission("study").getAttribute("aria-disabled")).toBe("true")
    expect(within(row("study")).getByText("Not connected")).toBeTruthy()
    expect(
      within(row("health")).getByText("Network access is off")
    ).toBeTruthy()
    // Permission can still be taken back there.
    expect(permission("health").getAttribute("aria-disabled")).toBeNull()
    expect(within(row("health")).queryByRole("button")).toBeNull()
  })

  it("offers to try again when settings cannot be read", async () => {
    const { now } = serve()
    now.down = true
    const user = userEvent.setup()
    render(<IntelligenceSettings />)
    await screen.findByRole("alert")
    expect(screen.queryByRole("switch")).toBeNull()
    now.down = false
    await user.click(screen.getByRole("button", { name: "Try again" }))
    expect(await main()).toBeTruthy()
  })

  it("stores nothing about facts in the browser or the query cache", async () => {
    const { unmount, client } = await showing(
      "study",
      "leetcode",
      "health",
      "expenses"
    )
    expect(localStorage.length + sessionStorage.length).toBe(0)
    expect(
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map((q) => q.state)
      )
    ).not.toMatch(/Islands|paise|two-sum/)
    unmount()
    expect(html()).not.toMatch(/Islands|₹|Two Sum/)
  })
})

type Server = ReturnType<typeof serve>
