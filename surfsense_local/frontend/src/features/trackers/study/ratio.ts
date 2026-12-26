import { intl } from "@/i18n/intl"

export function ofTotal(done: number, total: number): string {
  return intl.formatMessage(
    {
      id: "trackers_study_ratio_label",
      defaultMessage: "{done, number} of {total, number}",
    },
    { done, total }
  )
}
