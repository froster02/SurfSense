import {
  SunIcon,
  Dumbbell01Icon,
  LayoutGridIcon,
  NotebookTextIcon,
  PulseRectangle01Icon,
  SourceCodeIcon,
  Wallet01Icon,
} from "@/components/ui/icons"
import { intl } from "@/i18n/intl"

/** The owner's apps, by their own names, which connections and links use. */
export const trackerSources = [
  { id: "study", title: "Study Sprint" },
  { id: "leetcode", title: "LeetcodeAgain" },
  { id: "health", title: "Sentry Health" },
  { id: "expenses", title: "Expense Filer" },
] as const

export type TrackerSource = (typeof trackerSources)[number]

export function sourceTitle(id: TrackerSource["id"]): string {
  return trackerSources.find((source) => source.id === id)?.title ?? id
}

// Gym is a page over the Health source: one connection, one read.
export const trackerPages = [
  "overview",
  "today",
  "study",
  "leetcode",
  "health",
  "gym",
  "expenses",
] as const
export type TrackerView = (typeof trackerPages)[number]

/** Whether a page shows a source's data, and so reads that source. */
export function pageShows(view: TrackerView, source: TrackerSource["id"]) {
  return (
    view === "overview" ||
    view === source ||
    (view === "gym" && source === "health")
  )
}

/** Icon and accent, written out so Tailwind finds each class. */
export const trackerLook = {
  today: { icon: SunIcon, ink: "text-tracker-study", fill: "" },
  overview: { icon: LayoutGridIcon, ink: "text-muted-foreground", fill: "" },
  study: {
    icon: NotebookTextIcon,
    ink: "text-tracker-study",
    fill: "bg-tracker-study",
  },
  leetcode: {
    icon: SourceCodeIcon,
    ink: "text-tracker-leetcode",
    fill: "bg-tracker-leetcode",
  },
  health: {
    icon: PulseRectangle01Icon,
    ink: "text-tracker-health",
    fill: "bg-tracker-health",
  },
  gym: {
    icon: Dumbbell01Icon,
    ink: "text-tracker-gym",
    fill: "bg-tracker-gym",
  },
  expenses: {
    icon: Wallet01Icon,
    ink: "text-tracker-expenses",
    fill: "bg-tracker-expenses",
  },
} as const satisfies Record<TrackerView, unknown>

export function trackerPageTitle(view: TrackerView): string {
  switch (view) {
    case "study":
      return "Study Sprint"
    case "leetcode":
      return "LeetCode"
    case "today":
      return intl.formatMessage({ id: "personal_intelligence_today_title", defaultMessage: "Today" })
    case "overview":
      return intl.formatMessage({
        id: "trackers_nav_overview_label",
        defaultMessage: "Overview",
      })
    case "health":
      return intl.formatMessage({
        id: "trackers_nav_health_label",
        defaultMessage: "Health & Sleep",
      })
    case "gym":
      return intl.formatMessage({
        id: "trackers_nav_gym_label",
        defaultMessage: "Gym",
      })
    case "expenses":
      return intl.formatMessage({
        id: "trackers_nav_expenses_label",
        defaultMessage: "Expenses",
      })
  }
}
