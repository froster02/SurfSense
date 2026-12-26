import { cleanup, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "@/test-utils"
import { deferred, page, reply, serve, sourceOf } from "../tracker-page-harness"

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

const open = async (values?: Record<string, unknown>) => {
  serve({ health: reply("health", values) })
  render(page("gym"))
  await screen.findByRole("region", { name: "This week" })
}
/** Serves the contract, and answers each save with what `save` returns. */
function serveSaves(save: () => Response | Promise<Response>) {
  const bodies: Record<string, unknown>[] = []
  let reads = 0
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init: RequestInit) => {
      if (input.endsWith("/health/gym")) {
        bodies.push(JSON.parse(String(init.body)))
        return save()
      }
      if (sourceOf(input) === "health") reads++
      return Response.json(reply("health"))
    })
  )
  return { bodies, reads: () => reads }
}
async function review(minutes: string) {
  const user = userEvent.setup()
  await user.click(
    await screen.findByRole("button", { name: "Log gym session" })
  )
  await user.click(screen.getByRole("button", { name: "Cardio" }))
  if (minutes) await user.type(screen.getByLabelText("Minutes"), minutes)
  await user.click(screen.getByRole("button", { name: "Review" }))
  return user
}

it("sums up the week from its own workouts", async () => {
  await open()
  const week = screen.getByRole("region", { name: "This week" }).textContent
  expect(week).toContain("Sessions3")
  expect(week).toContain("Workout time1h 40m")
  expect(week).toContain("Active days2")
  expect(week).toContain("Average session33m")
  expect(week).toContain("Latest workoutOtherWed, Dec 23 · 20m")
})

it("shows each weekday's state, with two workouts on one day", async () => {
  await open()
  const days = within(screen.getByRole("region", { name: "This week" }))
    .getAllByRole("listitem")
    .filter((item) => item.querySelector(".sr-only"))
  expect(days).toHaveLength(7)
  expect(days[2].textContent).toMatch(/Cardio 30m.*Other 20m/)
  expect(days[3].textContent).toContain("None recorded")
  expect(days[5].getAttribute("aria-current")).toBe("date")
  expect(days[6].textContent).toContain("Upcoming")
})

it("breaks the week down by type and never claims all-time history", async () => {
  await open()
  const types = within(
    screen.getByRole("region", { name: "By type" })
  ).getAllByRole("listitem")
  expect(types.map((row) => row.textContent)).toEqual([
    "Strength · 1 session50m",
    "Cardio · 1 session30m",
    "Other · 1 session20m",
  ])
  expect(screen.getByText(/Earlier workouts are in Sentry Health/)).toBeTruthy()
  expect(
    screen.getByText(/Latest recorded sleep: 6h 55m, Fri, Dec 25/)
  ).toBeTruthy()
})

it("tells an empty week from an unavailable one", async () => {
  await open({ gym: [], sessions: 0, minutes: null })
  expect(screen.getByText("No workouts logged this week.")).toBeTruthy()
  cleanup()
  await open({ gym: undefined })
  expect(screen.getAllByText("Not available")).toHaveLength(6)
  expect(screen.queryByText("No workouts logged this week.")).toBeNull()
})

it("submits a workout only after review and confirmation, then reads again", async () => {
  // A message that cannot be formatted is reported here and shown untranslated.
  const reported = vi.spyOn(console, "error")
  const { bodies, reads } = serveSaves(() => Response.json({ status: "saved" }))
  render(page("gym"))
  const user = await review("34")
  expect(bodies).toHaveLength(0)
  await user.click(screen.getByRole("button", { name: "Confirm and save" }))
  expect(await screen.findByText("Session saved")).toBeTruthy()
  expect(bodies).toEqual([
    expect.objectContaining({ confirmed: true, minutes: 34, type: "Cardio" }),
  ])
  await waitFor(() => expect(reads()).toBe(2))
  expect(reported).not.toHaveBeenCalled()
})

it.each(["", "0", "1441", "12.5"])(
  "explains %j minutes beside the field and sends nothing",
  async (minutes) => {
    const { bodies } = serveSaves(() => Response.json({ status: "saved" }))
    render(page("gym"))
    const user = await review(minutes)
    const field = screen.getByLabelText<HTMLInputElement>("Minutes")
    expect(field.getAttribute("aria-invalid")).toBe("true")
    expect(document.activeElement).toBe(field)
    const error = document.getElementById(
      field.getAttribute("aria-describedby")!
    )
    expect(error?.textContent).toBe("Enter whole minutes from 1 to 1,440.")
    await user.clear(field)
    await user.type(field, "45")
    expect(field.getAttribute("aria-invalid")).toBeNull()
    expect(bodies).toHaveLength(0)
  }
)

it("sends one request however often save is pressed", async () => {
  const write = deferred()
  const { bodies } = serveSaves(() => write.promise)
  render(page("gym"))
  await review("34")
  const save = screen.getByRole<HTMLButtonElement>("button", {
    name: "Confirm and save",
  })
  save.click()
  save.click()
  expect(await screen.findByRole("button", { name: "Saving…" })).toBeTruthy()
  expect(save.disabled).toBe(true)
  write.settle(Response.json({ status: "saved" }))
  await screen.findByText("Session saved")
  expect(bodies).toHaveLength(1)
})

it("keeps the entry and its id through a failed save", async () => {
  let fail = true
  const { bodies } = serveSaves(() => {
    if (fail) throw new Error("private diagnostic")
    return Response.json({ status: "saved" })
  })
  render(page("gym"))
  const user = await review("34")
  const save = () => screen.getByRole("button", { name: "Confirm and save" })
  await user.click(save())
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Save not confirmed"
  )
  expect(document.body.textContent).not.toContain("private diagnostic")
  fail = false
  await user.click(save())
  await screen.findByText("Session saved")
  expect(bodies).toHaveLength(2)
  expect(bodies[1].id).toBe(bodies[0].id)
})

it("goes back to the filled form when the day turned over", async () => {
  serveSaves(() => Response.json({ status: "invalid" }))
  render(page("gym"))
  const user = await review("34")
  await user.click(screen.getByRole("button", { name: "Confirm and save" }))
  expect((await screen.findByRole("alert")).textContent).toContain(
    "the day changed"
  )
  expect(screen.getByLabelText<HTMLInputElement>("Minutes").value).toBe("34")
})

it("keeps a draft across pages", async () => {
  serve({ health: reply("health") })
  const view = render(page("gym"))
  const user = userEvent.setup()
  await user.click(
    await screen.findByRole("button", { name: "Log gym session" })
  )
  await user.type(screen.getByLabelText("Minutes"), "34")
  view.rerender(page("health"))
  view.rerender(page("gym", false))
  view.rerender(page("gym"))
  const minutes = await screen.findByLabelText<HTMLInputElement>("Minutes")
  expect(minutes.value).toBe("34")
})
