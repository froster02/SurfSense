import { act, cleanup, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "@/test-utils"
import { indiaDay } from "../india-time"
import {
  contract,
  deferred,
  outside,
  page,
  reply,
  setTabHidden,
  sourceOf,
} from "../tracker-page-harness"

// A workout is typed for one account and one day. It must not reach another.

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const minutes = () => screen.queryByLabelText<HTMLInputElement>("Minutes")
const confirm = () => screen.queryByRole("button", { name: "Confirm and save" })
const saves = (fetch: ReturnType<typeof vi.fn>) =>
  fetch.mock.calls
    .filter(([url]) => String(url).endsWith("/health/gym"))
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)))
async function draft(user = userEvent.setup()) {
  await user.click(
    await screen.findByRole("button", { name: "Log gym session" })
  )
  await user.type(screen.getByLabelText("Minutes"), "34")
  await user.click(screen.getByRole("button", { name: "Review" }))
  expect(confirm()).toBeTruthy()
  return user
}

it("comes back to a reviewed workout while the same account is connected", async () => {
  outside()
  const view = render(page("gym"))
  await draft()
  setTabHidden(true)
  setTabHidden(false)
  expect(
    await screen.findByRole("button", { name: "Confirm and save" })
  ).toBeTruthy()
  view.rerender(page("gym", false))
  view.rerender(page("gym"))
  expect(
    await screen.findByRole("button", { name: "Confirm and save" })
  ).toBeTruthy()
})

it("reviews a workout in an app opened over plain HTTP", async () => {
  outside()
  // Browsers leave randomUUID out there.
  vi.stubGlobal("crypto", {
    getRandomValues: crypto.getRandomValues.bind(crypto),
  })
  render(page("gym"))
  await draft()
})

it.each([
  ["replaced by another", (s: Server) => s.connect("health", "another")],
  [
    "unable to say which it is",
    (s: Server) =>
      s.answer("health", { ...reply("health"), connection: undefined }),
  ],
])(
  "drops a reviewed workout when the account behind it is %s",
  async (_, change) => {
    const server = outside()
    render(page("gym"))
    await draft()
    setTabHidden(true)
    change(server)
    setTabHidden(false)
    await screen.findByRole("button", { name: "Log gym session" })
    expect(confirm()).toBeNull()
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Log gym session" }))
    expect(minutes()?.value).toBe("")
    expect(saves(server.fetch)).toEqual([])
  }
)
type Server = ReturnType<typeof outside>

it("drops it when the account was replaced while the page stayed open", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const server = outside()
  render(page("gym"))
  await draft(userEvent.setup({ advanceTimers: vi.advanceTimersByTime }))
  server.connect("health", "another")
  await act(() => vi.advanceTimersByTimeAsync(60_000))
  expect(screen.getByRole("button", { name: "Log gym session" })).toBeTruthy()
  expect(confirm()).toBeNull()
})

it.each([
  ["Not connected", { status: "disconnected" }],
  ["Sign in again", { status: "expired" }],
])("drops it for good once the source says %s", async (problem, gone) => {
  const server = outside()
  render(page("gym"))
  await draft()
  server.answer("health", gone)
  setTabHidden(true)
  setTabHidden(false)
  await waitFor(() => expect(confirm()).toBeNull())
  await screen.findByRole("heading", { name: problem })
  // Even the very same connection coming back does not bring it along.
  server.answer("health", contract.health)
  setTabHidden(true)
  setTabHidden(false)
  await screen.findByRole("button", { name: "Log gym session" })
  expect(confirm()).toBeNull()
})

it("tells the server which connection it was reviewed for", async () => {
  const { fetch } = outside({
    health: { ...contract.health, connection: "one" },
  })
  render(page("gym"))
  const user = await draft()
  await user.click(confirm()!)
  await waitFor(() => expect(saves(fetch)).toHaveLength(1))
  expect(saves(fetch)[0]).toMatchObject({ connection: "one", minutes: 34 })
})

it("shows no result of the last account's save to the next one", async () => {
  const write = deferred()
  let owner = "one"
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.endsWith("/health/gym")) return write.promise
      return Response.json(
        sourceOf(url) === "health"
          ? { ...contract.health, connection: owner }
          : { links: [] }
      )
    })
  )
  render(page("gym"))
  const user = await draft()
  await user.click(confirm()!)
  owner = "two"
  setTabHidden(true)
  setTabHidden(false)
  await screen.findByRole("button", { name: "Log gym session" })
  write.settle(Response.json({ status: "unavailable" }))
  await act(async () => {})
  expect(document.body.textContent).not.toMatch(/not confirmed/)
  expect(confirm()).toBeNull()
})

it("asks for a new review after midnight in India and keeps what was typed", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.setSystemTime(new Date("2026-12-26T23:59:50+05:30"))
  const bodies: Record<string, unknown>[] = []
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/health/gym")) {
        bodies.push(JSON.parse(String(init?.body)))
        return Response.json({ status: "saved" })
      }
      if (sourceOf(url) !== "health") return Response.json({ links: [] })
      const day = indiaDay(Date.now())
      return Response.json({
        ...reply("health", {
          sessions: 0,
          minutes: null,
          gym: [],
          days: [{ day, steps: null, sleepStatus: "missing" }],
        }),
        updated: new Date().toISOString(),
      })
    })
  )
  render(page("gym"))
  const user = await draft(
    userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  )
  await act(() => vi.advanceTimersByTimeAsync(12_000))
  expect(confirm()).toBeNull()
  expect(minutes()?.value).toBe("34")
  expect(screen.getByRole("alert").textContent).toContain("the day changed")
  await user.click(screen.getByRole("button", { name: "Review" }))
  await user.click(confirm()!)
  await waitFor(() => expect(bodies).toHaveLength(1))
  expect(bodies[0].day).toBe("2026-12-27")
})

it("requires a named Health reading before reviewing a workout", async () => {
  const server = outside({ health: { ...contract.health, connection: null } })
  render(page("gym"))
  const user = userEvent.setup()
  await user.click(
    await screen.findByRole("button", { name: "Log gym session" })
  )
  await user.type(screen.getByLabelText("Minutes"), "34")
  await user.click(screen.getByRole("button", { name: "Review" }))
  expect(confirm()).toBeNull()
  expect(saves(server.fetch)).toEqual([])
})
