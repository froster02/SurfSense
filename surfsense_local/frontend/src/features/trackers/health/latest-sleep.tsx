import { Badge } from "@/components/ui/badge"
import { intl } from "@/i18n/intl"
import { formatDuration } from "../duration"
import { formatDay } from "../india-time"
import type { HealthDay } from "../tracker-readings"
import { latestNight } from "./health-week"
import { correctedLabel } from "./sleep-text"

/** The newest measured night under its own date, which may not be today's. */
export function LatestSleep({
  days,
  today,
}: {
  days: HealthDay[]
  today: string
}) {
  const night = latestNight(days)
  const current = days.find((day) => day.day === today)
  if (!night)
    return (
      <p className="text-sm text-muted-foreground">
        {intl.formatMessage({
          id: "trackers_health_sleep_empty",
          defaultMessage: "No sleep recorded in the last seven days.",
        })}
      </p>
    )
  return (
    <div className="grid gap-1">
      <p className="text-xs text-muted-foreground">
        {intl.formatMessage(
          {
            id: "trackers_health_latest_label",
            defaultMessage: "Latest sleep · {date}",
          },
          { date: formatDay(night.day) }
        )}
      </p>
      <p className="flex flex-wrap items-center gap-2 text-3xl leading-tight font-semibold tracking-tight tabular-nums">
        {formatDuration(night.asleepMinutes)}
        {night.sleepStatus === "corrected" ? (
          <Badge variant="secondary">{correctedLabel()}</Badge>
        ) : null}
      </p>
      {night.day < today ? (
        <p className="text-xs text-muted-foreground">
          {current?.sleepStatus === "pending"
            ? intl.formatMessage(
                {
                  id: "trackers_health_sleep_pending_status",
                  defaultMessage: "{date} is still being processed.",
                },
                { date: formatDay(today) }
              )
            : intl.formatMessage(
                {
                  id: "trackers_health_sleep_missing_status",
                  defaultMessage: "Nothing recorded for {date}.",
                },
                { date: formatDay(today) }
              )}
        </p>
      ) : null}
    </div>
  )
}
