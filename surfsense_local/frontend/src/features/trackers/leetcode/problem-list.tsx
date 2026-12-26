import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ExternalLinkIcon } from "@/components/ui/icons"
import { openConfirmedLink } from "@/features/external-links/open-confirmed-link"
import { intl } from "@/i18n/intl"
import { formatDay } from "../india-time"
import type { QueuedProblem } from "../tracker-readings"
import { overdueDays, problemUrl } from "./review-queue"

export function ProblemList({
  label,
  problems,
  today,
}: {
  label: string
  problems: QueuedProblem[]
  today: string
}) {
  return (
    <ol aria-label={label} className="divide-y">
      {problems.map((problem) => (
        <li
          key={problem.slug}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 first:pt-0 last:pb-0"
        >
          <div className="min-w-0 flex-1 basis-40">
            <p className="text-sm font-medium break-words">{problem.title}</p>
            <p className="text-xs text-muted-foreground">
              {intl.formatMessage(
                {
                  id: "trackers_reviews_date_label",
                  defaultMessage: "Due {date}",
                },
                { date: formatDay(problem.dueDate) }
              )}
            </p>
          </div>
          <DueBadge days={overdueDays(problem, today)} />
          <Button
            variant="outline"
            size="sm"
            aria-label={intl.formatMessage(
              {
                id: "trackers_reviews_open_aria",
                defaultMessage: "Open {title} on LeetCode",
              },
              { title: problem.title }
            )}
            onClick={() => openConfirmedLink(problemUrl(problem.slug))}
          >
            {intl.formatMessage({
              id: "trackers_reviews_open_button",
              defaultMessage: "Open",
            })}
            <ExternalLinkIcon data-icon="inline-end" />
          </Button>
        </li>
      ))}
    </ol>
  )
}

function DueBadge({ days }: { days: number }) {
  return days > 0 ? (
    <Badge variant="warning">
      {intl.formatMessage(
        {
          id: "trackers_reviews_overdue_label",
          defaultMessage:
            "{days, plural, one {# day overdue} other {# days overdue}}",
        },
        { days }
      )}
    </Badge>
  ) : (
    <Badge variant="secondary">
      {intl.formatMessage({
        id: "trackers_reviews_today_label",
        defaultMessage: "Due today",
      })}
    </Badge>
  )
}
