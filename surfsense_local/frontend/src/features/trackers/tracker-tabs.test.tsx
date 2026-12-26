import { cleanup, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "@/test-utils"
import { TrackersDialog } from "./trackers-dialog"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const live = {
  status: "live",
  updated: "2026-12-26T09:30:00Z",
  values: { steps: 2010, sessions: 0, minutes: null },
}

function serve() {
  const fetch = vi.fn(async (input: string) =>
    Response.json(
      input.endsWith("/links")
        ? {
            links: [
              { title: "Synthetic plan", url: "https://example.com/plan" },
            ],
          }
        : input.endsWith("/health")
          ? live
          : { status: "disconnected" }
    )
  )
  vi.stubGlobal("fetch", fetch)
  render(<TrackersDialog open onOpenChange={() => {}} />)
  return fetch
}
const card = (name: string) => screen.queryByRole("region", { name })

it("gives every tracker a tab and starts with all of them", async () => {
  serve()
  await screen.findByRole("tab", { name: "Synthetic plan" })
  expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
    "All",
    "Study Sprint",
    "LeetcodeAgain",
    "Sentry Health",
    "Expense Filer",
    "Synthetic plan",
  ])
  expect(card("Study Sprint")).toBeTruthy()
  expect(card("Expense Filer")).toBeTruthy()
})

it("shows one tracker at a time without reading it again or losing a draft", async () => {
  const user = userEvent.setup()
  const fetch = serve()
  await user.click(await screen.findByText("Log gym session"))
  await user.type(screen.getByLabelText("Minutes"), "34")
  const calls = fetch.mock.calls.length
  await user.click(screen.getByRole("tab", { name: "Expense Filer" }))
  expect(card("Expense Filer")).toBeTruthy()
  expect(card("Sentry Health")).toBeNull()
  await user.click(screen.getByRole("tab", { name: "Sentry Health" }))
  expect(card("Expense Filer")).toBeNull()
  expect(screen.getByLabelText<HTMLInputElement>("Minutes").value).toBe("34")
  expect(fetch.mock.calls.length).toBe(calls)
})

it("opens a tracker that has no data from its tab", async () => {
  const user = userEvent.setup()
  const opener = vi.fn()
  vi.stubGlobal("open", opener)
  serve()
  await user.click(await screen.findByRole("tab", { name: "Synthetic plan" }))
  expect(card("Study Sprint")).toBeNull()
  await user.click(screen.getByRole("button", { name: "Open Synthetic plan" }))
  expect(opener).toHaveBeenCalledWith(
    "https://example.com/plan",
    "_blank",
    "noopener,noreferrer"
  )
})
