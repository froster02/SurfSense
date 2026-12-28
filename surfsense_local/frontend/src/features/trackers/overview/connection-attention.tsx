import { Button } from "@/components/ui/button"
import { PlugIcon } from "@/components/ui/icons"
import { intl } from "@/i18n/intl"
import { statusLabel } from "../connection/source-status"
import { Panel } from "../panel"
import { sourceTitle, type TrackerView } from "../tracker-sources"
import type { TrackerFeed } from "../use-tracker-source"

/** Sources with nothing to show, each with its next step. */
export function ConnectionAttention({
  feeds,
  onOpen,
}: {
  feeds: TrackerFeed[]
  onOpen: (view: TrackerView) => void
}) {
  if (feeds.length === 0) return null
  return (
    <Panel
      title={intl.formatMessage({
        id: "trackers_attention_section_title",
        defaultMessage: "Connections",
      })}
    >
      <ul className="divide-y">
        {feeds.map((feed) => {
          const retry =
            feed.status === "unavailable" ||
            feed.status === "malformed" ||
            feed.status === "unreachable"
          return (
            <li
              key={feed.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0"
            >
              <PlugIcon className="size-4 shrink-0 text-muted-foreground" />
              <p className="min-w-0 flex-1 basis-40 text-sm">
                <span id={`tracker-off-${feed.id}`}>
                  {sourceTitle(feed.id)}
                </span>{" "}
                <span className="text-muted-foreground">
                  · {statusLabel(feed.status)}
                </span>
              </p>
              <Button
                variant="outline"
                size="sm"
                disabled={retry && feed.busy}
                focusableWhenDisabled
                className="data-disabled:text-foreground/50"
                id={`tracker-fix-${feed.id}`}
                // Its own words first, then the tracker they act on.
                aria-labelledby={`tracker-fix-${feed.id} tracker-off-${feed.id}`}
                onClick={() => (retry ? feed.refresh() : onOpen(feed.id))}
              >
                {retry
                  ? intl.formatMessage({
                      id: "trackers_sync_retry_button",
                      defaultMessage: "Try again",
                    })
                  : feed.status === "consent"
                    ? intl.formatMessage({
                        id: "trackers_account_allow_button",
                        defaultMessage: "Review access",
                      })
                    : intl.formatMessage({
                        id: "trackers_account_setup_button",
                        defaultMessage: "Set up",
                      })}
              </Button>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
