import { intl } from "@/i18n/intl"

// Every tracker counts days in India, so a browser elsewhere must not decide
// what "today" is. A day is a "YYYY-MM-DD" string and its arithmetic is UTC, so
// no time zone can move it.

const DAY_MS = 86_400_000
const INDIA_OFFSET_MS = 19_800_000
const utc = (day: string) => Date.parse(day + "T00:00:00Z")
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** Whether a "YYYY-MM-DD" names a day that exists: not 2026-02-31, nor a month 13. */
export function isCalendarDay(day: string): boolean {
  const ms = utc(day)
  // An engine may roll a day that does not exist over into the next month.
  return !Number.isNaN(ms) && iso(ms) === day
}

/** The India calendar day of an instant. */
export function indiaDay(instant: string | number): string {
  const ms = typeof instant === "number" ? instant : Date.parse(instant)
  return iso(ms + INDIA_OFFSET_MS)
}

export function addDays(day: string, count: number): string {
  return iso(utc(day) + count * DAY_MS)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((utc(to) - utc(from)) / DAY_MS)
}

export function mondayOf(day: string): string {
  return addDays(day, -((new Date(utc(day)).getUTCDay() + 6) % 7))
}

/** The seven days from a Monday. */
export function weekOf(monday: string): string[] {
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index))
}

/** "Fri, Dec 26", in the interface's language. */
export function formatDay(day: string): string {
  return intl.formatDate(utc(day), {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })
}

/** "Friday, December 26". */
export function formatLongDay(day: string): string {
  return intl.formatDate(utc(day), {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  })
}

/** "Dec 26". */
export function formatDate(day: string): string {
  return intl.formatDate(utc(day), {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })
}

export function formatWeekday(day: string): string {
  return intl.formatDate(utc(day), { weekday: "short", timeZone: "UTC" })
}

/** "December 2026" from "2026-12". */
export function formatMonth(month: string): string {
  return intl.formatDate(utc(month + "-01"), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
}

/** "09:30 IST". */
export function formatClock(instant: string): string {
  return (
    intl.formatTime(Date.parse(instant), {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }) + " IST"
  )
}
