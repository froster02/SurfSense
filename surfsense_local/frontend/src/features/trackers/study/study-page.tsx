import { useState } from "react"
import { intl } from "@/i18n/intl"
import { MetricList } from "../metric-list"
import { PageSkeleton } from "../page-skeleton"
import { Panel } from "../panel"
import { OpenTrackerButton } from "../tracker-links"
import type { Reading } from "../tracker-readings"
import { sourceTitle } from "../tracker-sources"
import { NextQuestions } from "./next-questions"
import { ALL_TOPICS, mustDoLeft } from "./study-plan"
import { StudyProgress } from "./study-progress"
import { TopicList } from "./topic-list"

export function StudyPage({
  reading,
  appUrl,
}: {
  /** Null while it is being checked. */
  reading: Reading<"study"> | null
  appUrl?: string
}) {
  const [view, setView] = useState(ALL_TOPICS)
  if (!reading) return <PageSkeleton />
  const { completed, total, topics } = reading.values
  if (completed === null && !topics)
    return (
      <Panel
        title={intl.formatMessage({
          id: "trackers_study_progress_title",
          defaultMessage: "Progress",
        })}
      >
        <p className="text-sm text-muted-foreground">
          {intl.formatMessage({
            id: "trackers_study_progress_empty",
            defaultMessage:
              "No progress saved yet. Mark a question done in Study Sprint and it shows here.",
          })}
        </p>
      </Panel>
    )
  return (
    <>
      <div className="grid gap-4 @4xl:grid-cols-2">
        <Panel
          title={intl.formatMessage({
            id: "trackers_study_progress_title",
            defaultMessage: "Progress",
          })}
        >
          <StudyProgress completed={completed ?? 0} total={total} />
          {topics && total !== null ? (
            <MetricList
              metrics={[
                {
                  label: intl.formatMessage({
                    id: "trackers_study_remaining_label",
                    defaultMessage: "Remaining",
                  }),
                  value: intl.formatNumber(total - (completed ?? 0)),
                },
                {
                  label: intl.formatMessage({
                    id: "trackers_study_must_left_label",
                    defaultMessage: "Must-do left",
                  }),
                  value: intl.formatNumber(mustDoLeft(topics)),
                },
              ]}
            />
          ) : null}
        </Panel>
        {topics ? (
          <Panel
            title={intl.formatMessage({
              id: "trackers_study_next_title",
              defaultMessage: "Continue studying",
            })}
          >
            <NextQuestions topics={topics} count={3} />
            <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
              <p className="min-w-0 flex-1 basis-48">
                {intl.formatMessage({
                  id: "trackers_study_source_body",
                  defaultMessage:
                    "Study Sprint keeps your progress. Mark questions done there.",
                })}
              </p>
              {appUrl ? (
                <OpenTrackerButton title={sourceTitle("study")} url={appUrl} />
              ) : null}
            </div>
          </Panel>
        ) : null}
      </div>
      <Panel
        title={intl.formatMessage({
          id: "trackers_study_topics_title",
          defaultMessage: "Topics",
        })}
      >
        {topics ? (
          <TopicList topics={topics} view={view} onView={setView} />
        ) : (
          <p className="text-sm text-muted-foreground">
            {intl.formatMessage({
              id: "trackers_study_topics_empty",
              defaultMessage: "The list of topics is not available right now.",
            })}
          </p>
        )}
      </Panel>
    </>
  )
}
