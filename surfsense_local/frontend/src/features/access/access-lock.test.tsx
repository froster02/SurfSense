import { QueryClientProvider, useQuery } from "@tanstack/react-query"
import { act, cleanup, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { TrackerPage } from "@/features/trackers/tracker-page"
import {
  contract,
  deferred,
  reply,
  sourceOf,
} from "@/features/trackers/tracker-page-harness"
import { request, requestJson } from "@/lib/api"
import { queryClient } from "@/lib/query-client"
import { render } from "@/test-utils"

import { AccessGate } from "./access-gate"
import type { AccessState } from "./api"

// The API answers 401: whatever the access service says next, or fails to say,
// the app must be gone from the page until it is known who is asking.

const PASSWORD = "correct horse battery" // pragma: allowlist secret
const signedIn: AccessState = {
  password: true,
  signedIn: true,
  host: false,
  source: "app",
  signInOff: false,
}
const signedOut = { ...signedIn, signedIn: false }
const json = (body: unknown) => () => Promise.resolve(Response.json(body))
type Answer = () => Promise<Response>

/** Caddy, the access service and the API, each as the test says it is now. */
function serve() {
  const now = {
    session: true,
    state: json(signedIn) as Answer,
    owner: "First owner",
  }
  const states: string[] = []
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const path = String(input)
      if (path === "/access/state") {
        states.push(path)
        return now.state()
      }
      if (path === "/access/sign-in") {
        now.session = true
        now.state = json(signedIn)
        return new Response(null, { status: 204 })
      }
      if (!now.session) return new Response(null, { status: 401 })
      const id = sourceOf(path)
      if (id) return Response.json(contract[id])
      if (path.endsWith("/links")) return Response.json({ links: [] })
      return Response.json({ name: now.owner })
    })
  )
  return { now, states }
}

function Private() {
  const { data } = useQuery({
    queryKey: ["owner"],
    queryFn: () => requestJson<{ name: string }>("/owner"),
  })
  return <p aria-label={`Private to ${data?.name}`}>{data?.name}</p>
}
const refused = () =>
  act(async () => {
    await request("/documents").catch(() => undefined)
  })
const html = () => document.documentElement.outerHTML
const locked = () =>
  screen.findByRole("heading", { name: "We couldn’t verify your session" })
const retry = () => screen.getByRole("button", { name: "Retry" })

async function open(server = serve()) {
  render(
    <QueryClientProvider client={queryClient}>
      <AccessGate>
        <Private />
      </AccessGate>
    </QueryClientProvider>
  )
  await screen.findByText("First owner")
  return server
}

