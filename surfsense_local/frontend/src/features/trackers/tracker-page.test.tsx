import { cleanup, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "@/test-utils"
import { TrackerPage } from "./tracker-page"
import type { TrackerView } from "./tracker-sources"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
// The links are read once and are no tracker.
const reads = (fetch: ReturnType<typeof vi.fn>) =>
  fetch.mock.calls.filter(([input]) => !String(input).endsWith("/links")).length

const page = (view: TrackerView, active = true) => (
  <TrackerPage view={view} active={active} onBack={() => {}} />
)

it("refreshes independently, clears failures and never shows raw errors", async () => {
  const user = userEvent.setup()
  let fail = false
  const fetch = vi.fn(async (input: string) => {
    if (input.endsWith("/study")) {
      if (fail) throw new Error("private diagnostic")
      return Response.json({
        status: "live",
        updated: "2026-12-26T09:30:00Z",
        values: { completed: 17 },
      })
    }
    if (input.endsWith("/expenses"))
      return Response.json({ status: "unavailable" })
    return Response.json({ status: "disconnected" })
  })
  vi.stubGlobal("fetch", fetch)
  render(page("overview"))
  expect(await screen.findByText("17")).toBeTruthy()
  expect(await screen.findByText("Sync failed")).toBeTruthy()
  expect(reads(fetch)).toBe(4)
  fail = true
  await user.click(screen.getByRole("button", { name: "Refresh all" }))
  await waitFor(() => expect(screen.queryByText("17")).toBeNull())
  expect(screen.queryByText("private diagnostic")).toBeNull()
  expect(reads(fetch)).toBe(8)
})

it("only submits a workout after review and confirmation", async () => {
  const user = userEvent.setup()
  const writes: RequestInit[] = []
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init: RequestInit) => {
      if (input.endsWith("/health/gym")) {
        writes.push(init)
        return Response.json({ status: "saved" })
      }
      if (input.endsWith("/health"))
        return Response.json({
          status: "live",
          updated: "2026-12-26T09:30:00Z",
          values: { steps: 2010, sessions: 0, minutes: null },
        })
      return Response.json({ status: "disconnected" })
    })
  )
  render(page("health"))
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
})

it("pauses reads while its page is not open and hides missing amounts", async () => {
  const fetch = vi.fn(async () => Response.json({ status: "disconnected" }))
  vi.stubGlobal("fetch", fetch)
  const view = render(page("overview"))
  await waitFor(() =>
    expect(screen.getAllByText("Not connected")).toHaveLength(4)
  )
  expect(screen.queryByText("₹0.00")).toBeNull()
  document.dispatchEvent(new Event("visibilitychange"))
  await waitFor(() => expect(reads(fetch)).toBe(8))
  view.rerender(page("overview", false))
  document.dispatchEvent(new Event("visibilitychange"))
  expect(reads(fetch)).toBe(8)
})

it("keeps a draft and reads nothing again when switching between pages", async () => {
  const user = userEvent.setup()
  const fetch = vi.fn(async (input: string) =>
    Response.json(
      input.endsWith("/health")
        ? {
            status: "live",
            updated: "2026-12-26T09:30:00Z",
            values: { steps: 2010, sessions: 0, minutes: null },
          }
        : { status: "disconnected" }
    )
  )
  vi.stubGlobal("fetch", fetch)
  const view = render(page("health"))
  await user.click(await screen.findByText("Log gym session"))
  await user.type(screen.getByLabelText("Minutes"), "34")
  const calls = fetch.mock.calls.length
  view.rerender(page("expenses"))
  expect(screen.queryByRole("region", { name: "Sentry Health" })).toBeNull()
  expect(screen.getByRole("region", { name: "Expense Filer" })).toBeTruthy()
  view.rerender(page("health"))
  expect(screen.getByLabelText<HTMLInputElement>("Minutes").value).toBe("34")
  expect(fetch.mock.calls.length).toBe(calls)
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
