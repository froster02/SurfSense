import { expect, it } from "vitest"
import contract from "../../../../../backend/tests/unit/trackers/detail_contract.json"
import { readValues } from "../tracker-readings"
import {
  categoryShares,
  daysOfMonth,
  fullMonthChange,
  highestDay,
  monthsBack,
  weeksOfMonth,
} from "./spending"

const values = readValues("expenses", contract.expenses.values)
const today = "2026-12-26"

it("ranks categories and shares out the backend's own total", () => {
  const shares = categoryShares(values.categories!)
  expect(shares[0]).toEqual({
    label: "Shopping",
    paise: 329900,
    share: 329900 / 1054450,
  })
  expect(shares.reduce((sum, row) => sum + row.paise, 0)).toBe(values.spent)
  expect(categoryShares({ Other: 0 })[0].share).toBe(0)
})

it("lists the month's days through today and leaves unspent days unknown", () => {
  const days = daysOfMonth(values.daily!, today)
  expect(days).toHaveLength(26)
  expect(days[0]).toEqual({ day: "2026-12-01", paise: 149900 })
  expect(days[2].paise).toBeNull()
  expect(highestDay(days)?.day).toBe("2026-12-12")
  expect(highestDay(daysOfMonth({}, today))).toBeNull()
})

it("cuts weeks to the month and to today, and marks them partial", () => {
  const weeks = weeksOfMonth(values.weekly!, today)
  expect(weeks.map((w) => [w.from.slice(5), w.to.slice(5), w.days])).toEqual([
    ["12-01", "12-06", 6],
    ["12-07", "12-13", 7],
    ["12-14", "12-20", 7],
    ["12-21", "12-26", 6],
  ])
  expect(weeks[0].paise).toBe(280150)
  expect(weeksOfMonth({}, "2026-06-01")).toEqual([
    { from: "2026-06-01", to: "2026-06-01", days: 1, paise: null },
  ])
})

it("shows six months and keeps a missing one apart from zero", () => {
  const months = monthsBack({ ...values.monthly!, "2026-10": 0 }, today)
  expect(months.map((m) => [m.month, m.paise, m.current])).toEqual([
    ["2026-07", 1248000, false],
    ["2026-08", 2190000, false],
    ["2026-09", null, false],
    ["2026-10", 0, false],
    ["2026-11", 1825000, false],
    ["2026-12", 1054450, true],
  ])
  expect(monthsBack({}, "2027-01-02")[0].month).toBe("2026-08")
})

it("compares only two finished months, never the running one", () => {
  const change = fullMonthChange(monthsBack(values.monthly!, today))
  expect(change).toEqual({
    month: "2026-11",
    before: "2026-10",
    ratio: 1825000 / 1560000 - 1,
  })
  const gap = { "2026-11": 5, "2026-12": 5 }
  expect(fullMonthChange(monthsBack(gap, today))).toBeNull()
  const fromZero = { "2026-10": 0, "2026-11": 5 }
  expect(fullMonthChange(monthsBack(fromZero, today))).toBeNull()
})
