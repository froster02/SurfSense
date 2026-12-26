import { Button } from "@/components/ui/button"
import { intl } from "@/i18n/intl"
import { formatDuration } from "../duration"
import { sessionCount } from "../gym/workout-type"
import { formatClock, formatDay, indiaDay } from "../india-time"
import { MetricList, Unknown, type Metric } from "../metric-list"
import { Panel } from "../panel"
import type { Reading } from "../tracker-readings"
import { trackerPageTitle } from "../tracker-sources"
import { sleepStats, stepStats } from "./health-week"
import { LatestSleep } from "./latest-sleep"
import { SleepChart } from "./sleep-chart"
import { noDataLabel } from "./sleep-text"
import { StepsChart } from "./steps-chart"
import { WeekTable } from "./week-table"

export function HealthPage({
  reading,
  onOpenGym,
}: {
  reading: Reading<"health">
  onOpenGym: () => void
}) {
  const { values, updated } = reading
  const { days, gym, sessions, minutes, steps, lastImportAt } = values
  const today = indiaDay(updated)
  return (
    <>
      {days ? (
        <Panel
          title={intl.formatMessage({
            id: "trackers_health_sleep_label",
            defaultMessage: "Sleep",
          })}
        >
          <div className="grid gap-5 @3xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <div className="grid content-start gap-5">
              <LatestSleep days={days} today={today} />
              <SleepFigures stats={sleepStats(days)} />
            </div>
            <SleepChart days={days} />
          </div>
        </Panel>
      ) : null}
      <Panel
        title={intl.formatMessage({
          id: "trackers_health_steps_title",
          defaultMessage: "Steps",
        })}
      >
        <div className="grid gap-5 @3xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <StepFigures
            steps={steps}
            stats={days ? stepStats(days, today) : null}
          />
          {days ? <StepsChart days={days} today={today} /> : null}
        </div>
      </Panel>
      <Panel
        title={intl.formatMessage({
          id: "trackers_health_days_title",
          defaultMessage: "Day by day",
        })}
        actions={
          <Button variant="outline" size="sm" onClick={onOpenGym}>
            {intl.formatMessage(
              {
                id: "trackers_page_go_button",
                defaultMessage: "Go to {title}",
              },
              { title: trackerPageTitle("gym") }
            )}
          </Button>
        }
      >
        {sessions !== null ? (
          <p className="text-sm">
            {intl.formatMessage(
              {
                id: "trackers_health_gym_body",
                defaultMessage: "This week: {sessions}, {duration} in total.",
              },
              {
                sessions: sessionCount(sessions),
                duration: formatDuration(minutes ?? 0),
              }
            )}
          </p>
        ) : null}
        {days ? (
          <WeekTable days={days} gym={gym} today={today} />
        ) : (
          <p className="text-sm text-muted-foreground">
            {intl.formatMessage({
              id: "trackers_health_days_empty",
              defaultMessage:
                "The last seven days are not available right now.",
            })}
          </p>
        )}
      </Panel>
      {lastImportAt ? (
        <p className="text-xs text-muted-foreground">
          {intl.formatMessage(
            {
              id: "trackers_health_import_status",
              defaultMessage:
                "Sentry Health last imported from Google on {date} at {time}. Measurements can be older than that.",
            },
            {
              date: formatDay(indiaDay(lastImportAt)),
              time: formatClock(lastImportAt),
            }
          )}
        </p>
      ) : null}
    </>
  )
}

function SleepFigures({ stats }: { stats: ReturnType<typeof sleepStats> }) {
  if (!stats) return null
  return (
    <MetricList
      metrics={[
        {
          label: intl.formatMessage({
            id: "trackers_health_average_label",
            defaultMessage: "Average",
          }),
          value: formatDuration(stats.average),
          note: intl.formatMessage(
            {
              id: "trackers_health_nights_label",
              defaultMessage:
                "{count, plural, one {# night} other {# nights}} of 7",
            },
            { count: stats.count }
          ),
        },
        {
          label: intl.formatMessage({
            id: "trackers_health_longest_label",
            defaultMessage: "Longest",
          }),
          value: formatDuration(stats.longest.asleepMinutes),
          note: formatDay(stats.longest.day),
        },
        {
          label: intl.formatMessage({
            id: "trackers_health_shortest_label",
            defaultMessage: "Shortest",
          }),
          value: formatDuration(stats.shortest.asleepMinutes),
          note: formatDay(stats.shortest.day),
        },
      ]}
    />
  )
}

function StepFigures({
  steps,
  stats,
}: {
  steps: number | null
  stats: ReturnType<typeof stepStats> | null
}) {
  const metrics: Metric[] = [
    {
      label: intl.formatMessage({
        id: "trackers_health_steps_label",
        defaultMessage: "Steps today",
      }),
      value:
        steps === null ? (
          <Unknown label={noDataLabel()} />
        ) : (
          intl.formatNumber(steps)
        ),
    },
  ]
  if (stats?.average)
    metrics.push({
      label: intl.formatMessage({
        id: "trackers_health_average_label",
        defaultMessage: "Average",
      }),
      value: intl.formatNumber(Math.round(stats.average.steps)),
      note: intl.formatMessage(
        {
          id: "trackers_health_full_days_label",
          defaultMessage:
            "{count, plural, one {# full day} other {# full days}}, without today",
        },
        { count: stats.average.count }
      ),
    })
  if (stats?.best)
    metrics.push({
      label: intl.formatMessage({
        id: "trackers_health_best_label",
        defaultMessage: "Best day",
      }),
      value: intl.formatNumber(stats.best.steps),
      note: formatDay(stats.best.day),
    })
  return (
    <div className="grid content-start gap-4">
      <MetricList lead metrics={metrics} />
      {stats?.yesterday ? (
        <p className="text-xs text-muted-foreground">
          {intl.formatMessage(
            {
              id: "trackers_health_trend_body",
              defaultMessage:
                "Yesterday: {difference} steps against the average of the {count, plural, one {# day} other {# days}} before it.",
            },
            {
              difference: intl.formatNumber(stats.yesterday.difference, {
                signDisplay: "exceptZero",
              }),
              count: stats.yesterday.count,
            }
          )}
        </p>
      ) : null}
    </div>
  )
}
