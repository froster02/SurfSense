import { useId, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  CheckCircle2Icon,
  ChevronDownIcon,
  ChevronRightIcon,
  CircleIcon,
} from "@/components/ui/icons"
import { intl } from "@/i18n/intl"
import { cn } from "@/lib/utils"
import { Meter } from "../charts/meter"
import type { StudyItem, StudyTopic } from "../tracker-readings"
import { difficultyLabel, mustDoLabel } from "./difficulty"
import { filterTopics, NO_FILTERS, type StudyFilters } from "./study-plan"
import { StudyFilterBar } from "./study-filter-bar"
import { ofTotal } from "./ratio"

/** Every topic with its questions, in the source's own order. */
export function TopicList({ topics }: { topics: StudyTopic[] }) {
  const [filters, setFilters] = useState<StudyFilters>(NO_FILTERS)
  // Topics the owner opened or closed since the filters last changed. The rest
  // are closed, or open while a filter is on so that its matches are in view.
  const [chosen, choose] = useState<Record<string, boolean>>({})
  const filtering = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS)
  const shown = filterTopics(topics, filters)
  const setAll = (open: boolean) =>
    choose(Object.fromEntries(topics.map((topic) => [topic.name, open])))
  const count = shown.reduce((sum, topic) => sum + topic.items.length, 0)
  return (
    <div className="grid gap-4">
      <StudyFilterBar
        topics={topics}
        filters={filters}
        filtering={filtering}
        onChange={(next) => {
          setFilters(next)
          choose({})
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <p role="status" className="text-xs text-muted-foreground">
          {intl.formatMessage(
            {
              id: "trackers_study_matches_status",
              defaultMessage:
                "{count, plural, one {# question} other {# questions}}",
            },
            { count }
          )}
        </p>
        <div className="ml-auto flex gap-1">
          <Button variant="ghost" size="sm" onClick={() => setAll(true)}>
            {intl.formatMessage({
              id: "trackers_study_expand_button",
              defaultMessage: "Expand all",
            })}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setAll(false)}>
            {intl.formatMessage({
              id: "trackers_study_collapse_button",
              defaultMessage: "Collapse all",
            })}
          </Button>
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {intl.formatMessage({
            id: "trackers_study_filter_empty",
            defaultMessage: "No question matches these filters.",
          })}
        </p>
      ) : (
        <ul className="divide-y border-y">
          {shown.map((topic) => (
            <Topic
              key={topic.name}
              topic={topic}
              total={
                topics.find((each) => each.name === topic.name)?.items.length ??
                topic.items.length
              }
              open={chosen[topic.name] ?? filtering}
              onOpen={(open) =>
                choose((now) => ({ ...now, [topic.name]: open }))
              }
            />
          ))}
        </ul>
      )}
    </div>
  )
}

function Topic({
  topic,
  total,
  open,
  onOpen,
}: {
  topic: StudyTopic
  /** The whole topic's questions, not only the ones that match. */
  total: number
  open: boolean
  onOpen: (open: boolean) => void
}) {
  const id = useId()
  const Chevron = open ? ChevronDownIcon : ChevronRightIcon
  const ratio = ofTotal(topic.completed, total)
  return (
    <li className="py-1">
      <h3>
        <Button
          static
          variant="ghost"
          className="h-auto min-h-11 w-full justify-start gap-3 px-2 py-2 text-left whitespace-normal"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => onOpen(!open)}
        >
          <Chevron className="size-4 text-muted-foreground" />
          <span className="min-w-0 flex-1 break-words">{topic.name}</span>
          <span className="text-xs font-normal text-muted-foreground tabular-nums">
            {ratio}
          </span>
        </Button>
      </h3>
      <div className="px-2 pb-2 pl-9">
        <Meter
          label={topic.name}
          value={topic.completed}
          total={Math.max(total, 1)}
          text={ratio}
          fill="bg-tracker-study"
          className="h-1"
        />
        <ul id={id} hidden={!open} className="mt-2 grid">
          {open
            ? topic.items.map((item) => (
                <Question key={item.title} item={item} />
              ))
            : null}
        </ul>
      </div>
    </li>
  )
}

/** Read only: progress is kept, and changed, in the source app. */
function Question({ item }: { item: StudyItem }) {
  const Mark = item.completed ? CheckCircle2Icon : CircleIcon
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5 text-sm">
      <Mark
        className={cn(
          "size-4 shrink-0",
          item.completed ? "text-tracker-study" : "text-muted-foreground"
        )}
      />
      <span className="sr-only">
        {item.completed
          ? intl.formatMessage({
              id: "trackers_study_item_done_label",
              defaultMessage: "Completed",
            })
          : intl.formatMessage({
              id: "trackers_study_item_pending_label",
              defaultMessage: "Pending",
            })}
      </span>
      <span
        className={cn(
          "min-w-0 flex-1 basis-40 break-words",
          item.completed && "text-muted-foreground"
        )}
      >
        {item.title}
      </span>
      {item.mustDo ? <Badge variant="secondary">{mustDoLabel()}</Badge> : null}
      <span className="w-14 text-right text-xs text-muted-foreground">
        {difficultyLabel(item.difficulty)}
      </span>
    </li>
  )
}
