import { Alert02Icon } from "@/components/ui/icons"
import { intl } from "@/i18n/intl"
import { statusLabel } from "./connection/source-status"
import { formatClock } from "./india-time"
import type { TrackerFeed } from "./use-tracker-source"

/** Says that a page still shows an earlier read, because the last one failed. */
export function StaleNotice({ feed }: { feed: TrackerFeed }) {
  if (!feed.reading || feed.status === "live") return null
  return (
    <p role="status" className="flex items-start gap-1.5 text-xs text-warning">
      <Alert02Icon className="mt-px size-3.5 shrink-0" />
      {intl.formatMessage(
        {
          id: "trackers_sync_stale_status",
          defaultMessage: "{problem}. Showing values from {time}.",
        },
        {
          problem: statusLabel(feed.status),
          time: formatClock(feed.reading.updated),
        }
      )}
    </p>
  )
}
