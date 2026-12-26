import { useId, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { intl } from "@/i18n/intl"
import { DaySlider } from "../charts/day-slider"
import { formatDay } from "../india-time"
import { Amount } from "./amount"
import { amountText } from "./amount-text"
import { highestDay, type SpendingDay } from "./spending"

/** The month so far, day by day, with the same numbers as a table. */
export function DailySpending({
  days,
  hidden,
}: {
  days: SpendingDay[]
  hidden: boolean
}) {
  const [listed, setListed] = useState(false)
  const id = useId()
  const highest = highestDay(days)
  if (!highest)
    return (
      <p className="text-sm text-muted-foreground">
        {intl.formatMessage({
          id: "trackers_expenses_days_empty",
          defaultMessage: "No spending recorded this month yet.",
        })}
      </p>
    )
  return (
    <div className="grid gap-4">
      <DaySlider
        label={intl.formatMessage({
          id: "trackers_expenses_days_aria",
          defaultMessage: "Spending by day",
        })}
        fill="bg-tracker-expenses"
        start={days.findIndex(({ day }) => day === highest.day)}
        days={days.map(({ day, paise }) => ({
          key: day,
          value: paise,
          text: `${formatDay(day)} · ${
            paise === null
              ? intl.formatMessage({
                  id: "trackers_expenses_none_label",
                  defaultMessage: "No purchases recorded",
                })
              : amountText(paise, hidden)
          }`,
        }))}
      />
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-xs text-muted-foreground">
          {intl.formatMessage(
            {
              id: "trackers_expenses_highest_body",
              defaultMessage: "Highest day: {date}, {amount}.",
            },
            {
              date: formatDay(highest.day),
              amount: amountText(highest.paise, hidden),
            }
          )}
        </p>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          aria-expanded={listed}
          aria-controls={id}
          onClick={() => setListed(!listed)}
        >
          {listed
            ? intl.formatMessage({
                id: "trackers_expenses_table_hide_button",
                defaultMessage: "Hide table",
              })
            : intl.formatMessage({
                id: "trackers_expenses_table_show_button",
                defaultMessage: "Show as table",
              })}
        </Button>
      </div>
      <div id={id} hidden={!listed}>
        {listed ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">
                  {intl.formatMessage({
                    id: "trackers_health_day_label",
                    defaultMessage: "Day",
                  })}
                </TableHead>
                <TableHead scope="col" className="text-right">
                  {intl.formatMessage({
                    id: "trackers_expenses_spent_label",
                    defaultMessage: "Spent",
                  })}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {days.map(({ day, paise }) =>
                paise === null ? null : (
                  <TableRow key={day}>
                    <TableHead scope="row" className="font-normal">
                      {formatDay(day)}
                    </TableHead>
                    <TableCell className="text-right tabular-nums">
                      <Amount paise={paise} hidden={hidden} />
                    </TableCell>
                  </TableRow>
                )
              )}
            </TableBody>
          </Table>
        ) : null}
      </div>
    </div>
  )
}
