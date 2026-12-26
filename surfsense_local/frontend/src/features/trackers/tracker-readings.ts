import { isCalendarDay, mondayOf } from "./india-time"
import type { TrackerSource } from "./tracker-sources"

// What each source's read returns, after checking. The backend pins the wire
// form in tests/unit/trackers/detail_contract.json. Null is "the source did not
// say", for a number and for a whole detail list alike. It is never zero.

export type StudyItem = {
  title: string
  difficulty: string
  mustDo: boolean
  completed: boolean
}
export type StudyTopic = { name: string; completed: number; items: StudyItem[] }
export type StudyValues = {
  completed: number | null
  total: number | null
  topics: StudyTopic[] | null
}

export type QueuedProblem = { slug: string; title: string; dueDate: string }
export type ReviewValues = {
  reviews: number | null
  due: number | null
  mastered: number | null
  queue: QueuedProblem[] | null
}

export type Workout = { day: string; type: string; minutes: number }
export type SleepStatus = "recorded" | "corrected" | "pending" | "missing"
export type HealthDay = {
  day: string
  steps: number | null
  asleepMinutes: number | null
  sleepStatus: SleepStatus
}
export type HealthValues = {
  steps: number | null
  sessions: number | null
  minutes: number | null
  gym: Workout[] | null
  days: HealthDay[] | null
  lastImportAt: string | null
}

/** Paise by label, or by an India day, Monday or month. A missing key has no data. */
export type Paise = Record<string, number>
export type ExpenseValues = {
  spent: number | null
  purchases: number | null
  categories: Paise | null
  daily: Paise | null
  weekly: Paise | null
  monthly: Paise | null
}

export type ValuesOf = {
  study: StudyValues
  leetcode: ReviewValues
  health: HealthValues
  expenses: ExpenseValues
}

/** A reply that is not in the agreed form. It never carries the reply itself. */
export class MalformedReading extends Error {}

type Fields = Record<string, unknown>
// An instant names its offset. Date.parse alone would read one without as local.
const INSTANT =
  /^(.{10})T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/
const SLUG = /^[a-z0-9][a-z0-9-]*$/
const SLEEP: readonly string[] = ["recorded", "corrected", "pending", "missing"]

function check(ok: boolean): asserts ok {
  if (!ok) throw new MalformedReading()
}
function fields(value: unknown): Fields {
  check(typeof value === "object" && value !== null && !Array.isArray(value))
  return value as Fields
}
/** Paise and counts are whole, and exact only up to the largest safe integer. */
function whole(value: unknown): number {
  check(Number.isSafeInteger(value) && Number(value) >= 0)
  return Number(value)
}
function text(value: unknown, form?: RegExp): string {
  check(typeof value === "string" && (form?.test(value) ?? value !== ""))
  return value
}
function day(value: unknown): string {
  check(typeof value === "string" && isCalendarDay(value))
  return value
}
function instant(value: unknown): string {
  const stamp = text(value, INSTANT)
  day(stamp.slice(0, 10))
  return stamp
}
function flag(value: unknown): boolean {
  check(typeof value === "boolean")
  return value
}
function isSleepStatus(value: unknown): value is SleepStatus {
  return typeof value === "string" && SLEEP.includes(value)
}
function list<T>(value: unknown, item: (row: Fields) => T): T[] {
  check(Array.isArray(value))
  return value.map((row) => item(fields(row)))
}
function paise(value: unknown, isKey: (key: string) => boolean): Paise {
  return Object.fromEntries(
    Object.entries(fields(value)).map(([key, amount]) => {
      check(isKey(key))
      return [key, whole(amount)]
    })
  )
}
const isMonth = (key: string) => isCalendarDay(key + "-01")
const isMonday = (key: string) => isCalendarDay(key) && mondayOf(key) === key
function distinct(keys: string[]) {
  check(new Set(keys).size === keys.length)
}
/** Null and absent both mean unknown. */
function known<T>(value: unknown, read: (value: unknown) => T): T | null {
  return value === undefined || value === null ? null : read(value)
}

