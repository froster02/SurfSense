import { cleanup, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "@/test-utils"
import { TrackersDialog } from "./trackers-dialog"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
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
  render(<TrackersDialog open onOpenChange={() => {}} />)
  expect(await screen.findByText("17")).toBeTruthy()
  expect(await screen.findByText("Sync failed")).toBeTruthy()
  expect(fetch).toHaveBeenCalledTimes(4)
  fail = true
  await user.click(screen.getByRole("button", { name: "Refresh all" }))
  await waitFor(() => expect(screen.queryByText("17")).toBeNull())
  expect(screen.queryByText("private diagnostic")).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(8)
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
  render(<TrackersDialog open onOpenChange={() => {}} />)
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

it("stops refreshing after close and hides missing amounts", async () => {
  const fetch = vi.fn(async () => Response.json({ status: "disconnected" }))
  vi.stubGlobal("fetch", fetch)
  const view = render(<TrackersDialog open onOpenChange={() => {}} />)
  await waitFor(() =>
    expect(screen.getAllByText("Not connected")).toHaveLength(4)
  )
  expect(screen.queryByText("₹0.00")).toBeNull()
  document.dispatchEvent(new Event("visibilitychange"))
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(8))
  view.unmount()
  document.dispatchEvent(new Event("visibilitychange"))
  expect(fetch).toHaveBeenCalledTimes(8)
})
