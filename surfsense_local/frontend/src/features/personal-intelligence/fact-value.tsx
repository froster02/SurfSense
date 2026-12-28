import type { ReactNode } from "react"

import { formatDuration } from "@/features/trackers/duration"
import { Amount } from "@/features/trackers/expenses/amount"
import {
  sessionCount,
  workoutLabel,
} from "@/features/trackers/gym/workout-type"
import {
  correctedLabel,
  noDataLabel,
  sleepText,
} from "@/features/trackers/health/sleep-text"
import { formatDay, formatMonth } from "@/features/trackers/india-time"
import { Unknown } from "@/features/trackers/metric-list"
import { ofTotal } from "@/features/trackers/study/ratio"
import { intl } from "@/i18n/intl"

import type { Fact, FactItem } from "./api"

/** A fact as its tracker's own page would write it. */
export function FactValue({
  fact: { metric, value, unit, quality },
  hidden,
}: {
  fact: Fact
  /** Whether the owner keeps money masked. */
  hidden: boolean
}): ReactNode {
  if (quality === "pending")
    return sleepText({ asleepMinutes: null, sleepStatus: "pending" })
  if (value === null) return <Unknown label={noDataLabel()} />
  if (Array.isArray(value))
    return value.length ? (
      <ul className="grid gap-1">
        {value.map((item, index) => (
          <li key={index} className="break-words">
            <Item item={item} hidden={hidden} />
          </li>
        ))}
      </ul>
    ) : (
      intl.formatMessage({
        id: "personal_intelligence_facts_none_empty",
        defaultMessage: "None",
      })
    )
  if (typeof value === "object") return <Item item={value} hidden={hidden} />
  if (typeof value === "string") return formatDay(value)
  if (unit === "paise")
    return (
      <>
        {/* The sign alone would tell something about a hidden amount. */}
        {metric === "spent_change" && value > 0 && !hidden ? "+" : null}
        <Amount paise={value} hidden={hidden} />
      </>
    )
  if (unit === "percent")
    return intl.formatNumber(value / 100, { style: "percent" })
  if (unit !== "minutes")
    return intl.formatNumber(value, { maximumFractionDigits: 0 })
  return quality === "corrected"
    ? `${formatDuration(value)} · ${correctedLabel()}`
    : formatDuration(value)
}

function Item({ item, hidden }: { item: FactItem; hidden: boolean }) {
  if ("topic" in item) return `${item.title} · ${item.topic}`
  if ("completed" in item)
    return `${item.name} · ${ofTotal(item.completed, item.total)}`
  if ("due" in item) return `${item.title} · ${formatDay(item.due)}`
  if ("sessions" in item)
    return `${workoutLabel(item.type)} · ${sessionCount(item.sessions)} · ${formatDuration(item.minutes)}`
  return (
    <>
      {"label" in item ? item.label : formatMonth(item.first.slice(0, 7))} ·{" "}
      <Amount paise={item.paise} hidden={hidden} />
    </>
  )
}
