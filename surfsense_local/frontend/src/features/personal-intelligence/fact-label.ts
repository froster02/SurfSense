import { intl } from "@/i18n/intl"

const LABELS = {
  study_completed: () =>
    intl.formatMessage({
      id: "personal_intelligence_study_completed_label",
      defaultMessage: "Questions completed",
    }),
  study_total: () =>
    intl.formatMessage({
      id: "personal_intelligence_study_total_label",
      defaultMessage: "Questions in all",
    }),
  study_remaining: () =>
    intl.formatMessage({
      id: "personal_intelligence_study_remaining_label",
      defaultMessage: "Remaining",
    }),
  study_percent: () =>
    intl.formatMessage({
      id: "personal_intelligence_study_percent_label",
      defaultMessage: "Progress",
    }),
  study_must_do_left: () =>
    intl.formatMessage({
      id: "personal_intelligence_study_must_label",
      defaultMessage: "Must-do left",
    }),
  study_topics: () =>
    intl.formatMessage({
      id: "personal_intelligence_study_topics_label",
      defaultMessage: "Topics",
    }),
  study_next: () =>
    intl.formatMessage({
      id: "personal_intelligence_study_next_label",
      defaultMessage: "Next question",
    }),
  reviews_total: () =>
    intl.formatMessage({
      id: "personal_intelligence_reviews_total_label",
      defaultMessage: "Tracked",
    }),
  reviews_mastered: () =>
    intl.formatMessage({
      id: "personal_intelligence_reviews_mastered_label",
      defaultMessage: "Mastered",
    }),
  reviews_due: () =>
    intl.formatMessage({
      id: "personal_intelligence_reviews_due_label",
      defaultMessage: "Due now",
    }),
  reviews_overdue: () =>
    intl.formatMessage({
      id: "personal_intelligence_reviews_overdue_label",
      defaultMessage: "Overdue",
    }),
  reviews_oldest_due: () =>
    intl.formatMessage({
      id: "personal_intelligence_reviews_oldest_label",
      defaultMessage: "Due the longest",
    }),
  reviews_queue: () =>
    intl.formatMessage({
      id: "personal_intelligence_reviews_queue_label",
      defaultMessage: "Revision queue",
    }),
  sleep_last_night: () =>
    intl.formatMessage({
      id: "personal_intelligence_sleep_night_label",
      defaultMessage: "Last night’s sleep",
    }),
  sleep_latest: () =>
    intl.formatMessage({
      id: "personal_intelligence_sleep_latest_label",
      defaultMessage: "Latest measured sleep",
    }),
  sleep_average: () =>
    intl.formatMessage({
      id: "personal_intelligence_sleep_average_label",
      defaultMessage: "Average sleep",
    }),
  sleep_nights: () =>
    intl.formatMessage({
      id: "personal_intelligence_sleep_nights_label",
      defaultMessage: "Nights measured",
    }),
  steps_today: () =>
    intl.formatMessage({
      id: "personal_intelligence_steps_today_label",
      defaultMessage: "Steps today",
    }),
  steps_average: () =>
    intl.formatMessage({
      id: "personal_intelligence_steps_average_label",
      defaultMessage: "Average steps",
    }),
  steps_days: () =>
    intl.formatMessage({
      id: "personal_intelligence_steps_days_label",
      defaultMessage: "Days with steps",
    }),
  gym_sessions: () =>
    intl.formatMessage({
      id: "personal_intelligence_gym_sessions_label",
      defaultMessage: "Workouts",
    }),
  gym_minutes: () =>
    intl.formatMessage({
      id: "personal_intelligence_gym_time_label",
      defaultMessage: "Workout time",
    }),
  gym_days: () =>
    intl.formatMessage({
      id: "personal_intelligence_gym_days_label",
      defaultMessage: "Active days",
    }),
  gym_last_day: () =>
    intl.formatMessage({
      id: "personal_intelligence_gym_latest_label",
      defaultMessage: "Latest workout",
    }),
  gym_types: () =>
    intl.formatMessage({
      id: "personal_intelligence_gym_types_label",
      defaultMessage: "Workouts by type",
    }),
  spent_month: () =>
    intl.formatMessage({
      id: "personal_intelligence_spent_month_label",
      defaultMessage: "Spent",
    }),
  purchases_month: () =>
    intl.formatMessage({
      id: "personal_intelligence_purchases_label",
      defaultMessage: "Purchases",
    }),
  spent_categories: () =>
    intl.formatMessage({
      id: "personal_intelligence_spent_categories_label",
      defaultMessage: "By category",
    }),
  spent_top_category: () =>
    intl.formatMessage({
      id: "personal_intelligence_spent_largest_label",
      defaultMessage: "Largest category",
    }),
  spent_history: () =>
    intl.formatMessage({
      id: "personal_intelligence_spent_history_label",
      defaultMessage: "Spent by month",
    }),
  spent_change: () =>
    intl.formatMessage({
      id: "personal_intelligence_spent_change_label",
      defaultMessage: "Last full month against the one before",
    }),
}

export type Metric = keyof typeof LABELS

export function factLabel(metric: Metric): string {
  return LABELS[metric]()
}
