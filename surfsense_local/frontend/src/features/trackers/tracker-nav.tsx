import { useId, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  ChartHistogramIcon,
  ChevronDownIcon,
  ChevronRightIcon,
} from "@/components/ui/icons"
import { intl } from "@/i18n/intl"
import { trackerSources, type TrackerView } from "./tracker-sources"

/** The sidebar's Trackers group: a disclosure whose rows open native pages. */
export function TrackerNav({
  view,
  onSelect,
}: {
  // Null while the chat is showing.
  view: TrackerView | null
  onSelect: (view: TrackerView) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const listId = useId()
  const label = intl.formatMessage({
    id: "trackers_nav_group_label",
    defaultMessage: "Trackers",
  })
  const rows: { id: TrackerView; title: string }[] = [
    {
      id: "overview",
      title: intl.formatMessage({
        id: "trackers_nav_overview_label",
        defaultMessage: "Overview",
      }),
    },
    ...trackerSources.map(({ id, title }) => ({ id, title })),
  ]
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
        <ul id={listId} aria-label={label} className="grid gap-0.5 pl-7">
          {rows.map((row) => (
            <li key={row.id}>
              <Button
                static
                variant={view === row.id ? "secondary" : "ghost"}
                size="sm"
                className="w-full justify-start"
                aria-current={view === row.id ? "page" : undefined}
                onClick={() => onSelect(row.id)}
              >
                {row.title}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
