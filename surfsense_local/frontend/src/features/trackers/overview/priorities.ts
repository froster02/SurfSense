import { latestNight } from "../health/health-week"
import { overdueDays } from "../leetcode/review-queue"
import { nextUp } from "../study/study-plan"
import type { ValuesOf } from "../tracker-readings"
import type { TrackerSource } from "../tracker-sources"

export type Priority =
  | { kind: "reconnect"; source: TrackerSource["id"] }
  | {
      kind: "reviews"
      due: number
      /** Null when the reply had the count without the queue. */
      overdue: number | null
      next: string | null
    }
  | { kind: "study"; topic: string; title: string; mustDo: boolean }
  | { kind: "gym"; sessions: number }
  | { kind: "sleep"; day: string; minutes: number }
  | { kind: "spending"; purchases: number }

/** Fixed rules over what the sources reported. Unknown values make no entry. */
export function priorities(
  values: { [Id in keyof ValuesOf]: ValuesOf[Id] | null },
  expired: TrackerSource["id"][],
  today: string
): Priority[] {
  const { study, leetcode, health, expenses } = values
  const list: Priority[] = expired.map((source) => ({
    kind: "reconnect",
    source,
  }))
  if (leetcode?.due) {
    const { due, queue } = leetcode
    list.push({
      kind: "reviews",
      due,
      overdue:
        queue?.filter((problem) => overdueDays(problem, today) > 0).length ??
        null,
      next: queue?.at(0)?.title ?? null,
    })
  }
  const question = nextUp(study?.topics ?? []).at(0)
  if (question) {
    const { title, mustDo } = question.item
    list.push({ kind: "study", topic: question.topic, title, mustDo })
  }
  if (health?.gym && !health.gym.some((workout) => workout.day === today)) {
    list.push({ kind: "gym", sessions: health.gym.length })
  }
  const night = latestNight(health?.days ?? [])
  if (night) {
    list.push({ kind: "sleep", day: night.day, minutes: night.asleepMinutes })
  }
  if (expenses?.purchases) {
    list.push({ kind: "spending", purchases: expenses.purchases })
  }
  return list
}
