import { cleanup, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "@/test-utils"
import { page, reply, serve } from "../tracker-page-harness"

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

const open = async (values?: Record<string, unknown>) => {
  serve({ leetcode: reply("leetcode", values) })
  render(page("leetcode"))
  await screen.findByRole("region", { name: "Review next" })
  return userEvent.setup()
}
const titles = (name: string) =>
  within(screen.getByRole("region", { name }))
    .queryAllByRole("listitem")
    .map((row) => row.querySelector("p")?.textContent)

it("starts with the server's first three, each dated and marked", async () => {
  await open()
  expect(titles("Review next")).toEqual([
    "Two Sum",
    "Merge Intervals",
    "Course Schedule",
  ])
  const [first, second, third] = within(
    screen.getByRole("region", { name: "Review next" })
  ).getAllByRole("listitem")
  expect(first.textContent).toContain("Due Wed, Dec 23")
  expect(first.textContent).toContain("3 days overdue")
  expect(second.textContent).toContain("1 day overdue")
  expect(third.textContent).toContain("Due today")
})

it("opens a problem on leetcode.com only", async () => {
  const opener = vi.fn()
  vi.stubGlobal("open", opener)
  const user = await open()
  await user.click(
    screen.getAllByRole("button", { name: "Open Two Sum on LeetCode" })[0]
  )
  expect(opener).toHaveBeenCalledWith(
    "https://leetcode.com/problems/two-sum/",
    "_blank",
    "noopener,noreferrer"
  )
})

it("shows, filters, sorts and clears the whole queue", async () => {
  const user = await open()
  const show = screen.getByRole("button", { name: "Show all 5 problems" })
  expect(show.getAttribute("aria-expanded")).toBe("false")
  await user.click(show)
  expect(titles("Revision queue")).toHaveLength(5)
  await user.selectOptions(screen.getByLabelText("Due"), "overdue")
  expect(titles("Revision queue")).toEqual(["Two Sum", "Merge Intervals"])
  await user.selectOptions(screen.getByLabelText("Sort"), "title")
  expect(titles("Revision queue")).toEqual(["Merge Intervals", "Two Sum"])
  await user.type(screen.getByLabelText("Search problems"), "none like this")
  expect(screen.getByText("0 problems").getAttribute("role")).toBe("status")
  expect(screen.getByText("No problem matches these filters.")).toBeTruthy()
  await user.click(screen.getByRole("button", { name: "Clear filters" }))
  expect(document.activeElement).toBe(screen.getByLabelText("Search problems"))
  expect(titles("Revision queue")[0]).toBe("Two Sum")
  await user.click(screen.getByRole("button", { name: "Hide queue" }))
  expect(titles("Revision queue")).toHaveLength(0)
})

it("needs no second list for a short queue", async () => {
  await open({
    due: 1,
    queue: [{ slug: "two-sum", title: "Two Sum", dueDate: "2026-12-26" }],
  })
  expect(titles("Review next")).toHaveLength(1)
  expect(screen.queryByRole("region", { name: "Revision queue" })).toBeNull()
})

it("tells an empty queue from one that did not arrive", async () => {
  await open({ due: 0, queue: [] })
  expect(screen.getByText("Nothing is due. You are caught up.")).toBeTruthy()
  cleanup()
  await open({ queue: undefined })
  expect(screen.getByText(/list of due problems is not available/)).toBeTruthy()
})

it("shows mastery only over a known total", async () => {
  await open()
  expect(screen.getByText("30% of tracked problems mastered")).toBeTruthy()
  cleanup()
  await open({ reviews: 0, due: 0, mastered: 0, queue: [] })
  expect(screen.queryByRole("progressbar")).toBeNull()
  expect(document.body.textContent).not.toMatch(/NaN|Infinity/)
})
