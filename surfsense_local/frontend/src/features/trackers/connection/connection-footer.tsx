import { Button } from "@/components/ui/button"
import { intl } from "@/i18n/intl"
import { formatClock } from "../india-time"
import { OpenTrackerButton } from "../tracker-links"
import { sourceTitle } from "../tracker-sources"
import type { TrackerFeed } from "../use-tracker-source"
import { statusLabel } from "./source-status"

/** Where a page's data comes from, and the way out of it. */
export function ConnectionFooter({
  feed,
  appUrl,
}: {
  feed: TrackerFeed
  appUrl?: string
}) {
  const title = sourceTitle(feed.id)
  return (
    <section
      aria-label={intl.formatMessage({
        id: "trackers_account_section_aria",
        defaultMessage: "Connection",
      })}
      className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t pt-4 text-xs text-muted-foreground"
    >
      <p>
        {title} · {statusLabel(feed.status)}
        {feed.status === "live" && feed.reading
          ? ` ${formatClock(feed.reading.updated)}`
          : null}
      </p>
      <div className="flex flex-wrap items-center gap-2 @xl:ml-auto">
        {appUrl ? <OpenTrackerButton title={title} url={appUrl} /> : null}
        {feed.status === "disconnected" || feed.status === "loading" ? null : (
          <Button
            disabled={feed.writing}
            variant="ghost"
            size="sm"
            onClick={feed.disconnect}
          >
            {intl.formatMessage({
              id: "trackers_account_disconnect_button",
              defaultMessage: "Disconnect",
            })}
          </Button>
        )}
      </div>
    </section>
  )
}
