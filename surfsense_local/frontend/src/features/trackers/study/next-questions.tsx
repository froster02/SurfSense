import { Badge } from "@/components/ui/badge"
import { intl } from "@/i18n/intl"
import { cn } from "@/lib/utils"
import type { StudyTopic } from "../tracker-readings"
import { difficultyLabel, mustDoLabel } from "./difficulty"
import { nextUp } from "./study-plan"

/** The first pending questions, the one to take now set apart. */
export function NextQuestions({
  topics,
  count,
}: {
  topics: StudyTopic[]
  count: number
}) {
  const next = nextUp(topics).slice(0, count)
  if (next.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        {intl.formatMessage({
          id: "trackers_study_done_empty",
          defaultMessage: "Every question is done.",
        })}
      </p>
    )
  return (
    <ol className="grid gap-3">
      {next.map(({ topic, item }, index) => (
        <li
          key={`${topic}/${item.title}`}
          className="flex flex-wrap items-center gap-x-2 gap-y-1"
        >
          <div className="min-w-0 flex-1 basis-48">
            <p
              className={cn(
                "break-words",
                index === 0 ? "text-base font-medium" : "text-sm"
              )}
            >
              {item.title}
            </p>
            <p className="text-xs text-muted-foreground">
              {topic} · {difficultyLabel(item.difficulty)}
            </p>
          </div>
          {item.mustDo ? (
            <Badge variant="secondary">{mustDoLabel()}</Badge>
          ) : null}
        </li>
      ))}
    </ol>
  )
}
