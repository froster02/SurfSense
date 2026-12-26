import { intl } from "@/i18n/intl"

export type GymEntry = { day: string; type: string; minutes: number }

function kindLabel(type: string) {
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

/** Workouts logged this week, newest first. Days are India dates. */
export function GymWeek({ entries }: { entries: GymEntry[] }) {
  if (entries.length === 0)
    return (
      <p className="text-xs text-muted-foreground">
        {intl.formatMessage({
          id: "trackers_gym_week_empty",
          defaultMessage: "No workouts logged this week.",
        })}
      </p>
    )
  return (
    <ol className="grid gap-1 text-sm">
      {[...entries]
        .sort((a, b) => b.day.localeCompare(a.day))
        .map((entry, index) => (
          <li
            key={`${entry.day}-${index}`}
            className="flex items-baseline justify-between gap-2"
          >
            <span>
              {intl.formatDate(new Date(entry.day + "T12:00:00+05:30"), {
                weekday: "short",
                day: "numeric",
                month: "short",
                timeZone: "Asia/Kolkata",
              })}{" "}
              · {kindLabel(entry.type)}
            </span>
            <span className="text-muted-foreground tabular-nums">
              {intl.formatMessage(
                {
                  id: "trackers_gym_duration_label",
                  defaultMessage: "{count} min",
                },
                { count: entry.minutes }
              )}
            </span>
          </li>
        ))}
    </ol>
  )
}
