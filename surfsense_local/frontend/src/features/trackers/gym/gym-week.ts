import { mondayOf, weekOf } from "../india-time"
import type { Workout } from "../tracker-readings"

export type GymDay = {
  day: string
  today: boolean
  /** "none" is a day the source answered for with no workout, not a rest day. */
  state: "workout" | "none" | "upcoming" | "unavailable"
  workouts: Workout[]
}

/** Monday to Sunday of the week `today` is in. */
export function weekDays(gym: Workout[] | null, today: string): GymDay[] {
  return weekOf(mondayOf(today)).map((day) => {
    const workouts = gym?.filter((workout) => workout.day === day) ?? []
    const state =
      workouts.length > 0
        ? "workout"
        : day > today
          ? "upcoming"
          : gym
            ? "none"
            : "unavailable"
    return { day, today: day === today, state, workouts }
  })
}

export type TypeTotal = { type: string; sessions: number; minutes: number }

export function byType(gym: Workout[]): TypeTotal[] {
  const totals = new Map<string, TypeTotal>()
  for (const { type, minutes } of gym) {
    const total = totals.get(type) ?? { type, sessions: 0, minutes: 0 }
    total.sessions += 1
    total.minutes += minutes
    totals.set(type, total)
  }
  return [...totals.values()].sort((a, b) => b.minutes - a.minutes)
}
