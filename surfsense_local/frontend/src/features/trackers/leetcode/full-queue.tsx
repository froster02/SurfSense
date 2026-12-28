import { useId } from "react"
import { Button } from "@/components/ui/button"
import { Select } from "@/components/ui/select"
import { intl } from "@/i18n/intl"
import { FilterBar } from "../filter-bar"
import type { QueuedProblem } from "../tracker-readings"
import { ProblemList } from "./problem-list"
import {
  arrangeQueue,
  FOLDED_QUEUE,
  type QueuePanel,
  type QueueView,
} from "./review-queue"

/** Everything due, folded away until asked for. */
export function FullQueue({
  queue,
  today,
  view,
  onView,
}: {
  queue: QueuedProblem[]
  today: string
  view: QueuePanel
  onView: (view: QueuePanel) => void
}) {
  const { open } = view
  const id = useId()
  const set = (change: Partial<QueuePanel>) => onView({ ...view, ...change })
  const changed =
    view.query !== "" ||
    view.due !== FOLDED_QUEUE.due ||
    view.sort !== FOLDED_QUEUE.sort
  const rows = arrangeQueue(queue, view, today)
  return (
    <>
      <Button
        variant="outline"
        className="self-start"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => set({ open: !open })}
      >
        {open
          ? intl.formatMessage({
              id: "trackers_reviews_hide_button",
              defaultMessage: "Hide queue",
            })
          : intl.formatMessage(
              {
                id: "trackers_reviews_show_button",
                defaultMessage:
                  "{count, plural, one {Show # problem} other {Show all # problems}}",
              },
              { count: queue.length }
            )}
      </Button>
      <div id={id} hidden={!open} className="grid gap-4 [&[hidden]]:hidden">
        <FilterBar
          label={intl.formatMessage({
            id: "trackers_reviews_search_label",
            defaultMessage: "Search problems",
          })}
          query={view.query}
          onQuery={(query) => set({ query })}
          filtering={changed}
          onClear={() => onView({ ...FOLDED_QUEUE, open })}
          status={intl.formatMessage(
            {
              id: "trackers_reviews_matches_status",
              defaultMessage:
                "{count, plural, one {# problem} other {# problems}}",
            },
            { count: rows.length }
          )}
          className="@lg:grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))]"
        >
          <Select
            aria-label={intl.formatMessage({
              id: "trackers_reviews_filter_label",
              defaultMessage: "Due",
            })}
            value={view.due}
            onChange={(event) =>
              set({ due: event.target.value as QueueView["due"] })
            }
          >
            <option value="all">
              {intl.formatMessage({
                id: "trackers_reviews_all_label",
                defaultMessage: "Overdue and today",
              })}
            </option>
            <option value="overdue">
              {intl.formatMessage({
                id: "trackers_reviews_late_label",
                defaultMessage: "Overdue",
              })}
            </option>
            <option value="today">
              {intl.formatMessage({
                id: "trackers_reviews_today_label",
                defaultMessage: "Due today",
              })}
            </option>
          </Select>
          <Select
            aria-label={intl.formatMessage({
              id: "trackers_reviews_sort_label",
              defaultMessage: "Sort",
            })}
            value={view.sort}
            onChange={(event) =>
              set({ sort: event.target.value as QueueView["sort"] })
            }
          >
            <option value="due">
              {intl.formatMessage({
                id: "trackers_reviews_sort_due_label",
                defaultMessage: "Most overdue first",
              })}
            </option>
            <option value="title">
              {intl.formatMessage({
                id: "trackers_reviews_sort_title_label",
                defaultMessage: "Name",
              })}
            </option>
          </Select>
        </FilterBar>
        {rows.length > 0 ? (
          <ProblemList
            label={intl.formatMessage({
              id: "trackers_reviews_queue_title",
              defaultMessage: "Revision queue",
            })}
            problems={rows}
            today={today}
          />
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {intl.formatMessage({
              id: "trackers_reviews_filter_empty",
              defaultMessage: "No problem matches these filters.",
            })}
          </p>
        )}
      </div>
    </>
  )
}
