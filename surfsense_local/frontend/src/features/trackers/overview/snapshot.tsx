import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { Panel } from "../panel"
import { PanelBoundary } from "../panel-boundary"
import { RefreshButton } from "../refresh-button"
import { StaleNotice } from "../stale-notice"
import { trackerPageTitle, type TrackerView } from "../tracker-sources"
import type { TrackerFeed } from "../use-tracker-source"

/** One tracker on the overview: its own refresh, its own failure, one way in. */
export function Snapshot({
  view,
  feed,
  action,
  onOpen,
  className,
  children,
}: {
  view: TrackerView
  feed: TrackerFeed
  action: string
  onOpen: (view: TrackerView) => void
  className?: string
  children: ReactNode
}) {
  const title = trackerPageTitle(view)
  return (
    <PanelBoundary>
      <Panel
        title={title}
        mark={view}
        className={cn("grow basis-80", className)}
        actions={<RefreshButton feed={feed} title={title} />}
      >
        <StaleNotice feed={feed} />
        {children}
        <Button
          variant="outline"
          size="sm"
          className="mt-auto self-start"
          onClick={() => onOpen(view)}
        >
          {action}
        </Button>
      </Panel>
    </PanelBoundary>
  )
}
