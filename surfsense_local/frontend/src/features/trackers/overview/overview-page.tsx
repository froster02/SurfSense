import { Skeleton } from "@/components/ui/skeleton"
import { intl } from "@/i18n/intl"
import { statusLabel } from "../connection/source-status"
import { formatDuration } from "../duration"
import { Amount } from "../expenses/amount"
import { CategoryBars } from "../expenses/category-bars"
import { MonthBars } from "../expenses/month-bars"
import { categoryShares, monthsBack } from "../expenses/spending"
import { sessionCount, workoutLabel } from "../gym/workout-type"
import { LatestSleep } from "../health/latest-sleep"
import { SleepChart } from "../health/sleep-chart"
import { noDataLabel } from "../health/sleep-text"
import { formatDay, indiaDay } from "../india-time"
import { REVIEW_NEXT } from "../leetcode/leetcode-page"
import { ReviewMetrics } from "../leetcode/review-metrics"
import { overdueDays } from "../leetcode/review-queue"
import { MetricList, Unknown } from "../metric-list"
import { Panel } from "../panel"
import { NextQuestions } from "../study/next-questions"
import { StudyProgress } from "../study/study-progress"
import { TrackerLinks } from "../tracker-links"
import type { TrackerFeeds } from "../tracker-page"
import type { Reading } from "../tracker-readings"
import type { TrackerView } from "../tracker-sources"
import type { TrackerLink } from "../use-tracker-links"
import { ConnectionAttention } from "./connection-attention"
import { GettingStarted } from "./getting-started"
import { priorities } from "./priorities"
import { PriorityList } from "./priority-list"
import { Snapshot } from "./snapshot"

export function OverviewPage({
  feeds,
  today,
  hidden,
  links,
  onOpen,
}: {
  feeds: TrackerFeeds
  today: string
  /** Whether amounts are masked. */
  hidden: boolean
  links: TrackerLink[]
  onOpen: (view: TrackerView) => void
}) {
  const { study, leetcode, health, expenses } = feeds
  const all = [study, leetcode, health, expenses]
  const loading = all.filter((feed) => feed.status === "loading")
  const list = priorities(
    {
      study: study.reading?.values ?? null,
      leetcode: leetcode.reading?.values ?? null,
      health: health.reading?.values ?? null,
      expenses: expenses.reading?.values ?? null,
    },
    all.filter((feed) => feed.status === "expired").map((feed) => feed.id),
    today
  )
  if (all.every((feed) => feed.status === "disconnected"))
    return (
      <>
        <GettingStarted onOpen={onOpen} />
        <TrackerLinks links={links} />
      </>
    )
  return (
    <>
      <Panel
        title={intl.formatMessage({
          id: "trackers_priorities_section_title",
          defaultMessage: "Today’s priorities",
        })}
      >
        <PriorityList priorities={list} onOpen={onOpen} />
      </Panel>
      {/* Wraps instead of a fixed grid, so a missing tracker leaves no hole. */}
      <div className="flex flex-wrap gap-4">
        {study.reading ? (
          <Snapshot
            view="study"
            feed={study}
            onOpen={onOpen}
            action={intl.formatMessage({
              id: "trackers_study_next_title",
              defaultMessage: "Continue studying",
            })}
          >
            <StudySnapshot reading={study.reading} />
          </Snapshot>
        ) : null}
        {leetcode.reading ? (
          <Snapshot
            view="leetcode"
            feed={leetcode}
            onOpen={onOpen}
            action={
              leetcode.reading.values.due
                ? intl.formatMessage(
                    {
                      id: "trackers_reviews_next_button",
                      defaultMessage:
                        "{count, plural, one {Review the next one} other {Review the next #}}",
                    },
                    {
                      count: Math.min(REVIEW_NEXT, leetcode.reading.values.due),
                    }
                  )
                : intl.formatMessage({
                    id: "trackers_overview_details_button",
                    defaultMessage: "View details",
                  })
            }
          >
            <ReviewMetrics
              values={leetcode.reading.values}
              overdue={
                leetcode.reading.values.queue?.filter(
                  (row) => overdueDays(row, today) > 0
                ).length ?? null
              }
            />
          </Snapshot>
        ) : null}
        {health.reading ? (
          <>
            <Snapshot
              view="health"
              feed={health}
              onOpen={onOpen}
              className="@4xl:basis-120"
              action={intl.formatMessage({
                id: "trackers_overview_details_button",
                defaultMessage: "View details",
              })}
            >
              <HealthSnapshot reading={health.reading} />
            </Snapshot>
            <Snapshot
              view="gym"
              feed={health}
              onOpen={onOpen}
              className="@4xl:basis-60"
              action={intl.formatMessage({
                id: "trackers_gym_log_title",
                defaultMessage: "Log a workout",
              })}
            >
              <GymSnapshot reading={health.reading} />
            </Snapshot>
          </>
        ) : null}
        {expenses.reading ? (
          <Snapshot
            view="expenses"
            feed={expenses}
            onOpen={onOpen}
            className="@4xl:basis-full"
            action={intl.formatMessage({
              id: "trackers_expenses_breakdown_button",
              defaultMessage: "View breakdown",
            })}
          >
            <ExpensesSnapshot reading={expenses.reading} hidden={hidden} />
          </Snapshot>
        ) : null}
        {loading.map((feed) => (
          <Skeleton
            key={feed.id}
            role="status"
            aria-label={statusLabel("loading")}
            className="h-56 grow basis-80 rounded-xl"
          />
        ))}
      </div>
      <ConnectionAttention
        feeds={all.filter(
          (feed) =>
            !feed.reading &&
            feed.status !== "loading" &&
            feed.status !== "expired"
        )}
        onOpen={onOpen}
      />
      <TrackerLinks links={links} />
    </>
  )
}

