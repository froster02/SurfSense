import { intl } from "@/i18n/intl"
import { BarRows } from "../charts/bar-rows"
import { formatDate, formatMonth, indiaDay } from "../india-time"
import { MetricList, Unknown, type Metric } from "../metric-list"
import { Panel } from "../panel"
import type { Reading } from "../tracker-readings"
import { Amount } from "./amount"
import { CategoryBars } from "./category-bars"
import { DailySpending } from "./daily-spending"
import { MonthBars } from "./month-bars"
import {
  categoryShares,
  daysOfMonth,
  fullMonthChange,
  monthsBack,
  weeksOfMonth,
} from "./spending"

export function ExpensesPage({
  reading,
  hidden,
}: {
  reading: Reading<"expenses">
  hidden: boolean
}) {
  const { spent, purchases, categories, daily, weekly, monthly } =
    reading.values
  const today = indiaDay(reading.updated)
  const dayOfMonth = Number(today.slice(8))
  const shares = categories ? categoryShares(categories) : []
  const months = monthly ? monthsBack(monthly, today) : []
  const change = fullMonthChange(months)
  const unknown = (
    <Unknown
      label={intl.formatMessage({
        id: "trackers_expenses_none_label",
        defaultMessage: "No purchases recorded",
      })}
    />
  )
  const metrics: Metric[] = [
    {
      label: intl.formatMessage(
        {
          id: "trackers_expenses_month_label",
          defaultMessage: "Spent in {month} so far",
        },
        { month: formatMonth(today.slice(0, 7)) }
      ),
      value:
        spent === null ? unknown : <Amount paise={spent} hidden={hidden} />,
    },
    {
      label: intl.formatMessage({
        id: "trackers_expenses_count_label",
        defaultMessage: "Purchases",
      }),
      value: purchases === null ? unknown : intl.formatNumber(purchases),
    },
  ]
  if (spent !== null && purchases)
    metrics.push({
      label: intl.formatMessage({
        id: "trackers_expenses_purchase_average_label",
        defaultMessage: "Average purchase",
      }),
      value: <Amount paise={spent / purchases} hidden={hidden} />,
    })
  if (spent !== null)
    metrics.push({
      label: intl.formatMessage({
        id: "trackers_expenses_day_average_label",
        defaultMessage: "Average per day",
      }),
      value: <Amount paise={spent / dayOfMonth} hidden={hidden} />,
      note: intl.formatMessage(
        {
          id: "trackers_expenses_day_average_body",
          defaultMessage:
            "over {count, plural, one {# calendar day} other {all # calendar days}} so far",
        },
        { count: dayOfMonth }
      ),
    })
  if (shares[0]?.paise)
    metrics.push({
      label: intl.formatMessage({
        id: "trackers_expenses_largest_label",
        defaultMessage: "Largest category",
      }),
      value: shares[0].label,
      note: intl.formatNumber(shares[0].share, { style: "percent" }),
    })
  return (
    <>
      <Panel
        title={intl.formatMessage({
          id: "trackers_expenses_summary_title",
          defaultMessage: "This month",
        })}
      >
        <MetricList lead metrics={metrics} />
      </Panel>
      {daily ? (
        <Panel
          title={intl.formatMessage({
            id: "trackers_expenses_days_title",
            defaultMessage: "Day by day",
          })}
        >
          <DailySpending days={daysOfMonth(daily, today)} hidden={hidden} />
        </Panel>
      ) : null}
      <div className="grid items-start gap-4 @4xl:grid-cols-2">
        {categories ? (
          <Panel
            title={intl.formatMessage({
              id: "trackers_expenses_categories_title",
              defaultMessage: "By category",
            })}
          >
            {shares.length > 0 ? (
              <CategoryBars shares={shares} hidden={hidden} />
            ) : (
              <p className="text-sm text-muted-foreground">
                {intl.formatMessage({
                  id: "trackers_expenses_days_empty",
                  defaultMessage: "No spending recorded this month yet.",
                })}
              </p>
            )}
          </Panel>
        ) : null}
        <div className="grid gap-4">
          {weekly ? (
            <Panel
              title={intl.formatMessage({
                id: "trackers_expenses_weeks_title",
                defaultMessage: "Weeks of this month",
              })}
            >
              <BarRows
                label={intl.formatMessage({
                  id: "trackers_expenses_weeks_title",
                  defaultMessage: "Weeks of this month",
                })}
                fill="bg-tracker-expenses"
                rows={weeksOfMonth(weekly, today).map((week) => ({
                  key: week.from,
                  label: `${formatDate(week.from)} – ${formatDate(week.to)}`,
                  note:
                    week.days < 7
                      ? intl.formatMessage(
                          {
                            id: "trackers_expenses_partial_label",
                            defaultMessage:
                              "{count, plural, one {# day} other {# days}} only",
                          },
                          { count: week.days }
                        )
                      : undefined,
                  value:
                    week.paise === null ? (
                      <span className="text-muted-foreground">
                        {intl.formatMessage({
                          id: "trackers_expenses_none_label",
                          defaultMessage: "No purchases recorded",
                        })}
                      </span>
                    ) : (
                      <Amount paise={week.paise} hidden={hidden} />
                    ),
                  size: week.paise,
                  partial: week.days < 7,
                }))}
              />
            </Panel>
          ) : null}
          {monthly ? (
            <Panel
              title={intl.formatMessage({
                id: "trackers_expenses_months_title",
                defaultMessage: "Six months",
              })}
            >
              <MonthBars months={months} hidden={hidden} />
              {change ? (
                <p className="text-xs text-muted-foreground">
                  {intl.formatMessage(
                    {
                      id: "trackers_expenses_change_body",
                      defaultMessage:
                        "{month} was {change} against {before}. The running month is not compared.",
                    },
                    {
                      month: formatMonth(change.month),
                      before: formatMonth(change.before),
                      change: intl.formatNumber(change.ratio, {
                        style: "percent",
                        signDisplay: "exceptZero",
                      }),
                    }
                  )}
                </p>
              ) : null}
            </Panel>
          ) : null}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        {intl.formatMessage({
          id: "trackers_expenses_source_body",
          defaultMessage:
            "Totals and categories come from Expense Filer. Single purchases stay there.",
        })}
      </p>
    </>
  )
}
