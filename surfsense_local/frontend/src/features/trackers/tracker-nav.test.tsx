import { cleanup, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "@/test-utils"
import { TrackerNav } from "./tracker-nav"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it("starts collapsed, then lists every page and marks the open one", async () => {
  const user = userEvent.setup()
  const onSelect = vi.fn()
  const view = render(<TrackerNav view={null} onSelect={onSelect} />)
  const group = screen.getByRole("button", { name: "Trackers" })
  expect(group.getAttribute("aria-expanded")).toBe("false")
  expect(screen.queryByRole("button", { name: "Health" })).toBeNull()

  await user.click(group)
  expect(group.getAttribute("aria-expanded")).toBe("true")
  const pages = [
    "Overview",
    "Study Sprint",
    "LeetcodeAgain",
    "Sentry Health",
    "Gym",
    "Expense Filer",
  ]
  for (const name of pages) {
    expect(screen.getByRole("button", { name })).toBeTruthy()
  }

  await user.click(screen.getByRole("button", { name: "Sentry Health" }))
  expect(onSelect).toHaveBeenCalledWith("health")

  view.rerender(<TrackerNav view="health" onSelect={onSelect} />)
  expect(
    screen
      .getByRole("button", { name: "Sentry Health" })
      .getAttribute("aria-current")
  ).toBe("page")
  expect(
    screen
      .getByRole("button", { name: "Overview" })
      .getAttribute("aria-current")
  ).toBeNull()
})
