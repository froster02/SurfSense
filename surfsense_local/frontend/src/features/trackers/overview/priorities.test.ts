import { expect, it } from "vitest"
import contract from "../../../../../backend/tests/unit/trackers/detail_contract.json"
import { readValues } from "../tracker-readings"
import { priorities } from "./priorities"

const study = readValues("study", contract.study.values)
const leetcode = readValues("leetcode", contract.leetcode.values)
const health = readValues("health", contract.health.values)
const expenses = readValues("expenses", contract.expenses.values)
const today = "2026-12-26"
const none = { study: null, leetcode: null, health: null, expenses: null }

it("ranks what the four sources report", () => {
  expect(priorities({ study, leetcode, health, expenses }, [], today)).toEqual([
    { kind: "reviews", due: 5, overdue: 2, next: "Two Sum" },
    {
      kind: "study",
      topic: "Graphs — BFS / DFS / Topological Sort",
      title: "Number of Islands",
      mustDo: true,
    },
    { kind: "gym", sessions: 3 },
    { kind: "sleep", day: "2026-12-25", minutes: 415 },
    { kind: "spending", purchases: 10 },
  ])
})

it("puts an expired sign-in first and invents nothing without data", () => {
  expect(priorities(none, ["health"], today)).toEqual([
    { kind: "reconnect", source: "health" },
  ])
  expect(priorities(none, [], today)).toEqual([])
})

it("drops a priority once its source says it is done or unknown", () => {
  const list = priorities(
    {
      study: { completed: null, total: null, topics: null },
      leetcode: { reviews: 9, due: 0, mastered: 1, queue: [] },
      health: {
        ...health,
        days: null,
        gym: [{ day: today, type: "Mixed", minutes: 5 }],
      },
      expenses: { ...expenses, spent: null, purchases: 0 },
    },
    [],
    today
  )
  expect(list).toEqual([])
})

it("does not call reviews overdue when only the count is known", () => {
  const counts = { ...leetcode, queue: null }
  expect(priorities({ ...none, leetcode: counts }, [], today)).toEqual([
    { kind: "reviews", due: 5, overdue: null, next: null },
  ])
})
