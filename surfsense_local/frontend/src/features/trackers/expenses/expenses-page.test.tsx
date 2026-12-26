import { cleanup, screen, waitFor, within } from "@testing-library/react"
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
  serve({ expenses: reply("expenses", values) })
  render(page("expenses"))
  await screen.findByRole("region", { name: "This month" })
  return userEvent.setup()
}
const text = (name: string) => screen.getByRole("region", { name }).textContent
const rows = (name: string) =>
  within(screen.getByRole("region", { name }))
    .getAllByRole("listitem")
    .map((row) => row.textContent)

it("sums up the month in rupees with stated denominators", async () => {
  await open()
  const month = text("This month")
  expect(month).toContain("Spent in December 2026 so far₹10,544.50")
  expect(month).toContain("Purchases10")
  expect(month).toContain("Average purchase₹1,054.45")
  expect(month).toContain(
    "Average per day₹405.56over all 26 calendar days so far"
  )
  expect(month).toContain("Largest categoryShopping31%")
})

it("uses Indian grouping and converts paise once", async () => {
  await open({ spent: 125000000 })
  expect(text("This month")).toContain("₹12,50,000")
})

it("lists categories largest first with their share", async () => {
  await open()
  expect(rows("By category").slice(0, 2)).toEqual([
    "Shopping₹3,299 31%",
    "Groceries₹1,962.50 19%",
  ])
  cleanup()
  await open({ categories: { Rent: 1000000, Tea: 100 } })
  expect(rows("By category")[1]).toBe("Tea₹1 <1%")
})

it("walks the days by keyboard and says which day was highest", async () => {
  const user = await open()
  const slider = screen.getByRole("slider", { name: "Spending by day" })
  expect(slider.getAttribute("aria-valuetext")).toBe("Sat, Dec 12 · ₹3,299")
  slider.focus()
  await user.keyboard("{ArrowRight}")
  expect(slider.getAttribute("aria-valuetext")).toBe(
    "Sun, Dec 13 · No purchases recorded"
  )
  await user.keyboard("{End}")
  expect(slider.getAttribute("aria-valuetext")).toBe("Sat, Dec 26 · ₹350")
  await user.click(screen.getByRole("button", { name: "Show as table" }))
  expect(screen.getAllByRole("rowheader")).toHaveLength(10)
})

it("marks partial weeks and the running month, and leaves a missing month empty", async () => {
  await open()
  expect(rows("Weeks of this month")[0]).toBe(
    "Dec 1 – Dec 6 · 6 days only₹2,801.50"
  )
  expect(rows("Weeks of this month")[1]).toBe("Dec 7 – Dec 13₹4,549")
  const months = rows("Six months")
  expect(months[2]).toBe("September 2026No purchases recorded")
  expect(months[5]).toBe("December 2026 · month to date₹10,544.50")
  expect(text("Six months")).toContain(
    "November 2026 was +17% against October 2026"
  )
})

it("tells a month without purchases from a month of zero", async () => {
  await open({
    spent: null,
    purchases: 0,
    categories: {},
    daily: {},
    weekly: {},
    monthly: {},
  })
  expect(text("This month")).toContain("—No purchases recorded")
  expect(text("This month")).not.toContain("₹")
  expect(
    screen.getAllByText("No spending recorded this month yet.")
  ).toHaveLength(2)
  cleanup()
  await open({ spent: 0, purchases: 1 })
  expect(text("This month")).toContain("so far₹0")
  expect(document.body.textContent).not.toMatch(/NaN|Infinity/)
})

it.each(["expenses", "overview"] as const)(
  "leaves no amount anywhere on %s once hidden, and remembers only the choice",
  async (view) => {
    serve()
    render(page(view))
    const user = userEvent.setup()
    await screen.findAllByText(/₹\d/)
    if (view === "expenses")
      await user.click(screen.getByRole("button", { name: "Show as table" }))
    await user.click(screen.getByRole("button", { name: "Hide amounts" }))
    // Text, accessible names, value texts and titles alike.
    expect(document.body.innerHTML).not.toMatch(/₹\s?\d/)
    for (const figure of ["10,544", "1054450", "3,299", "18,250"]) {
      expect(document.body.innerHTML).not.toContain(figure)
    }
    expect(screen.getAllByText("Amount hidden").length).toBeGreaterThan(0)
    expect({ ...localStorage }).toEqual({
      "surfsense:tracker-amounts:v1": "hidden",
    })
    cleanup()
    render(page(view))
    expect(
      await screen.findByRole("button", { name: "Show amounts" })
    ).toBeTruthy()
    await waitFor(() =>
      expect(screen.getAllByText("Amount hidden").length).toBeGreaterThan(0)
    )
    expect(document.body.innerHTML).not.toMatch(/₹\s?\d/)
  }
)
