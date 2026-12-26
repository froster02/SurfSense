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
  expect(screen.queryByRole("button", { name: "Health & Sleep" })).toBeNull()

  await user.click(group)
  expect(group.getAttribute("aria-expanded")).toBe("true")
  const pages = [
    "Overview",
    "Study Sprint",
    "LeetCode",
    "Health & Sleep",
    "Gym",
    "Expenses",
  ]
  for (const name of pages) {
    expect(screen.getByRole("button", { name })).toBeTruthy()
  }

  await user.click(screen.getByRole("button", { name: "Health & Sleep" }))
  expect(onSelect).toHaveBeenCalledWith("health")

  view.rerender(<TrackerNav view="health" onSelect={onSelect} />)
  expect(
    screen
      .getByRole("button", { name: "Health & Sleep" })
      .getAttribute("aria-current")
  ).toBe("page")
  expect(
    screen
      .getByRole("button", { name: "Overview" })
      .getAttribute("aria-current")
  ).toBeNull()
})

it("shows the due count it is given, in words too, and nothing for zero or unknown", async () => {
  const nav = (due: number | null) => (
    <TrackerNav view={null} due={due} onSelect={() => {}} />
  )
  const view = render(nav(5))
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: "Trackers" }))
  expect(
    screen.getByRole("button", { name: "LeetCode 5 due at last sync" })
  ).toBeTruthy()
  for (const due of [0, null]) {
    view.rerender(nav(due))
    expect(screen.getByRole("button", { name: "LeetCode" })).toBeTruthy()
  }
})
