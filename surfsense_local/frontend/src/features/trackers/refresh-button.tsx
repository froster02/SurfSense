import { Button } from "@/components/ui/button"
import { RefreshCwIcon } from "@/components/ui/icons"
import { intl } from "@/i18n/intl"
import type { TrackerFeed } from "./use-tracker-source"

export function RefreshButton({
  feed,
  title,
}: {
  feed: TrackerFeed
  title: string
}) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={intl.formatMessage(
        { id: "trackers_sync_refresh_aria", defaultMessage: "Refresh {title}" },
        { title }
      )}
      disabled={feed.busy}
      onClick={feed.refresh}
    >
      <RefreshCwIcon
        className={feed.busy ? "animate-spin motion-reduce:animate-none" : ""}
      />
    </Button>
  )
}