function StudySnapshot({
  reading: {
    values: { completed, total, topics },
  },
}: {
  reading: Reading<"study">
}) {
  if (completed === null)
    return (
      <p className="text-sm text-muted-foreground">
        {intl.formatMessage({
          id: "trackers_study_progress_empty",
          defaultMessage:
            "No progress saved yet. Mark a question done in Study Sprint and it shows here.",
        })}
      </p>
    )
  return (
    <>
      <StudyProgress completed={completed} total={total} />
      {topics ? <NextQuestions topics={topics} count={1} /> : null}
    </>
  )
}

function HealthSnapshot({
  reading: { values, updated },
}: {
  reading: Reading<"health">
}) {
  const { steps, days } = values
  const today = indiaDay(updated)
  return (
    <div className="grid gap-5 @4xl:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]">
      <div className="grid content-start gap-4">
        {days ? <LatestSleep days={days} today={today} /> : null}
        <MetricList
          metrics={[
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
          ]}
        />
      </div>
      {days ? <SleepChart days={days} /> : null}
    </div>
  )
}

function GymSnapshot({ reading: { values } }: { reading: Reading<"health"> }) {
  const { sessions, minutes, gym } = values
  const latest = gym?.toSorted((a, b) => a.day.localeCompare(b.day)).at(-1)
  return (
    <>
      <MetricList
        lead
        metrics={[
          {
            label: intl.formatMessage({
              id: "trackers_gym_week_title",
              defaultMessage: "This week",
            }),
            value:
              sessions === null ? (
                <Unknown label={noDataLabel()} />
              ) : (
                sessionCount(sessions)
              ),
            // Null minutes come with zero sessions.
            note: minutes === null ? null : formatDuration(minutes),
          },
        ]}
      />
      {latest ? (
        <MetricList
          metrics={[
            {
              label: intl.formatMessage({
                id: "trackers_gym_latest_label",
                defaultMessage: "Latest workout",
              }),
              value: workoutLabel(latest.type),
              note: `${formatDay(latest.day)} · ${formatDuration(latest.minutes)}`,
            },
          ]}
        />
      ) : null}
    </>
  )
}

function ExpensesSnapshot({
  reading: { values, updated },
  hidden,
}: {
  reading: Reading<"expenses">
  hidden: boolean
}) {
  const { spent, purchases, categories, monthly } = values
  const none = intl.formatMessage({
    id: "trackers_expenses_none_label",
    defaultMessage: "No purchases recorded",
  })
  return (
    <div className="grid gap-6 @4xl:grid-cols-3">
      <MetricList
        lead
        metrics={[
          {
            label: intl.formatMessage({
              id: "trackers_expenses_summary_title",
              defaultMessage: "This month",
            }),
            value:
              spent === null ? (
                <Unknown label={none} />
              ) : (
                <Amount paise={spent} hidden={hidden} />
              ),
            note:
              purchases === null
                ? null
                : intl.formatMessage(
                    {
                      id: "trackers_expenses_purchases_label",
                      defaultMessage:
                        "{count, plural, one {# purchase} other {# purchases}}",
                    },
                    { count: purchases }
                  ),
          },
        ]}
      />
      {categories && Object.keys(categories).length > 0 ? (
        <CategoryBars
          shares={categoryShares(categories).slice(0, 3)}
          hidden={hidden}
        />
      ) : null}
      {monthly && Object.keys(monthly).length > 1 ? (
        <MonthBars
          months={monthsBack(monthly, indiaDay(updated)).slice(-3)}
          hidden={hidden}
        />
      ) : null}
    </div>
  )
}
