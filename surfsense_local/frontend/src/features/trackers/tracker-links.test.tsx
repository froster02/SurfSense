import { cleanup, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "@/test-utils"
import { TrackersDialog } from "./trackers-dialog"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function serve(links: unknown) {
  const fetch = vi.fn(async (input: string) =>
    Response.json(
      input.endsWith("/links") ? { links } : { status: "disconnected" }
    )
  )
  vi.stubGlobal("fetch", fetch)
  render(<TrackersDialog open onOpenChange={() => {}} />)
  return fetch
}

it("opens a live tracker's own app from its card", async () => {
  const opener = vi.fn()
  vi.stubGlobal("open", opener)
  serve([{ title: "Study", url: "https://example.com/study", source: "study" }])
  await userEvent
    .setup()
    .click(await screen.findByRole("button", { name: "Open Study Sprint" }))
  expect(opener).toHaveBeenCalledWith(
    "https://example.com/study",
    "_blank",
    "noopener,noreferrer"
  )
  expect(screen.queryByText("Opens in its own app")).toBeNull()
  expect(screen.queryByRole("tab", { name: "Study" })).toBeNull()
})

it("opens a tracker that has no data to read in its own app", async () => {
  const opener = vi.fn()
  vi.stubGlobal("open", opener)
  serve([{ title: "Synthetic plan", url: "https://example.com/plan" }])
  await userEvent
    .setup()
    .click(await screen.findByRole("button", { name: "Open Synthetic plan" }))
  expect(opener).toHaveBeenCalledWith(
    "https://example.com/plan",
    "_blank",
    "noopener,noreferrer"
  )
})

it("shows no link section when the owner has none", async () => {
  const fetch = serve([])
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(5))
  expect(screen.queryByText("Opens in its own app")).toBeNull()
})