/** Minutes asleep may be fractional: a source reports what its sensor did. */
function asleep(value: unknown): number {
  check(typeof value === "number" && Number.isFinite(value) && value >= 0)
  return value
}
function sleepDay(row: Fields): HealthDay {
  const { sleepStatus } = row
  check(isSleepStatus(sleepStatus))
  const asleepMinutes = known(row.asleepMinutes, asleep)
  // Only a night that was measured has a length, and it always has one.
  const measured = sleepStatus === "recorded" || sleepStatus === "corrected"
  check(measured === (asleepMinutes !== null))
  return {
    day: day(row.day),
    steps: known(row.steps, whole),
    asleepMinutes,
    sleepStatus,
  }
}

// Only what the backend itself guarantees is checked between fields.
const readers: {
  [Id in TrackerSource["id"]]: (values: Fields) => ValuesOf[Id]
} = {
  study: (values) => {
    const completed = known(values.completed, whole)
    const total = known(values.total, whole)
    check(completed === null || total === null || completed <= total)
    const topics = known(values.topics, (topics) =>
      list(topics, (topic) => {
        const done = whole(topic.completed)
        const items = list(topic.items, (item) => ({
          title: text(item.title),
          difficulty: text(item.difficulty),
          mustDo: flag(item.mustDo),
          completed: flag(item.completed),
        }))
        check(done <= items.length)
        return { name: text(topic.name), completed: done, items }
      })
    )
    return { completed, total, topics }
  },
  leetcode: (values) => {
    const reviews = known(values.reviews, whole)
    const due = known(values.due, whole)
    const mastered = known(values.mastered, whole)
    // A mastered problem is never due, and both are among the reviews.
    check(reviews === null || (due ?? 0) + (mastered ?? 0) <= reviews)
    const queue = known(values.queue, (queue) =>
      list(queue, (row) => ({
        slug: text(row.slug, SLUG),
        title: text(row.title),
        dueDate: day(row.dueDate),
      }))
    )
    if (queue) {
      check(queue.length === due)
      distinct(queue.map(({ slug }) => slug))
    }
    return { reviews, due, mastered, queue }
  },
  health: (values) => {
    const days = known(values.days, (days) => list(days, sleepDay))
    if (days) distinct(days.map(({ day }) => day))
    return {
      steps: known(values.steps, whole),
      sessions: known(values.sessions, whole),
      minutes: known(values.minutes, whole),
      gym: known(values.gym, (gym) =>
        list(gym, (row) => ({
          day: day(row.day),
          type: text(row.type),
          minutes: whole(row.minutes),
        }))
      ),
      days,
      lastImportAt: known(values.lastImportAt, instant),
    }
  },
  expenses: (values) => ({
    spent: known(values.spent, whole),
    purchases: known(values.purchases, whole),
    categories: known(values.categories, (rows) => paise(rows, Boolean)),
    daily: known(values.daily, (rows) => paise(rows, isCalendarDay)),
    weekly: known(values.weekly, (rows) => paise(rows, isMonday)),
    monthly: known(values.monthly, (rows) => paise(rows, isMonth)),
  }),
}

/** Checks one source's `values`, or throws MalformedReading. */
export function readValues<Id extends TrackerSource["id"]>(
  id: Id,
  values: unknown
): ValuesOf[Id] {
  return readers[id](fields(values))
}

export type Reading<Id extends TrackerSource["id"]> = {
  values: ValuesOf[Id]
  /** When the source was read, with its India offset. */
  updated: string
  /** Differs for every connection made, and says nothing else. Null is unknown. */
  connection: string | null
}
export type SignIn = { url: string; callback: string }
export type Reply<Id extends TrackerSource["id"]> =
  | { status: "live"; reading: Reading<Id> }
  | { status: "pending"; signIn: SignIn }
  | { status: "disconnected" | "expired" | "unavailable" | "invalid" }

/** Checks a whole reply from /trackers/{id}, or throws MalformedReading. */
export function readReply<Id extends TrackerSource["id"]>(
  id: Id,
  body: unknown
): Reply<Id> {
  const reply = fields(body)
  switch (reply.status) {
    case "live": {
      return {
        status: "live",
        reading: {
          values: readValues(id, reply.values),
          updated: instant(reply.updated),
          connection: known(reply.connection, (name) => text(name)),
        },
      }
    }
    case "pending": {
      const url = text(reply.url, /^https:\/\//)
      check(URL.canParse(url))
      return {
        status: "pending",
        signIn: { url, callback: text(reply.callback) },
      }
    }
    case "disconnected":
    case "expired":
    case "unavailable":
    case "invalid":
      return { status: reply.status }
    default:
      throw new MalformedReading()
  }
}
