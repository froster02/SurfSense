import { intl } from "@/i18n/intl"
import { DayColumns } from "../charts/day-columns"
import type { HealthDay } from "../tracker-readings"
import { noDataLabel } from "./sleep-text"

export function StepsChart({
  days,
  today,
}: {
  days: HealthDay[]
  today: string
}) {
  return (
    <DayColumns
      label={intl.formatMessage({
        id: "trackers_health_steps_chart_aria",
        defaultMessage: "Steps over seven days",
      })}
      fill="bg-tracker-health"
      columns={days.map(({ day, steps }) => {
        const count = steps === null ? noDataLabel() : intl.formatNumber(steps)
        const partial = day === today && steps !== null
        return {
          day,
          value: steps,
          text: partial
            ? intl.formatMessage(
                {
                  id: "trackers_health_so_far_label",
                  defaultMessage: "{count} so far",
                },
                { count }
              )
            : count,
          short: steps === null ? "—" : count,
          partial,
        }
      })}
    />
  )
}
