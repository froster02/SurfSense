import type { Fact, FactsReply, Settings } from "../api"

export type Id = keyof Settings["sources"]
export type Input = {
  day: string
  now: string
  locked: boolean
  settings: Settings | null
  replies: Partial<Record<Id, FactsReply>>
  selected: Id[]
  maskMoney: boolean
  sleepTargetMinutes: number | null
}
export type Action = {
  kind: "review" | "study" | "expenses" | "pace"
  refs: string[]
}
const localDay = (ms: number) =>
  new Date(ms + 19800000).toISOString().slice(0, 10)

export function eligible(input: Input, id: Id) {
  const { settings, locked, now, day, selected, replies, maskMoney } = input
  const grant = settings?.sources?.[id]
  const reply = replies[id]
  const p = reply?.provenance
  if (
    locked ||
    settings?.enabled !== true ||
    !selected.includes(id) ||
    (id === "expenses" && maskMoney) ||
    grant?.allowed !== true ||
    grant.network !== true ||
    !grant.connection ||
    !grant.revision ||
    reply?.status !== "live" ||
    p?.source !== id ||
    p.connection !== grant.connection ||
    p.policy_revision !== grant.revision ||
    !Array.isArray(reply.facts)
  )
    return
  const at = Date.parse(now),
    fetched = Date.parse(p.fetched_at)
  if (
    !(fetched <= at && at < Date.parse(p.expires_at)) ||
    localDay(fetched) !== day ||
    localDay(at) !== day
  )
    return
  const refs = new Set<string>()
  for (const f of reply.facts) {
    if (!f?.ref || typeof f.ref !== "string" || refs.has(f.ref)) return
    refs.add(f.ref)
  }
  return reply
}

export function composeToday(input: Input) {
  const actions: Action[] = []
  const context: string[] = []
  const { sleepTargetMinutes: target, day } = input
  const ids: Id[] = ["leetcode", "study", "expenses", "health"]
  const sources = ids.map((id) => eligible(input, id)?.facts ?? [])
  const all = sources.flat()
  const get = (facts: Fact[], metric: Fact["metric"], unit: string) => {
    const found = facts.filter((f) => f.metric === metric)
    const f = found[0]
    if (
      !f ||
      found.length !== 1 ||
      f.unit !== unit ||
      f.end !== day ||
      f.start > day ||
      !["recorded", "corrected", "calculated"].includes(f.quality) ||
      all.filter((x) => x.ref === f.ref).length !== 1
    )
      return
    return f
  }
  const number = (facts: Fact[], metric: Fact["metric"], unit: string) => {
    const f = get(facts, metric, unit)
    if (
      f &&
      typeof f.value === "number" &&
      f.value >= 0 &&
      Number.isSafeInteger(f.value)
    )
      return f
  }
  const [lc, study, expenses, health] = sources
  const due = number(lc, "reviews_due", "problems")
  const queue = get(lc, "reviews_queue", "problems")
  if (
    due?.value &&
    queue &&
    Array.isArray(queue.value) &&
    queue.value.length === due.value &&
    queue.value.every(
      (item) =>
        item &&
        typeof item === "object" &&
        "slug" in item &&
        typeof item.title === "string" &&
        typeof item.due === "string" &&
        item.due <= day
    )
  ) {
    actions.push({ kind: "review", refs: [due.ref, queue.ref] })
  }
  const left = number(study, "study_remaining", "questions")
  const next = get(study, "study_next", "questions")
  if (
    left?.value &&
    next?.value &&
    typeof next.value === "object" &&
    "topic" in next.value &&
    typeof next.value.title === "string" &&
    typeof next.value.topic === "string"
  ) {
    actions.push({ kind: "study", refs: [left.ref, next.ref] })
  }
  const sleep = get(health, "sleep_last_night", "minutes")
  if (
    sleep &&
    sleep.start === day &&
    sleep.quality !== "calculated" &&
    typeof sleep.value === "number" &&
    sleep.value >= 0 &&
    sleep.value <= 1440
  ) {
    context.push(sleep.ref)
    if (
      target &&
      target <= 1440 &&
      sleep.value < target &&
      actions.length === 2 &&
      due &&
      left
    ) {
      actions.unshift({ kind: "pace", refs: [sleep.ref, due.ref, left.ref] })
    }
  }
  const spent = number(expenses, "spent_month", "paise")
  if (spent) actions.push({ kind: "expenses", refs: [spent.ref] })
  for (const f of [
    number(health, "gym_sessions", "sessions"),
    number(health, "gym_minutes", "minutes"),
  ]) {
    if (f) context.push(f.ref)
  }
  return { actions, context }
}
