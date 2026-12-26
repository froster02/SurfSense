import { expect, it } from "vitest"
import contract from "../../../../../backend/tests/unit/trackers/detail_contract.json"
import { readValues, type HealthDay } from "../tracker-readings"
import { latestNight, sleepStats, stepStats } from "./health-week"

const days = readValues("health", contract.health.values).days!
const day = (date: string, extra: Partial<HealthDay>): HealthDay => ({
  day: date,
  steps: null,
  asleepMinutes: null,
  sleepStatus: "missing",
  ...extra,
})

it("takes the newest night that has a duration, with its own date", () => {
  expect(latestNight(days)?.day).toBe("2026-12-25")
  expect(
    latestNight([day("2026-12-26", { sleepStatus: "pending" })])
  ).toBeNull()
})

it("averages only the nights that were measured", () => {
  // (402 + 431.5 + 388 + 440 + 415) / 5; the missing and pending nights stay out.
  expect(sleepStats(days)).toMatchObject({ average: 415.3, count: 5 })
  expect(sleepStats(days)?.longest.day).toBe("2026-12-24")
  expect(sleepStats(days)?.shortest.day).toBe("2026-12-22")
  expect(sleepStats([day("2026-12-26", {})])).toBeNull()
})

it("counts zero steps as a day and leaves today's unfinished count out of the average", () => {
  // (8120 + 10432 + 0 + 6904 + 9250) / 5
  const stats = stepStats(days, "2026-12-26")
  expect(stats.average).toEqual({ steps: 6941.2, count: 5 })
  expect(stats.best?.day).toBe("2026-12-21")
  // Yesterday against (8120 + 10432 + 0 + 6904) / 4
  expect(stats.yesterday).toEqual({ difference: 2886, count: 4 })
})

it("makes no comparison from too few days", () => {
  const few = [
    day("2026-12-24", { steps: 5000 }),
    day("2026-12-25", { steps: 9000 }),
  ]
  expect(stepStats(few, "2026-12-26").yesterday).toBeNull()
  expect(stepStats([], "2026-12-26")).toEqual({
    average: null,
    best: null,
    yesterday: null,
  })
})
