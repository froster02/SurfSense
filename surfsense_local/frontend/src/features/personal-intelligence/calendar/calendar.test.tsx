import { QueryClientProvider } from "@tanstack/react-query"
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, it, expect, vi } from "vitest"
import { createQueryClient } from "@/lib/query-client"
import { render } from "@/test-utils"
import { deferred } from "@/features/trackers/tracker-page-harness"
import { schedule } from "../planner/schedule"
import { Calendar } from "./calendar"
import { useCalendar } from "./use-calendar"

const day = "2026-12-27"
const live = { status: "live", day, connection: "one", busy: [[540, 600]] }
function Preview() {
  const calendar = useCalendar(day)
  const result = schedule(
    {
      duration: 30,
      buffer: 0,
      revision: "r",
      sleep: null,
      windows: [{ kind: "active", start: 540, end: 720, days: [7] }],
    },
    7,
    540,
    [
      { kind: "manual", title: "demo", priority: 1, id: "a", duration: 30 },
      {
        kind: "manual",
        title: "fixed",
        priority: 1,
        id: "b",
        duration: 10,
        pin: 570,
      },
    ],
    calendar.busy
  )
  return (
    <>
      <Calendar state={calendar} />
      <output>{result.blocks.map((b) => b.task.id + b.start).join(",")}</output>
    </>
  )
}
function mount(answer: () => Promise<Response>) {
  const client = createQueryClient()
  const server = { connection: "one" }
  const fetch = vi.fn(async (input: string, init?: RequestInit) => {
    if (String(input).endsWith("/availability")) return answer()
    if (init?.method === "DELETE")
      return Response.json({ status: "disconnected" })
    return Response.json({ status: "connected", connection: server.connection })
  })
  vi.stubGlobal("fetch", fetch)
  render(
    <QueryClientProvider client={client}>
      <Preview />
    </QueryClientProvider>
  )
  return { client, server, fetch }
}
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
const check = () => screen.findByRole("button", { name: "Check availability" })
it("only requests on demand, moves flexible work and never moves a conflicting pin", async () => {
  const { fetch } = mount(async () => Response.json(live))
  const button = await check()
  expect(fetch.mock.calls).toHaveLength(1)
  fireEvent.click(button)
  await screen.findByText("a600")
  expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toEqual({
    connection: "one",
  })
  fireEvent.click(screen.getByRole("button", { name: "Use routine only" }))
  await screen.findByText("a540,b570")
})
it.each([
  { status: "unavailable" },
  { ...live, busy: [[600, 510]] },
  { ...live, day: "2025-01-01" },
  { ...live, connection: "other" },
])(
  "pauses for unavailable, malformed or obsolete coverage %#",
  async (reply) => {
    mount(async () => Response.json(reply))
    fireEvent.click(await check())
    await screen.findByText(/Availability unknown/)
    expect(document.querySelector("output")!.textContent).toBe("")
  }
)
it("drops a late reply from a replaced account", async () => {
  const request = deferred()
  const { client, server } = mount(() => request.promise)
  fireEvent.click(await check())
  server.connection = "two"
  await act(async () => {
    await client.invalidateQueries()
    request.settle(Response.json(live))
  })
  await waitFor(() =>
    expect(document.querySelector("output")!.textContent).toBe("")
  )
})

it("expires busy times after five minutes without asking Google in the background", async () => {
  vi.useFakeTimers()
  try {
    const { fetch } = mount(async () => Response.json(live))
    await act(() => vi.advanceTimersByTimeAsync(50))
    fireEvent.click(screen.getByRole("button", { name: "Check availability" }))
    await act(() => vi.advanceTimersByTimeAsync(50))
    expect(document.querySelector("output")!.textContent).toBe("a600")
    await act(() => vi.advanceTimersByTimeAsync(300000))
    expect(document.querySelector("output")!.textContent).toBe("")
    expect(
      fetch.mock.calls.filter(([path]) =>
        String(path).endsWith("/availability")
      )
    ).toHaveLength(1)
  } finally {
    vi.useRealTimers()
  }
})
