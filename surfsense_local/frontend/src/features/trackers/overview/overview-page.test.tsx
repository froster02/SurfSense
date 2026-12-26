import { cleanup, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "@/test-utils"
import {
  contract,
  reads,
  region,
  refreshButton,
  reply,
  serve,
  settle,
  sourceOf,
} from "../tracker-page-harness"
import { Trackers } from "../tracker-page-host"

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

const start = (replies?: Parameters<typeof serve>[0]) => {
  const fetch = serve(replies)
  render(<Trackers start="overview" />)
  return fetch
}
const listed = (name: string) =>
  within(region(name))
    .getAllByRole("listitem")
    .map((row) => row.textContent)

it("ranks today's priorities from all four trackers", async () => {
  start()
  await screen.findByRole("region", { name: "Expenses" })
  expect(listed("Today’s priorities")).toEqual([
    "Review 5 LeetCode problems2 overdue · Start with Two SumReview",
    "Study: Number of IslandsNext must-do question in Graphs — BFS / DFS / Topological SortContinue",
    "Log a workout if you trained todayNone recorded today · 3 sessions this weekLog",
    "Check your latest sleep6h 55m · Fri, Dec 25View",
    "Look over this month’s spending10 purchasesView",
  ])
  expect(screen.getByText("Saturday, December 26")).toBeTruthy()
  expect(screen.getByText(/4 of 4 updated 14:30 IST/)).toBeTruthy()
})

it("gives each tracker its own snapshot and a way into its page", async () => {
  start()
  await screen.findByRole("region", { name: "Expenses" })
  expect(region("Study Sprint").textContent).toContain("8 of 50 questions")
  expect(region("LeetCode").textContent).toContain("Due now52 overdue")
  expect(region("Health & Sleep").textContent).toContain("Steps today3,410")
  expect(region("Gym").textContent).toContain("3 sessions1h 40m")
  expect(region("Expenses").textContent).toContain("₹10,544.50")
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: "Review the next 3" }))
  expect(
    screen.getByRole("heading", { level: 1, name: "LeetCode" })
  ).toBeTruthy()
})

it("welcomes an owner with nothing connected and invents no numbers", async () => {
  start({})
  const setup = await screen.findByRole("region", {
    name: "Connect your trackers",
  })
  expect(within(setup).getAllByRole("listitem")).toHaveLength(4)
  expect(
    screen.queryByRole("region", { name: "Today’s priorities" })
  ).toBeNull()
  expect(setup.textContent).not.toMatch(/\d/)
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: "Set up Expense Filer" }))
  expect(screen.getByRole("button", { name: "Connect" })).toBeTruthy()
})

it("shows each problem once and keeps the working trackers", async () => {
  start({
    study: contract.study,
    leetcode: { status: "expired" },
    health: { status: "unavailable" },
  })
  expect(
    await screen.findByRole("region", { name: "Study Sprint" })
  ).toBeTruthy()
  await waitFor(() =>
    expect(listed("Connections")).toEqual([
      "Sentry Health · Sync failedTry again",
      "Expense Filer · Not connectedSet up",
    ])
  )
  // Heard out of context, each button still names its tracker.
  expect(
    screen.getByRole("button", { name: "Try again Sentry Health" })
  ).toBeTruthy()
  expect(listed("Today’s priorities")[0]).toContain("Reconnect LeetcodeAgain")
  for (const name of ["LeetCode", "Gym", "Expenses"])
    expect(screen.queryByRole("region", { name })).toBeNull()
})

it("refreshes one tracker without asking the others", async () => {
  const fetch = start()
  await screen.findByRole("region", { name: "Study Sprint" })
  await waitFor(() => expect(reads(fetch)).toHaveLength(4))
  await settle()
  await userEvent.setup().click(refreshButton("Study Sprint"))
  await waitFor(() => expect(reads(fetch)).toHaveLength(5))
  expect(sourceOf(reads(fetch)[4])).toBe("study")
})

it("says there is nothing to do rather than making something up", async () => {
  start({
    study: reply("study", { completed: null, total: null, topics: null }),
  })
  expect(
    await screen.findByText("Nothing needs you in the connected trackers.")
  ).toBeTruthy()
})

it("sends the owner to the access question when network access is refused", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) =>
      sourceOf(input) === "expenses"
        ? Response.json(
            {
              detail: {
                code: "egress_disabled",
                message: "Off",
                destination: "host:example.supabase.co",
                host: "example.supabase.co",
              },
            },
            { status: 403 }
          )
        : Response.json(sourceOf(input) === "study" ? contract.study : {})
    )
  )
  render(<Trackers start="overview" />)
  await userEvent
    .setup()
    .click(
      await screen.findByRole("button", { name: "Review access Expense Filer" })
    )
  expect(
    screen.getByRole("heading", { name: "Network access is off" })
  ).toBeTruthy()
})
