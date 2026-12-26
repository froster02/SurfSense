import { expect, it } from "vitest"
import { byType, weekDays } from "./gym-week"

const gym = [
  { day: "2026-12-21", type: "Strength", minutes: 50 },
  { day: "2026-12-23", type: "Cardio", minutes: 30 },
  { day: "2026-12-23", type: "Other", minutes: 20 },
]

it("lays out Monday to Sunday and tells rest, today and upcoming apart", () => {
  const week = weekDays(gym, "2026-12-23")
  expect(week.map((d) => [d.day.slice(8), d.state])).toEqual([
    ["21", "workout"],
    ["22", "none"],
    ["23", "workout"],
    ["24", "upcoming"],
    ["25", "upcoming"],
    ["26", "upcoming"],
    ["27", "upcoming"],
  ])
  expect(week[2].workouts).toHaveLength(2)
  expect(week.map((d) => d.today).indexOf(true)).toBe(2)
})

it("says unavailable, not rest, when the source gave no list", () => {
  const week = weekDays(null, "2026-12-22")
  expect(week.map((d) => d.state).slice(0, 3)).toEqual([
    "unavailable",
    "unavailable",
    "upcoming",
  ])
})

it("covers a week that crosses the new year", () => {
  expect(weekDays([], "2027-01-01")[0].day).toBe("2026-12-28")
})

it("totals sessions and minutes per type, longest first", () => {
  expect(byType([...gym, gym[0]])).toEqual([
    { type: "Strength", sessions: 2, minutes: 100 },
    { type: "Cardio", sessions: 1, minutes: 30 },
    { type: "Other", sessions: 1, minutes: 20 },
  ])
})
