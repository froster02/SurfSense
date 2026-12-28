import type { Json } from "@/features/offline/sync/operation"
import { intl } from "@/i18n/intl"

import { formatDuration } from "../../duration"

const STATUS = [
  () =>
    intl.formatMessage({
      id: "trackers_study_status_learning_label",
      defaultMessage: "Learning",
    }),
  () =>
    intl.formatMessage({
      id: "trackers_study_status_mastered_label",
      defaultMessage: "Mastered",
    }),
  () =>
    intl.formatMessage({
      id: "trackers_study_status_revise_label",
      defaultMessage: "To revise",
    }),
]
const RATING = [
  () =>
    intl.formatMessage({
      id: "trackers_study_rating_weak_label",
      defaultMessage: "Rated weak",
    }),
  () =>
    intl.formatMessage({
      id: "trackers_study_rating_okay_label",
      defaultMessage: "Rated okay",
    }),
  () =>
    intl.formatMessage({
      id: "trackers_study_rating_strong_label",
      defaultMessage: "Rated strong",
    }),
]

/** What was answered beside the tick, in words. Null for one that says nothing. */
export function answerText(kind: string, value: Json): string | null {
  if (!value) return null
  switch (kind) {
    case "status":
      return STATUS[Number(value) - 1]?.() ?? null
    case "rating":
      return RATING[Number(value) - 1]?.() ?? null
    case "star":
      return intl.formatMessage({
        id: "trackers_study_star_label",
        defaultMessage: "Starred",
      })
    case "minutes":
      return intl.formatMessage(
        {
          id: "trackers_study_spent_label",
          defaultMessage: "{duration} spent",
        },
        { duration: formatDuration(Number(value)) }
      )
    case "score":
      return intl.formatMessage(
        { id: "trackers_study_score_label", defaultMessage: "Score {score}" },
        { score: String(value) }
      )
    case "problem":
      return intl.formatMessage(
        {
          id: "trackers_study_problem_label",
          defaultMessage: "Problem: {name}",
        },
        { name: String(value) }
      )
    default:
      return null
  }
}
