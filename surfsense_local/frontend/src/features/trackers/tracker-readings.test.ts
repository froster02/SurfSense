import { expect, it } from "vitest"
import contract from "../../../../backend/tests/unit/trackers/detail_contract.json"
import { readValues } from "./tracker-readings"

it("reads every detail reply the backend pins", () => {
  const study = readValues("study", contract.study.values)
  expect([study.completed, study.total, study.topics?.length]).toEqual([
    8, 50, 9,
  ])
  const reviews = readValues("leetcode", contract.leetcode.values)
  expect(reviews.queue?.[0]).toEqual({
    slug: "two-sum",
    title: "Two Sum",
    dueDate: "2026-12-23",
  })
  const health = readValues("health", contract.health.values)
  expect(health.days?.map((day) => day.sleepStatus)).toEqual([
    "recorded",
    "recorded",
    "recorded",
    "missing",
    "corrected",
    "recorded",
    "pending",
  ])
  const expenses = readValues("expenses", contract.expenses.values)
  expect(expenses.spent).toBe(1054450)
  expect(expenses.monthly?.["2026-09"]).toBeUndefined()
})

it("reads a summary without inventing the details it lacks", () => {
  expect(readValues("study", { completed: null })).toEqual({
    completed: null,
    total: null,
    topics: null,
  })
  expect(readValues("leetcode", { reviews: 4, due: 0, mastered: 1 })).toEqual({
    reviews: 4,
    due: 0,
    mastered: 1,
    queue: null,
  })
  const health = readValues("health", { steps: 0, sessions: 0, minutes: null })
  expect([health.steps, health.minutes, health.gym, health.days]).toEqual([
    0,
    null,
    null,
    null,
  ])
  expect(readValues("expenses", { spent: null, purchases: 0 }).daily).toBeNull()
})

it.each([
  ["study", { completed: "8" }],
  ["study", { completed: 1, topics: [{ name: "A", completed: 1 }] }],
  ["leetcode", { due: 1, queue: [{ slug: "../x", title: "X", dueDate: "?" }] }],
  ["health", { days: [{ day: "2026-12-26", sleepStatus: "great" }] }],
  ["health", { steps: -1 }],
  ["expenses", { spent: Number.NaN }],
  ["expenses", { spent: 1, daily: { "26/12/2026": 1 } }],
  ["expenses", []],
  ["expenses", null],
] as const)("refuses a malformed %s reply", (id, values) => {
  expect(() => readValues(id, values)).toThrow()
})
