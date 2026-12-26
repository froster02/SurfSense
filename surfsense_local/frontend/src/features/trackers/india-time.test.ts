import { expect, it } from "vitest"
import {
  addDays,
  daysBetween,
  formatDay,
  indiaDay,
  mondayOf,
  weekOf,
} from "./india-time"

it("takes the calendar day from India, whatever the browser's zone", () => {
  expect(indiaDay("2026-12-25T18:29:59Z")).toBe("2026-12-25")
  expect(indiaDay("2026-12-25T18:30:00Z")).toBe("2026-12-26")
  expect(indiaDay("2026-12-26T00:10:00+05:30")).toBe("2026-12-26")
})

it("never shifts a date-only value into another day", () => {
  expect(formatDay("2026-12-01")).toBe("Tue, Dec 1")
  expect(daysBetween("2026-12-31", "2027-01-02")).toBe(2)
  expect(addDays("2026-03-01", -1)).toBe("2026-02-28")
})

it("starts weeks on Monday across a year boundary", () => {
  expect(mondayOf("2027-01-03")).toBe("2026-12-28")
  expect(weekOf("2026-12-28")[6]).toBe("2027-01-03")
})
