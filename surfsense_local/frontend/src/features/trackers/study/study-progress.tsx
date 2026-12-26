import { intl } from "@/i18n/intl"
import { Meter } from "../charts/meter"
import { ofTotal } from "./ratio"

/** Questions done, over the total when the source gave one. */
export function StudyProgress({
  completed,
  total,
}: {
  completed: number
  total: number | null
}) {
  const label = intl.formatMessage({
    id: "trackers_study_completed_label",
    defaultMessage: "Questions completed",
  })
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-3xl leading-tight font-semibold tracking-tight tabular-nums">
          {intl.formatNumber(completed)}
          <span className="text-base font-normal tracking-normal text-muted-foreground">
            {" "}
            {total
              ? intl.formatMessage(
                  {
                    id: "trackers_study_total_label",
                    defaultMessage: "of {total, number} questions",
                  },
                  { total }
                )
              : label.toLocaleLowerCase()}
          </span>
        </p>
        {total ? (
          <p className="text-sm text-muted-foreground tabular-nums">
            {intl.formatNumber(completed / total, { style: "percent" })}
          </p>
        ) : null}
      </div>
      {total ? (
        <Meter
          label={label}
          value={completed}
          total={total}
          text={ofTotal(completed, total)}
          fill="bg-tracker-study"
        />
      ) : null}
    </div>
  )
}
