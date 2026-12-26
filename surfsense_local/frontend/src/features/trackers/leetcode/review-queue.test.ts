import { expect, it } from "vitest"
import { arrangeQueue, overdueDays, problemUrl } from "./review-queue"

const queue = [
  { slug: "two-sum", title: "Two Sum", dueDate: "2026-12-23" },
  { slug: "merge-intervals", title: "Merge Intervals", dueDate: "2026-12-25" },
  { slug: "course-schedule", title: "Course Schedule", dueDate: "2026-12-26" },
]
const today = "2026-12-26"
const all = { query: "", due: "all", sort: "due" } as const
const slugs = (rows: { slug: string }[]) => rows.map((row) => row.slug)

it("counts whole India days overdue, and none for a problem due today", () => {
  expect(queue.map((row) => overdueDays(row, today))).toEqual([3, 1, 0])
})

it("keeps the server's order unless another sort is chosen", () => {
  expect(slugs(arrangeQueue(queue, all, today))).toEqual(slugs(queue))
  expect(slugs(arrangeQueue(queue, { ...all, sort: "title" }, today))).toEqual([
    "course-schedule",
    "merge-intervals",
    "two-sum",
  ])
})

it("filters by due state and title together", () => {
  expect(slugs(arrangeQueue(queue, { ...all, due: "overdue" }, today))).toEqual(
    ["two-sum", "merge-intervals"]
  )
  expect(slugs(arrangeQueue(queue, { ...all, due: "today" }, today))).toEqual([
    "course-schedule",
  ])
  expect(
    arrangeQueue(queue, { ...all, due: "today", query: "SUM" }, today)
  ).toEqual([])
})

it("links only to a problem page on leetcode.com", () => {
  expect(problemUrl("two-sum")).toBe("https://leetcode.com/problems/two-sum/")
})
