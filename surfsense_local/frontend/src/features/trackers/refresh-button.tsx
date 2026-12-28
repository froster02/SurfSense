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
      // Switched off, a browser would drop the keyboard focus to the page.
      focusableWhenDisabled
      onClick={feed.refresh}
    >
      <RefreshCwIcon
        // Only the icon fades, so the focus ring stays at full strength.
        className={
          feed.busy ? "animate-spin opacity-50 motion-reduce:animate-none" : ""
        }
      />
    </Button>
  )
}
