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
  serve({ study: reply("study", values) })
  render(page("study"))
  await screen.findByRole("region", { name: "Progress" })
  return userEvent.setup()
}
const questions = () =>
  screen
    .queryAllByText(/^(Completed|Pending)$/, { selector: "span" })
    .map((mark) => mark.parentElement?.textContent ?? "")

it("shows progress, what is left and the next three questions", async () => {
  await open()
  const progress = screen.getByRole("region", { name: "Progress" })
  expect(progress.textContent).toContain("8 of 50 questions")
  expect(progress.textContent).toContain("16%")
  expect(progress.textContent).toContain("Remaining42")
  expect(
    within(progress).getByRole("progressbar").getAttribute("aria-valuetext")
  ).toBe("8 of 50")
  const next = within(
    screen.getByRole("region", { name: "Continue studying" })
  ).getAllByRole("listitem")
  expect(next).toHaveLength(3)
  expect(next[0].textContent).toContain("Number of Islands")
  expect(next[0].textContent).toContain("Must do")
})

it("opens one topic, all of them, and none", async () => {
  const user = await open()
  expect(questions()).toHaveLength(0)
  const topic = screen.getByRole("button", {
    name: /Arrays, Strings & Hashing/,
  })
  await user.click(topic)
  expect(topic.getAttribute("aria-expanded")).toBe("true")
  expect(questions()).toHaveLength(9)
  await user.click(screen.getByRole("button", { name: "Expand all" }))
  expect(questions()).toHaveLength(50)
  await user.click(screen.getByRole("button", { name: "Collapse all" }))
  expect(questions()).toHaveLength(0)
})

it("combines filters, opens the matches and clears them all", async () => {
  const user = await open()
  await user.selectOptions(screen.getByLabelText("Difficulty"), "Hard")
  await user.selectOptions(screen.getByLabelText("Status"), "completed")
  await user.click(screen.getByRole("button", { name: "Must do" }))
  await user.type(screen.getByLabelText("Search questions"), "rain")
  expect(questions()).toEqual([
    expect.stringMatching(/^Completed.*Trapping Rain Water/),
  ])
  expect(screen.getByText("1 question")).toBeTruthy()
  await user.type(screen.getByLabelText("Search questions"), "zzz")
  expect(screen.getByText("No question matches these filters.")).toBeTruthy()
  await user.click(screen.getByRole("button", { name: "Clear filters" }))
  expect(screen.getByText("50 questions")).toBeTruthy()
  expect(questions()).toHaveLength(0)
})

it("offers no way to edit progress here", async () => {
  const user = await open()
  await user.click(screen.getByRole("button", { name: "Expand all" }))
  expect(screen.queryByRole("checkbox")).toBeNull()
  expect(screen.getByText(/Mark questions done there/)).toBeTruthy()
})

it("explains an account with no saved progress instead of showing zero", async () => {
  await open({ completed: null, total: undefined, topics: undefined })
  expect(screen.getByText(/No progress saved yet/)).toBeTruthy()
  expect(screen.queryByRole("progressbar")).toBeNull()
})

it("celebrates nothing it cannot know: a finished list and a bare count", async () => {
  await open({
    completed: 1,
    total: 1,
    topics: [
      {
        name: "Only",
        completed: 1,
        items: [
          {
            id: 0,
            title: "Done",
            difficulty: "Unusual",
            mustDo: true,
            completed: true,
          },
        ],
      },
    ],
  })
  expect(screen.getByText("Every question is done.")).toBeTruthy()
  expect(screen.getByText("100%")).toBeTruthy()
  cleanup()
  await open({ completed: 17, total: undefined, topics: undefined })
  expect(screen.getByText("17")).toBeTruthy()
  expect(screen.queryByText(/%/)).toBeNull()
  expect(screen.getByText(/list of topics is not available/)).toBeTruthy()
})
