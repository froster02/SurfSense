import { useId, useState } from "react"

import { Button } from "@/components/ui/button"
import { ChevronDownIcon, ChevronRightIcon } from "@/components/ui/icons"
import { intl } from "@/i18n/intl"

import { Meter } from "../../charts/meter"
import { ofTotal } from "../ratio"
import { GoalItemRow } from "./goal-item-row"
import type { GoalTopic } from "./goals-of"
import type { OnAnswer } from "./item-mark"
import { StudyText } from "./study-text"

export function GoalTopics({
  topics,
  onAnswer,
}: {
  topics: GoalTopic[]
  onAnswer: OnAnswer
}) {
  if (topics.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        {intl.formatMessage({
          id: "trackers_study_goal_empty",
          defaultMessage: "This goal has no items yet.",
        })}
      </p>
    )
  return (
    <ul className="divide-y border-y">
      {topics.map((topic) => (
        <Topic key={topic.id} topic={topic} onAnswer={onAnswer} />
      ))}
    </ul>
  )
}

function Topic({ topic, onAnswer }: { topic: GoalTopic; onAnswer: OnAnswer }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const Chevron = open ? ChevronDownIcon : ChevronRightIcon
  const title =
    topic.title ??
    intl.formatMessage({
      id: "trackers_study_goal_general_label",
      defaultMessage: "General",
    })
  const ratio = ofTotal(topic.finished, topic.total)
  return (
    <li className="py-1">
      <h3>
        <Button
          static
          variant="ghost"
          className="h-auto min-h-11 w-full justify-start gap-3 px-2 py-2 text-left whitespace-normal"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
        >
          <Chevron className="size-4 text-muted-foreground" />
          <span className="min-w-0 flex-1 break-words">{title}</span>
          {topic.total > 0 ? (
            <span className="text-xs font-normal text-muted-foreground tabular-nums">
              {ratio}
            </span>
          ) : null}
        </Button>
      </h3>
      <div className="px-2 pb-2 pl-9">
        {topic.total > 0 ? (
          <Meter
            label={title}
            value={topic.finished}
            total={topic.total}
            text={ratio}
            fill="bg-tracker-study"
            className="h-1"
          />
        ) : null}
        <div id={id} hidden={!open} className="mt-2 grid gap-2">
          {open ? (
            <>
              {topic.body ? <StudyText>{topic.body}</StudyText> : null}
              <ul className="grid">
                {topic.items.map((item) => (
                  <GoalItemRow key={item.id} item={item} onAnswer={onAnswer} />
                ))}
              </ul>
            </>
          ) : null}
        </div>
      </div>
    </li>
  )
}
