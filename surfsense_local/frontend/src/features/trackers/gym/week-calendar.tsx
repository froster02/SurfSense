import { intl } from "@/i18n/intl"
import { cn } from "@/lib/utils"
import { formatDuration } from "../duration"
import { formatDate, formatDay, formatWeekday } from "../india-time"
import type { GymDay } from "./gym-week"
import { workoutLabel } from "./workout-type"

function stateLabel(state: GymDay["state"]): string {
  switch (state) {
    case "workout":
      return ""
    case "none":
      return intl.formatMessage({
        id: "trackers_gym_none_label",
        defaultMessage: "None recorded",
      })
    case "upcoming":
      return intl.formatMessage({
        id: "trackers_gym_upcoming_label",
        defaultMessage: "Upcoming",
      })
    case "unavailable":
      return intl.formatMessage({
        id: "trackers_value_missing_label",
        defaultMessage: "Not available",
      })
  }
}

/** Monday to Sunday: rows when narrow, seven columns when there is room. */
export function WeekCalendar({ days }: { days: GymDay[] }) {
  return (
    <ol className="grid gap-1.5 @2xl:grid-cols-7">
      {days.map(({ day, today, state, workouts }) => (
        <li
          key={day}
          aria-current={today ? "date" : undefined}
          className={cn(
            "flex min-w-0 items-start gap-3 rounded-lg border px-3 py-2 text-xs @2xl:min-h-28 @2xl:flex-col @2xl:gap-2 @2xl:px-2",
            state === "workout" &&
              "border-tracker-gym/50 bg-tracker-gym/10 dark:bg-tracker-gym/5",
            state === "upcoming" && "border-dashed",
            today && "ring-2 ring-tracker-gym"
          )}
        >
          <p className="w-20 shrink-0 @2xl:w-auto">
            <span className="sr-only">{formatDay(day)}</span>
            <span aria-hidden className="font-medium">
              {formatWeekday(day)}
            </span>{" "}
            <span aria-hidden className="text-muted-foreground">
              {today
                ? intl.formatMessage({
                    id: "trackers_gym_day_today_label",
                    defaultMessage: "Today",
                  })
                : formatDate(day)}
            </span>
          </p>
          {workouts.length > 0 ? (
            <ul className="grid min-w-0 gap-1">
              {workouts.map(({ type, minutes }, index) => (
                <li key={index} className="break-words">
                  <span className="font-medium">{workoutLabel(type)}</span>{" "}
                  <span className="text-muted-foreground tabular-nums">
                    {formatDuration(minutes)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">{stateLabel(state)}</p>
          )}
        </li>
      ))}
    </ol>
  )
}
