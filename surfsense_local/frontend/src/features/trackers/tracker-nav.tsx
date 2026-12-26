import { useId, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  ChartHistogramIcon,
  ChevronDownIcon,
  ChevronRightIcon,
} from "@/components/ui/icons"
import { intl } from "@/i18n/intl"
import {
  trackerLook,
  trackerPageTitle,
  trackerPages,
  type TrackerView,
} from "./tracker-sources"

/** The sidebar's Trackers group: a disclosure whose rows open native pages. */
export function TrackerNav({
  view,
  due = null,
  onSelect,
}: {
  // Null while the chat is showing.
  view: TrackerView | null
  /** Reviews due when a tracker page last loaded them; never read for this. */
  due?: number | null
  onSelect: (view: TrackerView) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const listId = useId()
  const label = intl.formatMessage({
    id: "trackers_nav_group_label",
    defaultMessage: "Trackers",
  })
  const Chevron = expanded ? ChevronDownIcon : ChevronRightIcon
  return (
    <div className="flex flex-col">
      <Button
        static
        variant="ghost"
        className="w-full justify-start px-2"
        aria-expanded={expanded}
        aria-controls={listId}
        onClick={() => setExpanded((open) => !open)}
      >
        <ChartHistogramIcon />
        <span className="text-left">{label}</span>
        <Chevron className="ml-auto size-3 text-muted-foreground" />
      </Button>
      {expanded ? (
        <ul id={listId} aria-label={label} className="grid gap-0.5 pl-4">
          {trackerPages.map((id) => {
            const { icon: Icon } = trackerLook[id]
            return (
              <li key={id}>
                <Button
                  static
                  variant={view === id ? "secondary" : "ghost"}
                  size="sm"
                  className="w-full justify-start"
                  aria-current={view === id ? "page" : undefined}
                  onClick={() => onSelect(id)}
                >
                  <Icon data-icon="inline-start" />
                  {trackerPageTitle(id)}{" "}
                  {id === "leetcode" && due ? (
                    <Badge variant="secondary" className="ml-auto tabular-nums">
                      <span aria-hidden>{intl.formatNumber(due)}</span>
                      <span className="sr-only">
                        {intl.formatMessage(
                          {
                            id: "trackers_nav_due_label",
                            defaultMessage: "{count, number} due at last sync",
                          },
                          { count: due }
                        )}
                      </span>
                    </Badge>
                  ) : null}
                </Button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
