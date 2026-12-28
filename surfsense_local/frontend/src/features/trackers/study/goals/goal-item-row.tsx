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

import { formatDuration } from "../../duration"
import { formatDate, isCalendarDay } from "../../india-time"
import { difficultyLabel } from "../difficulty"
import { answerText } from "./answer-text"
import type { GoalItem } from "./goals-of"
import { StudyText } from "./study-text"

/** One question or material. Read only for now: Study Sprint keeps the progress. */
export function GoalItemRow({ item }: { item: GoalItem }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const more = item.body ?? item.note ?? item.link
  const Chevron = open ? ChevronDownIcon : ChevronRightIcon
  return (
    <li className="py-1 text-sm">
      <div className="flex items-center gap-x-2">
        <Finished finished={item.finished} />
        {more ? (
          <Button
            static
            variant="ghost"
            className="h-auto min-h-8 min-w-0 flex-1 justify-start gap-2 px-1 py-1 text-left font-normal whitespace-normal"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen(!open)}
          >
            <span
              className={cn(
                "min-w-0 flex-1 break-words",
                item.finished && "text-muted-foreground"
              )}
            >
              {item.title}
            </span>
            <Chevron className="size-4 text-muted-foreground" />
          </Button>
        ) : (
          <span
            className={cn(
              "min-w-0 flex-1 px-1 py-1.5 break-words",
              item.finished && "text-muted-foreground"
            )}
          >
            {item.title}
          </span>
        )}
      </div>
      <Facts item={item} />
      <div id={id} hidden={!open} className="grid gap-3 py-2 pl-7">
        {open ? (
          <>
            {item.body ? <StudyText>{item.body}</StudyText> : null}
            {item.link ? <StudyText>{`<${item.link}>`}</StudyText> : null}
            {item.note ? (
              <div className="grid gap-1">
                <h4 className="text-xs font-medium text-muted-foreground">
                  {intl.formatMessage({
                    id: "trackers_study_note_title",
                    defaultMessage: "Your note",
                  })}
                </h4>
                <p className="break-words whitespace-pre-wrap">{item.note}</p>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </li>
  )
}

function Finished({ finished }: { finished: boolean | null }) {
  if (finished === null) return <span className="size-4 shrink-0" />
  const Mark = finished ? CheckCircle2Icon : CircleIcon
  return (
    <>
      <Mark
        className={cn(
          "size-4 shrink-0",
          finished ? "text-tracker-study" : "text-muted-foreground"
        )}
      />
      <span className="sr-only">
        {finished
          ? intl.formatMessage({
              id: "trackers_study_item_done_label",
              defaultMessage: "Completed",
            })
          : intl.formatMessage({
              id: "trackers_study_item_pending_label",
              defaultMessage: "Pending",
            })}
      </span>
    </>
  )
}

function Facts({
  item: { answers, day, minutes, review, tags },
}: {
  item: GoalItem
}) {
  const facts = [
    ...Object.entries(answers).map(([kind, value]) => answerText(kind, value)),
    review && isCalendarDay(review)
      ? intl.formatMessage(
          {
            id: "trackers_study_review_label",
            defaultMessage: "Review on {day}",
          },
          { day: formatDate(review) }
        )
      : null,
    day && isCalendarDay(day)
      ? intl.formatMessage(
          {
            id: "trackers_study_planned_label",
            defaultMessage: "Planned for {day}",
          },
          { day: formatDate(day) }
        )
      : null,
    minutes ? formatDuration(minutes) : null,
  ].filter((fact) => fact !== null)
  if (facts.length + tags.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pb-1 pl-7">
      {tags.map((tag) => (
        <Badge key={tag} variant="secondary">
          {difficultyLabel(tag)}
        </Badge>
      ))}
      {facts.length > 0 ? (
        <p className="min-w-0 text-xs break-words text-muted-foreground">
          {facts.join(" · ")}
        </p>
      ) : null}
    </div>
  )
}
