import { expect, it } from "vitest"
import contract from "../../../../backend/tests/unit/trackers/detail_contract.json"
import { readReply, readValues } from "./tracker-readings"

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

const read = (id: Parameters<typeof readValues>[0], values: unknown) => () =>
  readValues(id, values)
const queued = (dueDate: string, slug = "two-sum") => ({
  slug,
  title: "Two Sum",
  dueDate,
})
const night = (sleepStatus: string, asleepMinutes: unknown) => ({
  days: [{ day: "2026-12-26", steps: null, sleepStatus, asleepMinutes }],
})

const NOT_WHOLE = [1.5, -1, Number.NaN, Infinity, 2 ** 53, "1", [1], {}, true]
it.each([
  ["expenses", "spent", (n: unknown) => ({ spent: n })],
  ["expenses", "purchases", (n: unknown) => ({ purchases: n })],
  [
    "expenses",
    "categories",
    (n: unknown) => ({ categories: { Groceries: n } }),
  ],
  ["expenses", "daily", (n: unknown) => ({ daily: { "2026-12-26": n } })],
  ["expenses", "weekly", (n: unknown) => ({ weekly: { "2026-12-21": n } })],
  ["expenses", "monthly", (n: unknown) => ({ monthly: { "2026-12": n } })],
  ["study", "completed", (n: unknown) => ({ completed: n })],
  ["study", "total", (n: unknown) => ({ total: n })],
  [
    "study",
    "topic progress",
    (n: unknown) => ({
      topics: [
        {
          name: "Arrays",
          completed: n,
          items: Array.from({ length: 2 }, () => ({
            title: "Two Sum",
            difficulty: "Easy",
            mustDo: true,
            completed: false,
          })),
        },
      ],
    }),
  ],
  ["leetcode", "reviews", (n: unknown) => ({ reviews: n })],
  ["leetcode", "due", (n: unknown) => ({ due: n })],
  ["leetcode", "mastered", (n: unknown) => ({ mastered: n })],
  ["health", "steps", (n: unknown) => ({ steps: n })],
  ["health", "sessions", (n: unknown) => ({ sessions: n })],
  ["health", "minutes", (n: unknown) => ({ minutes: n })],
  [
    "health",
    "workout minutes",
    (n: unknown) => ({
      gym: [{ day: "2026-12-26", type: "Mixed", minutes: n }],
    }),
  ],
  [
    "health",
    "daily steps",
    (n: unknown) => ({
      days: [{ day: "2026-12-26", steps: n, sleepStatus: "missing" }],
    }),
  ],
] as const)("takes only a whole number for %s %s", (id, _, put) => {
  for (const wrong of NOT_WHOLE)
    expect(read(id, put(wrong)), String(wrong)).toThrow()
  for (const right of [0, 1]) expect(read(id, put(right))).not.toThrow()
})

it("keeps the largest exact amount, zero and unknown apart", () => {
  const spent = (value?: number | null) =>
    readValues("expenses", { spent: value }).spent
  expect(spent(Number.MAX_SAFE_INTEGER)).toBe(Number.MAX_SAFE_INTEGER)
  expect([spent(0), spent(null), spent()]).toEqual([0, null, null])
})

const NO_SUCH_DAY = [
  "2026-02-31",
  "2026-02-29",
  "2026-04-31",
  "2026-13-01",
  "2026-00-01",
  "2026-01-00",
  "2026-1-1",
  "2026-12-26T00:00:00Z",
]
it.each([
  [
    "leetcode",
    "due dates",
    (day: string) => ({ due: 1, queue: [queued(day)] }),
  ],
  [
    "health",
    "workouts",
    (day: string) => ({ gym: [{ day, type: "Mixed", minutes: 1 }] }),
  ],
  [
    "health",
    "days",
    (day: string) => ({ days: [{ day, sleepStatus: "missing" }] }),
  ],
  ["expenses", "spending days", (day: string) => ({ daily: { [day]: 1 } })],
] as const)("takes only days that exist for %s %s", (id, _, put) => {
  for (const day of NO_SUCH_DAY) expect(read(id, put(day)), day).toThrow()
  for (const day of ["2028-02-29", "2026-12-31", "2026-01-01"])
    expect(read(id, put(day)), day).not.toThrow()
})

it("takes only Mondays as weeks and only months that exist", () => {
  const week = (day: string) => read("expenses", { weekly: { [day]: 1 } })
  const month = (key: string) => read("expenses", { monthly: { [key]: 1 } })
  for (const day of ["2026-02-31", "2026-12-22", "2026-12-20"])
    expect(week(day), day).toThrow()
  // A month's first week may begin in the month before.
  for (const day of ["2026-12-21", "2026-11-30"])
    expect(week(day), day).not.toThrow()
  for (const key of ["2026-13", "2026-00", "2026-1", "2026-12-01"])
    expect(month(key), key).toThrow()
  for (const key of ["2026-01", "2026-12"])
    expect(month(key), key).not.toThrow()
})

it("ties a sleep duration to its status", () => {
  for (const [status, minutes] of [
    ["recorded", null],
    ["recorded", -1],
    ["recorded", Infinity],
    ["corrected", undefined],
    ["corrected", "400"],
    ["pending", 400],
    ["missing", 400],
    ["missing", 0],
  ] as const)
    expect(
      read("health", night(status, minutes)),
      `${status} ${minutes}`
    ).toThrow()
  for (const [status, minutes] of [
    ["recorded", 431.5],
    ["recorded", 0],
    ["corrected", 0],
    ["pending", null],
    ["missing", undefined],
  ] as const)
    expect(
      read("health", night(status, minutes)),
      `${status} ${minutes}`
    ).not.toThrow()
})

it.each([
  ["study", { completed: 51, total: 50 }],
  ["study", { topics: [{ name: "Arrays", completed: 1, items: [] }] }],
  ["leetcode", { reviews: 3, due: 2, mastered: 2 }],
  ["leetcode", { due: 2, queue: [queued("2026-12-26")] }],
  ["leetcode", { due: 2, queue: [queued("2026-12-26"), queued("2026-12-25")] }],
  [
    "health",
    {
      days: [
        { day: "2026-12-26", sleepStatus: "missing" },
        { day: "2026-12-26", sleepStatus: "missing" },
      ],
    },
  ],
] as const)("refuses %s numbers that contradict each other", (id, values) => {
  expect(read(id, values)).toThrow()
})

it("reads only real instants with an offset", () => {
  const live = (updated: unknown) => () =>
    readReply("study", { status: "live", updated, values: { completed: 1 } })
  const imported = (lastImportAt: unknown) => read("health", { lastImportAt })
  for (const stamp of [
    "2026-12-26",
    "2026-12-26T09:30:00",
    "2026-02-31T09:30:00Z",
    "2026-12-26T25:00:00Z",
    "2026-12-26T09:60:00Z",
    "2026-12-26T09:30:00+25:00",
    "26 December 2026 09:30 GMT",
    "",
    1766741400000,
  ]) {
    expect(live(stamp), String(stamp)).toThrow()
    expect(imported(stamp), String(stamp)).toThrow()
  }
  for (const stamp of [
    "2026-12-26T09:30:00Z",
    "2026-12-26T15:00:00+05:30",
    "2026-12-26T15:00:00.123456+05:30",
    "2026-12-26T01:30:00.5-08:00",
    "2028-02-29T00:00:00+00:00",
  ]) {
    expect(live(stamp), stamp).not.toThrow()
    expect(imported(stamp), stamp).not.toThrow()
  }
  expect(live(null)).toThrow()
  expect(imported(null)).not.toThrow()
})
