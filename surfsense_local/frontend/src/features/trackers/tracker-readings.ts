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
const DAY = /^\d{4}-\d{2}-\d{2}$/
const MONTH = /^\d{4}-\d{2}$/
const SLUG = /^[a-z0-9][a-z0-9-]*$/
const SLEEP: readonly string[] = ["recorded", "corrected", "pending", "missing"]

function check(ok: boolean): asserts ok {
  if (!ok) throw new MalformedReading()
}
function fields(value: unknown): Fields {
  check(typeof value === "object" && value !== null && !Array.isArray(value))
  return value as Fields
}
function number(value: unknown): number {
  check(typeof value === "number" && Number.isFinite(value) && value >= 0)
  return value
}
function text(value: unknown, form?: RegExp): string {
  check(typeof value === "string" && (form?.test(value) ?? value !== ""))
  return value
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
function paise(value: unknown, form?: RegExp): Paise {
  return Object.fromEntries(
    Object.entries(fields(value)).map(([key, amount]) => [
      text(key, form),
      number(amount),
    ])
  )
}
/** Null and absent both mean unknown. */
function known<T>(value: unknown, read: (value: unknown) => T): T | null {
  return value === undefined || value === null ? null : read(value)
}

function sleepDay(row: Fields): HealthDay {
  check(isSleepStatus(row.sleepStatus))
  return {
    day: text(row.day, DAY),
    steps: known(row.steps, number),
    asleepMinutes: known(row.asleepMinutes, number),
    sleepStatus: row.sleepStatus,
  }
}

const readers: {
  [Id in TrackerSource["id"]]: (values: Fields) => ValuesOf[Id]
} = {
  study: (values) => ({
    completed: known(values.completed, number),
    total: known(values.total, number),
    topics: known(values.topics, (topics) =>
      list(topics, (topic) => ({
        name: text(topic.name),
        completed: number(topic.completed),
        items: list(topic.items, (item) => ({
          title: text(item.title),
          difficulty: text(item.difficulty),
          mustDo: flag(item.mustDo),
          completed: flag(item.completed),
        })),
      }))
    ),
  }),
  leetcode: (values) => ({
    reviews: known(values.reviews, number),
    due: known(values.due, number),
    mastered: known(values.mastered, number),
    queue: known(values.queue, (queue) =>
      list(queue, (row) => ({
        slug: text(row.slug, SLUG),
        title: text(row.title),
        dueDate: text(row.dueDate, DAY),
      }))
    ),
  }),
  health: (values) => ({
    steps: known(values.steps, number),
    sessions: known(values.sessions, number),
    minutes: known(values.minutes, number),
    gym: known(values.gym, (gym) =>
      list(gym, (row) => ({
        day: text(row.day, DAY),
        type: text(row.type),
        minutes: number(row.minutes),
      }))
    ),
    days: known(values.days, (days) => list(days, sleepDay)),
    lastImportAt: known(values.lastImportAt, (stamp) => {
      check(!Number.isNaN(Date.parse(text(stamp))))
      return text(stamp)
    }),
  }),
  expenses: (values) => ({
    spent: known(values.spent, number),
    purchases: known(values.purchases, number),
    categories: known(values.categories, (rows) => paise(rows)),
    daily: known(values.daily, (rows) => paise(rows, DAY)),
    weekly: known(values.weekly, (rows) => paise(rows, DAY)),
    monthly: known(values.monthly, (rows) => paise(rows, MONTH)),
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
      const updated = text(reply.updated)
      check(!Number.isNaN(Date.parse(updated)))
      return {
        status: "live",
        reading: { values: readValues(id, reply.values), updated },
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
