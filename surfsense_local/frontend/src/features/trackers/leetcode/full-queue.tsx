import { useId } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { intl } from "@/i18n/intl"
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
  const search = intl.formatMessage({
    id: "trackers_reviews_search_label",
    defaultMessage: "Search problems",
  })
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
        <div
          role="search"
          className="grid gap-2 @lg:grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))_auto]"
        >
          <Input
            type="search"
            aria-label={search}
            placeholder={search}
            value={view.query}
            onChange={(event) => set({ query: event.target.value })}
          />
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
          {changed ? (
            <Button
              variant="ghost"
              onClick={() => onView({ ...FOLDED_QUEUE, open })}
            >
              {intl.formatMessage({
                id: "trackers_filter_clear_button",
                defaultMessage: "Clear filters",
              })}
            </Button>
          ) : null}
        </div>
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
          <p role="status" className="text-sm text-muted-foreground">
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
