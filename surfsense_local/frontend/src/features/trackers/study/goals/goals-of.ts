import type { Fields, Json } from "@/features/offline/sync/operation"
import type { ShownRecord } from "@/features/offline/sync/synced-records"

export type GoalItem = {
  id: string
  title: string
  body: string | null
  link: string | null
  tags: string[]
  minutes: number | null
  day: string | null
  note: string | null
  /** The day it is to be looked at again. */
  review: string | null
  /** By kind, as docs/architecture/study-store.md lists them. */
  answers: Record<string, Json>
  /** The kinds of answer it takes. */
  takes: string[]
  /** Null when nothing about it can be finished. */
  finished: boolean | null
}

export type GoalTopic = {
  id: string
  /** Null for what stands under the goal itself. */
  title: string | null
  body: string | null
  items: GoalItem[]
  finished: number
  /** The items that can be finished. */
  total: number
}

export type StudyGoal = {
  id: string
  title: string
  archived: boolean
  topics: GoalTopic[]
}

const FINISHING = ["done", "closed", "status"]
const MASTERED = 2

const text = (value: Json | undefined) =>
  typeof value === "string" && value ? value : null
const words = (value: Json | undefined) =>
  Array.isArray(value) ? value.filter((one) => typeof one === "string") : []

const inOrder = (records: ShownRecord[]) =>
  records
    // Any device may have written it, and one without a title shows as nothing.
    .filter(({ fields }) => text(fields.title))
    .toSorted((a, b) => Number(a.fields.order) - Number(b.fields.order))

function finishedOf(kinds: string[], answers: Record<string, Json>) {
  if (!kinds.some((kind) => FINISHING.includes(kind))) return null
  return (
    Boolean(answers.done) ||
    Boolean(answers.closed) ||
    answers.status === MASTERED
  )
}

function groupBy(records: ShownRecord[], field: string) {
  const groups = new Map<Json, ShownRecord[]>()
  for (const one of records) {
    const name = one.fields[field]
    const group = groups.get(name)
    if (group) group.push(one)
    else groups.set(name, [one])
  }
  return groups
}

/** Study's single records as the goals, topics and items a person knows. */
export function goalsOf(records: ShownRecord[]): StudyGoal[] {
  const byType = groupBy(records, "type")
  const of = (type: string) => byType.get(type) ?? []
  const about = (type: string) =>
    new Map(of(type).map(({ fields }) => [fields.item, fields]))
  const notes = about("note")
  const reviews = about("revision")
  const answersTo = groupBy(of("progress"), "item")

  const itemOf = ({ id, fields }: ShownRecord): GoalItem => {
    const answers = Object.fromEntries(
      (answersTo.get(id) ?? []).map(({ fields: { kind, value } }) => [
        String(kind),
        value,
      ])
    )
    return {
      id,
      title: String(fields.title),
      body: text(fields.body),
      link: text(fields.link),
      tags: words(fields.tags),
      minutes: typeof fields.minutes === "number" ? fields.minutes : null,
      day: text(fields.day),
      note: text(notes.get(id)?.text),
      review: text(reviews.get(id)?.next),
      answers,
      takes: words(fields.answers),
      finished: finishedOf(words(fields.answers), answers),
    }
  }

  const topics = inOrder(of("topic"))
  const known = new Set(topics.map(({ id }) => id))
  const contents = inOrder([...of("question"), ...of("material")])
  const topicOf = (
    id: string,
    fields: Fields,
    contents: ShownRecord[]
  ): GoalTopic => {
    const items = contents.map(itemOf)
    return {
      id,
      title: text(fields.title),
      body: text(fields.body),
      items,
      finished: items.filter(({ finished }) => finished).length,
      total: items.filter(({ finished }) => finished !== null).length,
    }
  }

  return inOrder(of("goal"))
    .toSorted((a, b) => Number(a.fields.archived) - Number(b.fields.archived))
    .map(({ id, fields }) => {
      const mine = contents.filter((one) => one.fields.goal === id)
      const own = mine.filter((one) => !known.has(String(one.fields.topic)))
      return {
        id,
        title: String(fields.title),
        archived: fields.archived === true,
        topics: [
          ...(own.length > 0 ? [topicOf(id, {}, own)] : []),
          ...topics
            .filter((topic) => topic.fields.goal === id)
            .map((topic) =>
              topicOf(
                topic.id,
                topic.fields,
                mine.filter((one) => one.fields.topic === topic.id)
              )
            ),
        ],
      }
    })
}
