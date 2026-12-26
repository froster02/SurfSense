import { intl } from "@/i18n/intl"
import { BarRows } from "../charts/bar-rows"
import { formatMonth } from "../india-time"
import { Amount } from "./amount"
import type { SpendingMonth } from "./spending"

export function MonthBars({
  months,
  hidden,
}: {
  months: SpendingMonth[]
  hidden: boolean
}) {
  return (
    <BarRows
      label={intl.formatMessage({
        id: "trackers_expenses_months_title",
        defaultMessage: "Six months",
      })}
      fill="bg-tracker-expenses"
      rows={months.map(({ month, paise, current }) => ({
        key: month,
        label: formatMonth(month),
        note: current
          ? intl.formatMessage({
              id: "trackers_expenses_month_to_date_label",
              defaultMessage: "month to date",
            })
          : undefined,
        value:
          paise === null ? (
            <span className="text-muted-foreground">
              {intl.formatMessage({
                id: "trackers_expenses_none_label",
                defaultMessage: "No purchases recorded",
              })}
            </span>
          ) : (
            <Amount paise={paise} hidden={hidden} />
          ),
        size: paise,
        partial: current,
      }))}
    />
  )
}
