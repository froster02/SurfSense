import { useState } from "react"
import { Button } from "@/components/ui/button"
import { ArrowLeftIcon, RefreshCwIcon } from "@/components/ui/icons"
import { intl } from "@/i18n/intl"
import { TrackerCard } from "./tracker-card"
import { TrackerLinks } from "./tracker-links"
import {
  pageShows,
  trackerPageTitle,
  trackerSources,
  type TrackerView,
} from "./tracker-sources"
import { useTrackerLinks } from "./use-tracker-links"

/**
 * A page in the main column. Every card stays mounted so drafts survive a
 * switch, but a card reads and polls only while this page shows it.
 */
export function TrackerPage({
  view,
  active,
  onBack,
}: {
  view: TrackerView
  active: boolean
  onBack: () => void
}) {
  const [revision, refresh] = useState(0)
  const links = useTrackerLinks(active)
  const overview = view === "overview"
  const title = trackerPageTitle(view)
  return (
    <div
      hidden={!active}
      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto [&[hidden]]:hidden"
    >
      <div className="mx-auto grid w-full max-w-3xl gap-5 p-6">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeftIcon data-icon="inline-start" />
            {intl.formatMessage({
              id: "trackers_page_back_button",
              defaultMessage: "Back to chat",
            })}
          </Button>
          <Button
            className="ml-auto"
            variant="outline"
            size="sm"
            onClick={() => refresh((n) => n + 1)}
          >
            <RefreshCwIcon data-icon="inline-start" />
            {intl.formatMessage({
              id: "trackers_dialog_refresh_button",
              defaultMessage: "Refresh all",
            })}
          </Button>
        </div>
        <header className="grid gap-1">
          <h1 className="font-heading text-xl font-medium">{title}</h1>
          <p className="text-sm text-muted-foreground">
            {intl.formatMessage({
              id: "trackers_dialog_sync_body",
              defaultMessage:
                "Refreshes every minute while visible. Private summaries stay out of chat.",
            })}
          </p>
        </header>
        <div
          className={
            overview ? "grid items-stretch gap-3 sm:grid-cols-2" : "grid"
          }
        >
          {trackerSources.map((source) => {
            const shown = pageShows(view, source.id)
            return (
              <TrackerCard
                key={source.id}
                source={source}
                revision={revision}
                active={active && shown}
                hidden={!shown}
                page={view}
                detail={view === "gym" ? "gym" : "summary"}
                appUrl={links.find((link) => link.source === source.id)?.url}
              />
            )
          })}
        </div>
        {overview && <TrackerLinks links={links.filter((l) => !l.source)} />}
        <p className="text-xs text-muted-foreground">
          {intl.formatMessage({
            id: "trackers_dialog_time_body",
            defaultMessage: "India time · Week starts Monday",
          })}
        </p>
      </div>
    </div>
  )
}
