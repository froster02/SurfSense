import { Button } from "@/components/ui/button"
import {
  CheckCircle2Icon,
  CircleIcon,
  ClockIcon,
  RefreshCwIcon,
} from "@/components/ui/icons"
import type { Json } from "@/features/offline/sync/operation"
import { intl } from "@/i18n/intl"
import { cn } from "@/lib/utils"

import { answerText } from "./answer-text"
import type { GoalItem } from "./goals-of"

export type OnAnswer = (item: string, kind: string, value: Json) => void

const TICKS = ["done", "closed"]
// By status: none, learning, mastered, to revise.
const MARKS = [CircleIcon, ClockIcon, CheckCircle2Icon, RefreshCwIcon]

/** The mark before an item, pressed to tick it or to take it to its next status. */
export function ItemMark({
  item,
  onAnswer,
}: {
  item: GoalItem
  onAnswer: OnAnswer
}) {
  const tick = TICKS.find((kind) => item.takes.includes(kind))
  if (tick)
    return (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-pressed={item.finished === true}
        aria-label={intl.formatMessage(
          { id: "trackers_study_tick_aria", defaultMessage: "Done: {title}" },
          { title: item.title }
        )}
        onClick={() => onAnswer(item.id, tick, item.finished ? null : true)}
      >
        <Mark at={item.finished ? 2 : 0} />
      </Button>
    )
  if (item.takes.includes("status")) {
    const now = Number(item.answers.status ?? 0)
    return (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={intl.formatMessage(
          {
            id: "trackers_study_status_aria",
            defaultMessage: "{title}: {status}. Change status",
          },
          {
            title: item.title,
            status:
              answerText("status", now) ??
              intl.formatMessage({
                id: "trackers_study_status_none_label",
                defaultMessage: "Not started",
              }),
          }
        )}
        onClick={() =>
          onAnswer(item.id, "status", (now + 1) % MARKS.length || null)
        }
      >
        <Mark at={now} />
      </Button>
    )
  }
  return <span className="size-7 shrink-0" />
}

function Mark({ at }: { at: number }) {
  const Icon = MARKS[at] ?? CircleIcon
  return (
    <Icon
      className={cn(
        "size-4",
        at === 0 ? "text-muted-foreground" : "text-tracker-study"
      )}
    />
  )
}
