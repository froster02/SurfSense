import { intl } from "@/i18n/intl"
import { DayColumns } from "../charts/day-columns"
import type { HealthDay } from "../tracker-readings"
import { correctedLabel, sleepText } from "./sleep-text"

export function SleepChart({
  days,
  className,
}: {
  days: HealthDay[]
  className?: string
}) {
  return (
    <DayColumns
      label={intl.formatMessage({
        id: "trackers_health_sleep_chart_aria",
        defaultMessage: "Sleep over seven days",
      })}
      fill="bg-tracker-health"
      className={className}
      columns={days.map((day) => {
        const text = sleepText(day)
        return {
          day: day.day,
          value: day.asleepMinutes,
          text:
            day.sleepStatus === "corrected"
              ? `${text}, ${correctedLabel()}`
              : text,
          short:
            { missing: "—", pending: "…" }[day.sleepStatus as string] ?? text,
        }
      })}
    />
  )
}
