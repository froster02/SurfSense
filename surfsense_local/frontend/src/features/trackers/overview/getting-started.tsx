import { Button } from "@/components/ui/button"
import { intl } from "@/i18n/intl"
import { cn } from "@/lib/utils"
import { Panel } from "../panel"
import {
  sourceTitle,
  trackerLook,
  trackerSources,
  type TrackerSource,
  type TrackerView,
} from "../tracker-sources"

function brings(id: TrackerSource["id"]): string {
  switch (id) {
    case "study":
      return intl.formatMessage({
        id: "trackers_start_study_body",
        defaultMessage:
          "Interview questions by topic, and which one comes next.",
      })
    case "leetcode":
      return intl.formatMessage({
        id: "trackers_start_leetcode_body",
        defaultMessage: "Problems due for review, most overdue first.",
      })
    case "health":
      return intl.formatMessage({
        id: "trackers_start_health_body",
        defaultMessage: "Sleep, steps and this week’s gym sessions.",
      })
    case "expenses":
      return intl.formatMessage({
        id: "trackers_start_expenses_body",
        defaultMessage: "This month’s spending by day, week and category.",
      })
  }
}

/** The overview before any source is connected. */
export function GettingStarted({
  onOpen,
}: {
  onOpen: (view: TrackerView) => void
}) {
  return (
    <Panel
      title={intl.formatMessage({
        id: "trackers_start_section_title",
        defaultMessage: "Connect your trackers",
      })}
    >
      <p className="max-w-prose text-sm text-muted-foreground">
        {intl.formatMessage({
          id: "trackers_start_intro_body",
          defaultMessage:
            "See the four apps you already use in one place. Start with any of them. Your sign-in stays on this SurfSense, and tracker data stays out of chat.",
        })}
      </p>
      <ul className="divide-y">
        {trackerSources.map(({ id }) => {
          const look = trackerLook[id]
          return (
            <li
              key={id}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 last:pb-0"
            >
              <look.icon className={cn("size-5 shrink-0", look.ink)} />
              <div className="min-w-0 flex-1 basis-48">
                <p className="text-sm font-medium">{sourceTitle(id)}</p>
                <p className="text-xs text-muted-foreground">{brings(id)}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                aria-label={intl.formatMessage(
                  {
                    id: "trackers_account_setup_aria",
                    defaultMessage: "Set up {title}",
                  },
                  { title: sourceTitle(id) }
                )}
                onClick={() => onOpen(id)}
              >
                {intl.formatMessage({
                  id: "trackers_account_setup_button",
                  defaultMessage: "Set up",
                })}
              </Button>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
