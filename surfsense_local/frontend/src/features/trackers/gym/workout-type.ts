import { intl } from "@/i18n/intl"

/** What a new session may be logged as; older ones can carry other words. */
export const WORKOUT_TYPES = [
  "Strength",
  "Cardio",
  "Mobility",
  "Mixed",
] as const
export type WorkoutType = (typeof WORKOUT_TYPES)[number]

export function workoutLabel(type: string): string {
  switch (type) {
    case "Strength":
      return intl.formatMessage({
        id: "trackers_gym_strength_label",
        defaultMessage: "Strength",
      })
    case "Cardio":
      return intl.formatMessage({
        id: "trackers_gym_cardio_label",
        defaultMessage: "Cardio",
      })
    case "Mobility":
      return intl.formatMessage({
        id: "trackers_gym_mobility_label",
        defaultMessage: "Mobility",
      })
    case "Mixed":
      return intl.formatMessage({
        id: "trackers_gym_mixed_label",
        defaultMessage: "Mixed",
      })
    default:
      return intl.formatMessage({
        id: "trackers_gym_other_label",
        defaultMessage: "Other",
      })
  }
}

export function sessionCount(count: number): string {
  return intl.formatMessage(
    {
      id: "trackers_gym_sessions_label",
      defaultMessage: "{count, plural, one {# session} other {# sessions}}",
    },
    { count }
  )
}
