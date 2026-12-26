import {
  Cards01Icon,
  ChartHistogramIcon,
  ClockIcon,
  NotebookTextIcon,
} from "@/components/ui/icons"
import { intl } from "@/i18n/intl"

export const trackerSources = [
  { id: "study", title: "Study Sprint", icon: NotebookTextIcon },
  { id: "leetcode", title: "LeetcodeAgain", icon: ChartHistogramIcon },
  { id: "health", title: "Sentry Health", icon: ClockIcon },
  { id: "expenses", title: "Expense Filer", icon: Cards01Icon },
] as const

export type TrackerSource = (typeof trackerSources)[number]

// Gym is a page over the Health source: one connection, one read.
export const trackerPages = [
  "overview",
  "study",
  "leetcode",
  "health",
  "gym",
  "expenses",
] as const
export type TrackerView = (typeof trackerPages)[number]

/** Whether a page shows a source's card, and so reads that source. */
export function pageShows(view: TrackerView, source: TrackerSource["id"]) {
  return (
    view === "overview" ||
    view === source ||
    (view === "gym" && source === "health")
  )
}

export function trackerPageTitle(view: TrackerView): string {
  const source = trackerSources.find((s) => s.id === view)
  if (source) return source.title
  if (view === "gym")
    return intl.formatMessage({
      id: "trackers_nav_gym_label",
      defaultMessage: "Gym",
    })
  return intl.formatMessage({
    id: "trackers_nav_overview_label",
    defaultMessage: "Overview",
  })
}

export function trackerMeasures(id: TrackerSource["id"]) {
  switch (id) {
    case "study":
      return [
        [
          "completed",
          intl.formatMessage({
            id: "trackers_study_completed_label",
            defaultMessage: "Dossier items completed",
          }),
        ],
      ]
    case "leetcode":
      return [
        [
          "due",
          intl.formatMessage({
            id: "trackers_reviews_due_label",
            defaultMessage: "Due today or overdue",
          }),
        ],
        [
          "mastered",
          intl.formatMessage({
            id: "trackers_reviews_mastered_label",
            defaultMessage: "Mastered",
          }),
        ],
        [
          "reviews",
          intl.formatMessage({
            id: "trackers_reviews_total_label",
            defaultMessage: "Tracked",
          }),
        ],
      ]
    case "health":
      return [
        [
          "steps",
          intl.formatMessage({
            id: "trackers_health_steps_label",
            defaultMessage: "Steps today",
          }),
        ],
        [
          "minutes",
          intl.formatMessage({
            id: "trackers_health_duration_label",
            defaultMessage: "Gym minutes this week",
          }),
        ],
        [
          "sessions",
          intl.formatMessage({
            id: "trackers_health_sessions_label",
            defaultMessage: "Sessions",
          }),
        ],
      ]
    case "expenses":
      return [
        [
          "spent",
          intl.formatMessage({
            id: "trackers_expenses_month_label",
            defaultMessage: "Spent this month",
          }),
        ],
        [
          "purchases",
          intl.formatMessage({
            id: "trackers_expenses_count_label",
            defaultMessage: "Counted debits",
          }),
        ],
      ]
  }
}
