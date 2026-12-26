import { Button } from "@/components/ui/button"
import { intl } from "@/i18n/intl"
import { cn } from "@/lib/utils"
import { formatDuration } from "../duration"
import { sessionCount } from "../gym/workout-type"
import { formatDay } from "../india-time"
import {
  sourceTitle,
  trackerLook,
  trackerPageTitle,
  type TrackerView,
} from "../tracker-sources"
import type { Priority } from "./priorities"

type Row = { view: TrackerView; title: string; reason: string; action: string }

/** What to do next, each with the fact behind it and the page to do it on. */
export function PriorityList({
  priorities,
  onOpen,
}: {
  priorities: Priority[]
  onOpen: (view: TrackerView) => void
}) {
  if (priorities.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        {intl.formatMessage({
          id: "trackers_priorities_list_empty",
          defaultMessage: "Nothing needs you in the connected trackers.",
        })}
      </p>
    )
  return (
    <ol className="divide-y">
      {priorities.map((priority) => {
        const { view, title, reason, action } = describe(priority)
        const look = trackerLook[view]
        return (
          <li
            key={title}
            className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0"
          >
            <look.icon className={cn("size-5 shrink-0", look.ink)} />
            <div className="min-w-0 flex-1 basis-48">
              <p className="text-sm font-medium break-words">{title}</p>
              <p className="text-xs break-words text-muted-foreground">
                {reason}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => onOpen(view)}>
              {action}
            </Button>
          </li>
        )
      })}
    </ol>
  )
}

function describe(priority: Priority): Row {
  switch (priority.kind) {
    case "reconnect":
      return {
        view: priority.source,
        title: intl.formatMessage(
          {
            id: "trackers_priorities_reconnect_title",
            defaultMessage: "Reconnect {title}",
          },
          { title: sourceTitle(priority.source) }
        ),
        reason: intl.formatMessage({
          id: "trackers_priorities_reconnect_body",
          defaultMessage: "The saved sign-in is no longer accepted.",
        }),
        action: intl.formatMessage({
          id: "trackers_account_reconnect_button",
          defaultMessage: "Reconnect",
        }),
      }
    case "reviews": {
      const facts = [
        priority.overdue
          ? intl.formatMessage(
              {
                id: "trackers_reviews_late_status",
                defaultMessage: "{count, number} overdue",
              },
              { count: priority.overdue }
            )
          : null,
        priority.next
          ? intl.formatMessage(
              {
                id: "trackers_priorities_reviews_body",
                defaultMessage: "Start with {title}",
              },
              { title: priority.next }
            )
          : null,
      ].filter((fact) => fact !== null)
      return {
        view: "leetcode",
        title: intl.formatMessage(
          {
            id: "trackers_priorities_reviews_title",
            defaultMessage:
              "Review {due, plural, one {# LeetCode problem} other {# LeetCode problems}}",
          },
          { due: priority.due }
        ),
        reason: facts.join(" · ") || trackerPageTitle("leetcode"),
        action: intl.formatMessage({
          id: "trackers_priorities_reviews_button",
          defaultMessage: "Review",
        }),
      }
    }
    case "study":
      return {
        view: "study",
        title: intl.formatMessage(
          {
            id: "trackers_priorities_study_title",
            defaultMessage: "Study: {title}",
          },
          { title: priority.title }
        ),
        reason: priority.mustDo
          ? intl.formatMessage(
              {
                id: "trackers_priorities_must_body",
                defaultMessage: "Next must-do question in {topic}",
              },
              { topic: priority.topic }
            )
          : intl.formatMessage(
              {
                id: "trackers_priorities_study_body",
                defaultMessage: "Next question in {topic}",
              },
              { topic: priority.topic }
            ),
        action: intl.formatMessage({
          id: "trackers_priorities_study_button",
          defaultMessage: "Continue",
        }),
      }
    case "gym":
      return {
        view: "gym",
        title: intl.formatMessage({
          id: "trackers_priorities_gym_title",
          defaultMessage: "Log a workout if you trained today",
        }),
        reason: intl.formatMessage(
          {
            id: "trackers_priorities_gym_body",
            defaultMessage: "None recorded today · {sessions} this week",
          },
          { sessions: sessionCount(priority.sessions) }
        ),
        action: intl.formatMessage({
          id: "trackers_priorities_gym_button",
          defaultMessage: "Log",
        }),
      }
    case "sleep":
      return {
        view: "health",
        title: intl.formatMessage({
          id: "trackers_priorities_sleep_title",
          defaultMessage: "Check your latest sleep",
        }),
        reason: `${formatDuration(priority.minutes)} · ${formatDay(priority.day)}`,
        action: intl.formatMessage({
          id: "trackers_priorities_view_button",
          defaultMessage: "View",
        }),
      }
    case "spending":
      return {
        view: "expenses",
        title: intl.formatMessage({
          id: "trackers_priorities_spending_title",
          defaultMessage: "Look over this month’s spending",
        }),
        reason: intl.formatMessage(
          {
            id: "trackers_expenses_purchases_label",
            defaultMessage:
              "{count, plural, one {# purchase} other {# purchases}}",
          },
          { count: priority.purchases }
        ),
        action: intl.formatMessage({
          id: "trackers_priorities_view_button",
          defaultMessage: "View",
        }),
      }
  }
}
