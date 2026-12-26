import { useState } from "react"
import { intl } from "@/i18n/intl"
import { indiaDay } from "../india-time"
import { PageSkeleton } from "../page-skeleton"
import { Panel } from "../panel"
import type { Reading } from "../tracker-readings"
import { FullQueue } from "./full-queue"
import { ProblemList } from "./problem-list"
import { ReviewMetrics } from "./review-metrics"
import { FOLDED_QUEUE, overdueDays } from "./review-queue"

/** How many problems one sitting starts with. */
export const REVIEW_NEXT = 3

export function LeetCodePage({
  reading,
}: {
  /** Null while it is being checked. */
  reading: Reading<"leetcode"> | null
}) {
  const [view, setView] = useState(FOLDED_QUEUE)
  if (!reading) return <PageSkeleton />
  const { values } = reading
  const { queue, due } = values
  const today = indiaDay(reading.updated)
  const review = intl.formatMessage({
    id: "trackers_reviews_next_title",
    defaultMessage: "Review next",
  })
  return (
    <>
      <div className="grid gap-4 @4xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel title={review}>
          {queue && queue.length > 0 ? (
            <ProblemList
              label={review}
              problems={queue.slice(0, REVIEW_NEXT)}
              today={today}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              {due === 0 || queue
                ? intl.formatMessage({
                    id: "trackers_reviews_next_empty",
                    defaultMessage: "Nothing is due. You are caught up.",
                  })
                : intl.formatMessage({
                    id: "trackers_reviews_queue_error",
                    defaultMessage:
                      "The list of due problems is not available right now.",
                  })}
            </p>
          )}
        </Panel>
        <Panel
          title={intl.formatMessage({
            id: "trackers_reviews_progress_title",
            defaultMessage: "Progress",
          })}
        >
          <ReviewMetrics
            values={values}
            overdue={
              queue?.filter((row) => overdueDays(row, today) > 0).length ?? null
            }
          />
        </Panel>
      </div>
      {queue && queue.length > REVIEW_NEXT ? (
        <Panel
          title={intl.formatMessage({
            id: "trackers_reviews_queue_title",
            defaultMessage: "Revision queue",
          })}
        >
          <FullQueue queue={queue} today={today} view={view} onView={setView} />
        </Panel>
      ) : null}
      <p className="text-xs text-muted-foreground">
        {intl.formatMessage({
          id: "trackers_reviews_schedule_body",
          defaultMessage:
            "LeetcodeAgain sets every due date. Record a review there to move a problem on.",
        })}
      </p>
    </>
  )
}
