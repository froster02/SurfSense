import { intl } from "@/i18n/intl"

/** "6h 55m". Rounds once, so 119.6 minutes is 2h, never 1h 60m. */
export function formatDuration(minutes: number): string {
  const whole = Math.round(minutes)
  const hours = Math.floor(whole / 60)
  const rest = whole % 60
  if (hours === 0)
    return intl.formatMessage(
      { id: "trackers_duration_minutes_label", defaultMessage: "{minutes}m" },
      { minutes: rest }
    )
  if (rest === 0)
    return intl.formatMessage(
      { id: "trackers_duration_hours_label", defaultMessage: "{hours}h" },
      { hours }
    )
  return intl.formatMessage(
    {
      id: "trackers_duration_both_label",
      defaultMessage: "{hours}h {minutes}m",
    },
    { hours, minutes: rest }
  )
}
