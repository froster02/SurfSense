import { intl } from "@/i18n/intl"
import { Meter } from "../charts/meter"
import { MetricList, Unknown } from "../metric-list"
import type { ReviewValues } from "../tracker-readings"

function count(value: number | null) {
  return value === null ? (
    <Unknown
      label={intl.formatMessage({
        id: "trackers_value_missing_label",
        defaultMessage: "Not available",
      })}
    />
  ) : (
    intl.formatNumber(value)
  )
}

export function ReviewMetrics({
  values: { reviews, due, mastered },
  overdue,
}: {
  values: ReviewValues
  /** Null when the reply had no queue to count. */
  overdue: number | null
}) {
  const label = intl.formatMessage({
    id: "trackers_reviews_mastered_label",
    defaultMessage: "Mastered",
  })
  return (
    <>
      <MetricList
        lead
        metrics={[
          {
            label: intl.formatMessage({
              id: "trackers_reviews_due_label",
              defaultMessage: "Due now",
            }),
            value: count(due),
            note: overdue
              ? intl.formatMessage(
                  {
                    id: "trackers_reviews_late_status",
                    defaultMessage: "{count, number} overdue",
                  },
                  { count: overdue }
                )
              : null,
          },
          {
            label: intl.formatMessage({
              id: "trackers_reviews_total_label",
              defaultMessage: "Tracked",
            }),
            value: count(reviews),
          },
          { label, value: count(mastered) },
        ]}
      />
      {reviews && mastered !== null ? (
        <div className="grid gap-1.5">
          <Meter
            label={label}
            value={mastered}
            total={reviews}
            text={intl.formatNumber(mastered / reviews, { style: "percent" })}
            fill="bg-tracker-leetcode"
          />
          <p className="text-xs text-muted-foreground">
            {intl.formatMessage(
              {
                id: "trackers_reviews_mastery_body",
                defaultMessage: "{share} of tracked problems mastered",
              },
              {
                share: intl.formatNumber(mastered / reviews, {
                  style: "percent",
                }),
              }
            )}
          </p>
        </div>
      ) : null}
    </>
  )
}
