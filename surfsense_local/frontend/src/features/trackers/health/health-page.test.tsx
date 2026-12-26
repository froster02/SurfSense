import { cleanup, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "@/test-utils"
import { page, reply, serve } from "../tracker-page-harness"
import { Trackers } from "../tracker-page-host"

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

const open = async (values?: Record<string, unknown>) => {
  serve({ health: reply("health", values) })
  render(page("health"))
  await screen.findByRole("region", { name: "Steps" })
}
const chart = (name: string) =>
  within(screen.getByRole("list", { name }))
    .getAllByRole("listitem")
    .map((day) => day.querySelector(".sr-only")?.textContent)

it("dates the latest sleep and does not pass it off as today's", async () => {
  await open()
  const sleep = screen.getByRole("region", { name: "Sleep" })
  expect(sleep.textContent).toContain("Latest sleep · Fri, Dec 25")
  expect(sleep.textContent).toContain("6h 55m")
  expect(sleep.textContent).toContain("Sat, Dec 26 is still being processed.")
})

it("draws gaps, pending nights and corrections apart from zero", async () => {
  await open()
  expect(chart("Sleep over seven days")).toEqual([
    "Sun, Dec 20: 6h 42m",
    "Mon, Dec 21: 7h 12m",
    "Tue, Dec 22: 6h 28m",
    "Wed, Dec 23: No data",
    "Thu, Dec 24: 7h 20m, Corrected",
    "Fri, Dec 25: 6h 55m",
    "Sat, Dec 26: Processing",
  ])
  expect(chart("Steps over seven days")).toEqual([
    "Sun, Dec 20: 8,120",
    "Mon, Dec 21: 10,432",
    "Tue, Dec 22: 0",
    "Wed, Dec 23: No data",
    "Thu, Dec 24: 6,904",
    "Fri, Dec 25: 9,250",
    "Sat, Dec 26: 3,410 so far",
  ])
})

it("says what each average is over", async () => {
  await open()
  const sleep = screen.getByRole("region", { name: "Sleep" })
  expect(sleep.textContent).toContain("Average6h 55m5 nights of 7")
  const steps = screen.getByRole("region", { name: "Steps" })
  expect(steps.textContent).toContain("Average6,9415 full days, without today")
  expect(steps.textContent).toContain("Best day10,432Mon, Dec 21")
  expect(steps.textContent).toContain("Yesterday: +2,886 steps")
})

it("lines up sleep and workouts by date, and admits what it cannot see", async () => {
  await open()
  const row = (day: string) =>
    screen.getByRole("rowheader", { name: day }).closest("tr")?.textContent
  expect(row("Wed, Dec 23")).toContain("Cardio 30m, Other 20m")
  expect(row("Thu, Dec 24")).toContain("None recorded")
  // Last week's workouts are not in the reply.
  expect(row("Sun, Dec 20")).toContain("Not available")
})

it("separates the Google import from this sync", async () => {
  await open()
  expect(
    screen.getByText(/last imported from Google on Sat, Dec 26 at 07:42 IST/)
  ).toBeTruthy()
  expect(screen.getByText("Updated 14:30 IST")).toBeTruthy()
})

it("keeps zero steps and unknown steps apart", async () => {
  await open({ steps: 0 })
  const steps = () => screen.getByRole("region", { name: "Steps" }).textContent
  expect(steps()).toContain("Steps today0")
  cleanup()
  await open({ steps: null, days: undefined, gym: undefined })
  expect(steps()).toContain("Steps today—No data")
  expect(screen.getByText(/last seven days are not available/)).toBeTruthy()
})

it("goes to Gym and moves focus with it", async () => {
  serve({ health: reply("health") })
  render(<Trackers start="health" />)
  await userEvent
    .setup()
    .click(await screen.findByRole("button", { name: "Go to Gym" }))
  const heading = screen.getByRole("heading", { level: 1, name: "Gym" })
  expect(document.activeElement).toBe(heading)
})