afterEach(() => {
  cleanup()
  queryClient.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("the access gate after a 401", { tags: ["docker"] }, () => {
  it("takes the app away before the access service has answered", async () => {
    const { now } = await open()
    const check = deferred()
    now.session = false
    now.state = () => check.promise
    await refused()
    expect(html()).not.toContain("First owner")
    check.settle(Response.json(signedOut))
    expect(
      await screen.findByRole("heading", { name: "Sign in to SurfSense" })
    ).toBeTruthy()
  })

  it.each<[string, Answer]>([
    ["answers 503", async () => new Response(null, { status: 503 })],
    ["cannot be reached", () => Promise.reject(new TypeError("offline"))],
    ["answers with a page", async () => new Response("<html></html>")],
    ["answers with nothing", json(null)],
    ["answers half a state", json({ signedIn: true })],
    ["answers in other types", json({ ...signedIn, signedIn: "yes" })],
  ])("stays locked when the access service %s", async (_, state) => {
    const { now, states } = await open()
    now.session = false
    now.state = state
    await refused()
    expect(await locked()).toBeTruthy()
    expect(html()).not.toContain("First owner")
    expect(
      screen.getByText(
        "Your private workspace is locked until the connection is restored."
      )
    ).toBeTruthy()
    // It waits for the owner instead of asking on its own.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(states).toHaveLength(2)
  })

  it("opens again on a successful retry, and not before", async () => {
    const user = userEvent.setup()
    const { now, states } = await open()
    now.session = false
    now.state = async () => new Response(null, { status: 503 })
    await refused()
    await locked()
    await user.click(retry())
    expect(await locked()).toBeTruthy()
    expect(states).toHaveLength(3)
    now.session = true
    now.state = json(signedIn)
    now.owner = "Second owner"
    await user.click(retry())
    // Read again, not remembered.
    expect(await screen.findByText("Second owner")).toBeTruthy()
    expect(html()).not.toContain("First owner")
  })

  it("asks once however many requests are refused together", async () => {
    const { now, states } = await open()
    now.session = false
    now.state = json(signedOut)
    await act(async () => {
      await Promise.allSettled(
        Array.from({ length: 20 }, () => request("/documents"))
      )
    })
    await screen.findByLabelText("Password")
    expect(states).toHaveLength(2)
  })

  it("does not let an earlier yes outlive a later refusal", async () => {
    const { now } = await open()
    const early = deferred()
    now.session = false
    now.state = () => early.promise
    await refused()
    now.state = json(signedOut)
    await refused()
    const seen: string[] = []
    const watch = new MutationObserver(() => seen.push(html()))
    watch.observe(document.body, { childList: true, subtree: true })
    early.settle(Response.json(signedIn))
    expect(await screen.findByLabelText("Password")).toBeTruthy()
    watch.disconnect()
    expect(seen.join()).not.toContain("First owner")
  })

  it("asks again before a yes that a refusal overtook", async () => {
    const { now, states } = await open()
    const slow = deferred()
    const early = deferred()
    const fetch = vi.mocked(globalThis.fetch)
    // Two requests of one session; the second refusal comes during the check.
    fetch.mockImplementationOnce(
      async () => new Response(null, { status: 401 })
    )
    fetch.mockImplementationOnce(() => slow.promise)
    const both = [request("/a"), request("/b")].map((r) => r.catch(() => {}))
    now.session = false
    now.state = () => early.promise
    await act(() => both[0])
    slow.settle(new Response(null, { status: 401 }))
    await act(() => both[1])
    now.state = json(signedOut)
    early.settle(Response.json(signedIn))
    expect(await screen.findByLabelText("Password")).toBeTruthy()
    expect(states).toHaveLength(3)
  })

  it("does not reopen on its own a second time while the API keeps refusing", async () => {
    // A proxy that drops the cookie on the API's requests only, for example.
    const { now, states } = await open()
    now.session = false
    await refused()
    expect(await locked()).toBeTruthy()
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(states.length).toBeLessThanOrEqual(3)
    now.session = true
    await userEvent.setup().click(retry())
    expect(await screen.findByText("First owner")).toBeTruthy()
  })

  it("shows the next person nothing of the last one", async () => {
    const user = userEvent.setup()
    const { now } = await open()
    now.session = false
    now.state = json(signedOut)
    await refused()
    now.owner = "Second owner"
    await user.type(await screen.findByLabelText("Password"), PASSWORD)
    const seen: string[] = []
    const watch = new MutationObserver(() => seen.push(html()))
    watch.observe(document.body, { childList: true, subtree: true })
    await user.click(screen.getByRole("button", { name: "Sign in" }))
    expect(await screen.findByText("Second owner")).toBeTruthy()
    watch.disconnect()
    expect(seen.join()).not.toContain("First owner")
  })

  it("ignores a refusal that belongs to the session before this one", async () => {
    const user = userEvent.setup()
    const { now, states } = await open()
    const slow = deferred()
    vi.mocked(globalThis.fetch).mockImplementationOnce(() => slow.promise)
    const old = request("/slow").catch(() => {})
    now.session = false
    now.state = json(signedOut)
    await refused()
    await user.type(await screen.findByLabelText("Password"), PASSWORD)
    await user.click(screen.getByRole("button", { name: "Sign in" }))
    await screen.findByText("First owner")
    const asked = states.length
    slow.settle(new Response(null, { status: 401 }))
    await act(() => old)
    expect(screen.getByText("First owner")).toBeTruthy()
    expect(states).toHaveLength(asked)
  })

  it("leaves a half-typed password alone while requests go on being refused", async () => {
    const user = userEvent.setup()
    const { now, states } = await open()
    now.session = false
    now.state = json(signedOut)
    await refused()
    await user.type(await screen.findByLabelText("Password"), "corr")
    // Work begun before the lock may keep trying.
    await refused()
    await refused()
    expect(screen.getByLabelText<HTMLInputElement>("Password").value).toBe(
      "corr"
    )
    expect(states).toHaveLength(2)
  })

  it("offers the sign-in only where one is known to exist", async () => {
    const user = userEvent.setup()
    const { now } = await open()
    now.session = false
    now.state = async () => new Response(null, { status: 503 })
    await refused()
    await locked()
    await user.click(screen.getByRole("button", { name: "Sign in" }))
    await user.type(await screen.findByLabelText("Password"), PASSWORD)
    await user.click(screen.getByRole("button", { name: "Sign in" }))
    expect(await screen.findByText("First owner")).toBeTruthy()
  })

  it("keeps an instance with sign-in off open to a refusal's check, and locks it on an outage", async () => {
    const server = serve()
    server.now.state = json({ ...signedOut, password: false, signInOff: true })
    await open(server)
    await refused()
    expect(await screen.findByText("First owner")).toBeTruthy()
    server.now.session = false
    server.now.state = async () => new Response(null, { status: 503 })
    await refused()
    await locked()
    expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull()
  })

  it("still opens at the start when the access service cannot be read", async () => {
    const server = serve()
    server.now.state = async () => new Response(null, { status: 503 })
    await open(server)
  })

  it("empties the trackers, and no late answer refills them", async () => {
    const { now } = serve()
    const late = deferred()
    render(
      <AccessGate>
        <TrackerPage
          view="overview"
          active
          onSelect={() => {}}
          onBack={() => {}}
        />
      </AccessGate>
    )
    await waitFor(() => expect(html()).toMatch(/10,544/))
    const fetch = vi.mocked(globalThis.fetch)
    now.session = false
    now.state = async () => new Response(null, { status: 503 })
    // Three trackers are refused; the fourth answers long after.
    const real = fetch.getMockImplementation()!
    fetch.mockImplementation((input, init) =>
      sourceOf(String(input)) === "expenses" ? late.promise : real(input, init)
    )
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Refresh all" }))
    await locked()
    late.settle(Response.json(reply("expenses")))
    await act(async () => {})
    expect(html()).not.toMatch(
      /10,544|Groceries|Two Sum|9,250|of 50 questions|Strength/
    )
    expect(document.querySelectorAll("[hidden], [aria-label]")).toHaveLength(0)
  })
})
