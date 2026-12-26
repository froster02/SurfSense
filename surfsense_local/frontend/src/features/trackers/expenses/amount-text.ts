import { intl } from "@/i18n/intl"
import { formatPaise } from "./money"

/** For names a screen reader speaks, where dots would be noise. */
export function amountText(paise: number, hidden: boolean): string {
  return hidden
    ? intl.formatMessage({
        id: "trackers_expenses_hidden_label",
        defaultMessage: "Amount hidden",
      })
    : formatPaise(paise)
}
