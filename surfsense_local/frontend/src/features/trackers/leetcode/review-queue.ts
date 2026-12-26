import { daysBetween } from "../india-time"
import type { QueuedProblem } from "../tracker-readings"

export type QueueView = {
  query: string
  due: "all" | "overdue" | "today"
  /** "due" is the server's own order, which decides what to review first. */
  sort: "due" | "title"
}
export type QueuePanel = QueueView & { open: boolean }
export const FOLDED_QUEUE: QueuePanel = {
  open: false,
  query: "",
  due: "all",
  sort: "due",
}

/** Whole India days past the stored due date; 0 when due today. */
export function overdueDays(problem: QueuedProblem, today: string): number {
  return Math.max(0, daysBetween(problem.dueDate, today))
}

export function arrangeQueue(
  queue: QueuedProblem[],
  { query, due, sort }: QueueView,
  today: string
): QueuedProblem[] {
  const wanted = query.trim().toLowerCase()
  const rows = queue.filter(
    (problem) =>
      problem.title.toLowerCase().includes(wanted) &&
      (due === "all" || overdueDays(problem, today) > 0 === (due === "overdue"))
  )
  return sort === "title"
    ? rows.sort((a, b) => a.title.localeCompare(b.title))
    : rows
}

/** The slug was checked against the slug form when the reply was read. */
export function problemUrl(slug: string): string {
  return `https://leetcode.com/problems/${slug}/`
}
