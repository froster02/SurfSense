import { addDays, daysBetween, mondayOf } from "../india-time"
import type { Paise } from "../tracker-readings"

// Everything here stays in the backend's integer paise. A null amount means the
// source has no purchase for that period, which is not the same as zero.

export type CategoryShare = { label: string; paise: number; share: number }
export type SpendingDay = { day: string; paise: number | null }
export type SpendingWeek = {
  from: string
  to: string
  days: number
  paise: number | null
}
export type SpendingMonth = {
  month: string
  paise: number | null
  current: boolean
}

export function categoryShares(categories: Paise): CategoryShare[] {
  const rows = Object.entries(categories)
  const total = rows.reduce((sum, [, paise]) => sum + paise, 0)
  return rows
    .map(([label, paise]) => ({
      label,
      paise,
      share: total > 0 ? paise / total : 0,
    }))
    .sort((a, b) => b.paise - a.paise)
}

export function daysOfMonth(daily: Paise, today: string): SpendingDay[] {
  const first = today.slice(0, 8) + "01"
  return Array.from({ length: daysBetween(first, today) + 1 }, (_, index) => {
    const day = addDays(first, index)
    return { day, paise: daily[day] ?? null }
  })
}

export function highestDay(days: SpendingDay[]) {
  return days.reduce<{ day: string; paise: number } | null>(
    (best, { day, paise }) =>
      paise !== null && paise > (best?.paise ?? 0) ? { day, paise } : best,
    null
  )
}

/** The month's Monday weeks, cut at its first day and at today. */
export function weeksOfMonth(weekly: Paise, today: string): SpendingWeek[] {
  const first = today.slice(0, 8) + "01"
  const weeks: SpendingWeek[] = []
  for (let monday = mondayOf(first); monday <= today;) {
    const next = addDays(monday, 7)
    const from = monday < first ? first : monday
    const to = next > today ? today : addDays(next, -1)
    weeks.push({
      from,
      to,
      days: daysBetween(from, to) + 1,
      paise: weekly[monday] ?? null,
    })
    monday = next
  }
  return weeks
}

/** The last six calendar months, oldest first, whether or not each has data. */
export function monthsBack(monthly: Paise, today: string): SpendingMonth[] {
  const current = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1
  return Array.from({ length: 6 }, (_, position) => {
    const index = current - 5 + position
    const month = `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`
    return {
      month,
      paise: monthly[month] ?? null,
      current: index === current,
    }
  })
}

/** The last finished month against the one before, when both have data. */
export function fullMonthChange(months: SpendingMonth[]) {
  const [before, last] = months.slice(-3, -1)
  if (!before?.paise || last?.paise == null) return null
  return {
    month: last.month,
    before: before.month,
    ratio: last.paise / before.paise - 1,
  }
}
