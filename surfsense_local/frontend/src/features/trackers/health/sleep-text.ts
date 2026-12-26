import { intl } from "@/i18n/intl"
import { formatDuration } from "../duration"
import type { HealthDay } from "../tracker-readings"

export function noDataLabel(): string {
  return intl.formatMessage({
    id: "trackers_health_missing_label",
    defaultMessage: "No data",
  })
}

export function correctedLabel(): string {
  return intl.formatMessage({
    id: "trackers_health_corrected_label",
    defaultMessage: "Corrected",
  })
}

/** A night in words: how long, or why there is no length. */
export function sleepText({
  asleepMinutes,
  sleepStatus,
}: Pick<HealthDay, "asleepMinutes" | "sleepStatus">): string {
  if (sleepStatus === "pending")
    return intl.formatMessage({
      id: "trackers_health_pending_label",
      defaultMessage: "Processing",
    })
  return asleepMinutes === null ? noDataLabel() : formatDuration(asleepMinutes)
}
