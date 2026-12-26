import { intl } from "@/i18n/intl"

/** The source's own word when it is not one of the usual three. */
export function difficultyLabel(difficulty: string): string {
  switch (difficulty) {
    case "Easy":
      return intl.formatMessage({
        id: "trackers_study_easy_label",
        defaultMessage: "Easy",
      })
    case "Medium":
      return intl.formatMessage({
        id: "trackers_study_medium_label",
        defaultMessage: "Medium",
      })
    case "Hard":
      return intl.formatMessage({
        id: "trackers_study_hard_label",
        defaultMessage: "Hard",
      })
    default:
      return difficulty
  }
}

export function mustDoLabel(): string {
  return intl.formatMessage({
    id: "trackers_study_must_label",
    defaultMessage: "Must do",
  })
}
