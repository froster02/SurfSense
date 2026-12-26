import { addDays } from "../india-time"
import type { HealthDay } from "../tracker-readings"

export type MeasuredNight = HealthDay & { asleepMinutes: number }
export type MeasuredSteps = HealthDay & { steps: number }

const slept = (day: HealthDay): day is MeasuredNight =>
  day.asleepMinutes !== null
const walked = (day: HealthDay): day is MeasuredSteps => day.steps !== null
const mean = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length

/** The newest night with a duration, which may not be last night. */
export function latestNight(days: HealthDay[]): MeasuredNight | null {
  return days.filter(slept).at(-1) ?? null
}

/** Over the nights that have a duration; null when none has. */
export function sleepStats(days: HealthDay[]) {
  const nights = days.filter(slept)
  if (nights.length === 0) return null
  const byLength = nights.toSorted((a, b) => a.asleepMinutes - b.asleepMinutes)
  return {
    average: mean(nights.map((night) => night.asleepMinutes)),
    count: nights.length,
    longest: byLength[byLength.length - 1],
    shortest: byLength[0],
  }
}

/**
 * Today's count is still growing, so it is left out of the average. Yesterday is
 * compared with the days before it only when at least three of them were counted.
 */
export function stepStats(days: HealthDay[], today: string) {
  const counted = days.filter(walked)
  const full = counted.filter((day) => day.day < today)
  const yesterday = full.find((day) => day.day === addDays(today, -1))
  const earlier = full.filter((day) => day !== yesterday)
  return {
    average:
      full.length > 0
        ? { steps: mean(full.map((day) => day.steps)), count: full.length }
        : null,
    best: counted.toSorted((a, b) => b.steps - a.steps).at(0) ?? null,
    yesterday:
      yesterday && earlier.length >= 3
        ? {
            difference: Math.round(
              yesterday.steps - mean(earlier.map((day) => day.steps))
            ),
            count: earlier.length,
          }
        : null,
  }
}
