import { QueryClientProvider } from "@tanstack/react-query"
import {
  cleanup,
  screen,
  waitFor,
  fireEvent,
  act,
} from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "@/test-utils"
import { createQueryClient } from "@/lib/query-client"
import { page, setTabHidden } from "@/features/trackers/tracker-page-harness"
import { serve, contract } from "../stand-in"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

function show(enabled = true) {
  vi.setSystemTime(new Date(contract.study.provenance.fetched_at))
  const grant = { allowed: true, connection: "synthetic" }
  const server = serve({
    study: grant,
    leetcode: grant,
    health: grant,
    expenses: grant,
  })
  server.now.enabled = enabled
  const client = createQueryClient()
  render(
    <QueryClientProvider client={client}>{page("today")}</QueryClientProvider>
  )
  return { ...server, client }
}

it("keeps Today off until enabled", async () => {
  const server = show(false)
  await screen.findByText(/enable Today/)
  expect(server.calls("facts")).toHaveLength(0)
})
it("combines one Health read with study and reviews without inferring last night's sleep", async () => {
  const server = show()
  await screen.findByText("Start with due reviews")
  await screen.findByText("Continue your next question")
  await screen.findByText(/No confirmed sleep/)
  expect(server.calls("facts/health")).toHaveLength(1)
  expect(server.calls("facts/expenses")).toHaveLength(0)
  fireEvent.click(screen.getByRole("checkbox", { name: "Expense Filer" }))
  await screen.findByText("Review this month’s spending")
  expect(server.calls("facts/expenses")).toHaveLength(1)
  fireEvent.click(screen.getByRole("button", { name: /Hide amounts/ }))
  expect(screen.queryByText("Review this month’s spending")).toBeNull()
  expect(document.body.textContent).not.toMatch(/10,544/)
  setTabHidden(true)
  expect(screen.queryByText("Start with due reviews")).toBeNull()
})
it("removes a source on permission change without rereading the others", async () => {
  const server = show()
  await screen.findByText("Continue your next question")
  server.now.sources.study.allowed = false
  await act(async () => {
    await server.client.invalidateQueries({
      queryKey: ["personal-intelligence", "settings"],
    })
  })
  await waitFor(() =>
    expect(screen.queryByText("Continue your next question")).toBeNull()
  )
  expect(server.calls("facts/health")).toHaveLength(1)
})
