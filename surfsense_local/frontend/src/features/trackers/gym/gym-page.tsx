import { intl } from "@/i18n/intl"
import { BarRows } from "../charts/bar-rows"
import { formatDuration } from "../duration"
import { latestNight } from "../health/health-week"
import { formatDay, indiaDay } from "../india-time"
import { MetricList, type Metric } from "../metric-list"
import { Panel } from "../panel"
import type { Reading, Workout } from "../tracker-readings"
import { GymForm } from "./gym-form"
import { byType, weekDays } from "./gym-week"
import type { GymLog } from "./use-gym-log"
import { WeekCalendar } from "./week-calendar"
import { sessionCount, workoutLabel } from "./workout-type"

export function GymPage({
  reading,
  log,
}: {
  reading: Reading<"health">
  log: GymLog
}) {
  const { gym, days } = reading.values
  const today = indiaDay(reading.updated)
  const night = latestNight(days ?? [])
  return (
    <>
      <Panel
        title={intl.formatMessage({
          id: "trackers_gym_week_title",
          defaultMessage: "This week",
        })}
      >
        {gym ? <WeekFigures gym={gym} /> : null}
        <WeekCalendar days={weekDays(gym, today)} />
        {gym?.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {intl.formatMessage({
              id: "trackers_gym_week_empty",
              defaultMessage: "No workouts logged this week.",
            })}
          </p>
        ) : null}
      </Panel>
      <div className="grid gap-4 @3xl:grid-cols-2">
        <Panel
          title={intl.formatMessage({
            id: "trackers_gym_log_title",
            defaultMessage: "Log a workout",
          })}
        >
          <GymForm log={log} />
        </Panel>
        {gym && gym.length > 0 ? (
          <Panel
            title={intl.formatMessage({
              id: "trackers_gym_types_title",
              defaultMessage: "By type",
            })}
          >
            <BarRows
              label={intl.formatMessage({
                id: "trackers_gym_types_title",
                defaultMessage: "By type",
              })}
              fill="bg-tracker-gym"
              rows={byType(gym).map(({ type, sessions, minutes }) => ({
                key: type,
                label: workoutLabel(type),
                note: sessionCount(sessions),
                value: formatDuration(minutes),
                size: minutes,
              }))}
            />
          </Panel>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        {night
          ? intl.formatMessage(
              {
                id: "trackers_gym_sleep_body",
                defaultMessage: "Latest recorded sleep: {duration}, {date}.",
              },
              {
                duration: formatDuration(night.asleepMinutes),
                date: formatDay(night.day),
              }
            ) + " "
          : null}
        {intl.formatMessage({
          id: "trackers_gym_history_body",
          defaultMessage:
            "This page covers Monday to Sunday. Earlier workouts are in Sentry Health.",
        })}
      </p>
    </>
  )
}

function WeekFigures({ gym }: { gym: Workout[] }) {
  const minutes = gym.reduce((sum, workout) => sum + workout.minutes, 0)
  const latest = gym.toSorted((a, b) => a.day.localeCompare(b.day)).at(-1)
  const metrics: Metric[] = [
    {
      label: intl.formatMessage({
        id: "trackers_health_sessions_label",
        defaultMessage: "Sessions",
      }),
      value: intl.formatNumber(gym.length),
    },
    {
      label: intl.formatMessage({
        id: "trackers_gym_time_label",
        defaultMessage: "Workout time",
      }),
      value: formatDuration(minutes),
    },
    {
      label: intl.formatMessage({
        id: "trackers_gym_days_label",
        defaultMessage: "Active days",
      }),
      value: intl.formatNumber(new Set(gym.map(({ day }) => day)).size),
    },
  ]
  if (latest)
    metrics.push(
      {
        label: intl.formatMessage({
          id: "trackers_gym_average_label",
          defaultMessage: "Average session",
        }),
        value: formatDuration(minutes / gym.length),
      },
      {
        label: intl.formatMessage({
          id: "trackers_gym_latest_label",
          defaultMessage: "Latest workout",
        }),
        value: workoutLabel(latest.type),
        note: `${formatDay(latest.day)} · ${formatDuration(latest.minutes)}`,
      }
    )
  return <MetricList metrics={metrics} />
}
