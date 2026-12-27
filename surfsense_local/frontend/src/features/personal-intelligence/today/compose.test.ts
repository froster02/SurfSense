import { expect, it } from "vitest"
import { contract } from "../stand-in"
import type { FactsReply } from "../api"
import { composeToday, type Input, type Id } from "./compose"

function snapshot(): Input {
  const selected: Id[] = ["study", "leetcode", "health", "expenses"]
  const replies: Input["replies"] = {}
  for (const source of selected) {
    const reply = structuredClone(contract[source]) as FactsReply
    for (const f of reply.facts) f.ref = source + "-" + f.ref
    replies[source] = reply
  }
  const sleep = replies.health!.facts.find(
    (f) => f.metric === "sleep_last_night"
  )!
  Object.assign(sleep, { value: 419.5, quality: "corrected" })
  const grant = {
    allowed: true,
    network: true,
    connection: "synthetic",
    revision: "one",
  }
  return {
    day: "2026-12-26",
    now: "2026-12-26T09:30:00Z",
    locked: false,
    settings: {
      enabled: true,
      sources: {
        study: grant,
        leetcode: grant,
        health: { ...grant },
        expenses: grant,
      },
    },
    selected,
    replies,
    maskMoney: false,
    sleepTargetMinutes: 420,
  }
}

it("suggests pacing only for a measured short night and two pending workloads", () => {
  const input = snapshot()
  const kinds = () => composeToday(input).actions.map((a) => a.kind)
  expect(kinds()).toEqual(["pace", "review", "study", "expenses"])
  input.selected = ["health", "study"]
  expect(kinds()).toEqual(["study"])
  input.selected.push("leetcode")
  input.sleepTargetMinutes = null
  expect(kinds()).toEqual(["review", "study"])
})

it("drops both Gym and sleep evidence after reauthorization", () => {
  const input = snapshot()
  input.settings!.sources.health.revision = "another"
  const brief = composeToday(input)
  expect(brief.context).toEqual([])
  expect(brief.actions.map((a) => a.kind)).toEqual([
    "review",
    "study",
    "expenses",
  ])
})

it("discards the whole previous day at India midnight and on lock", () => {
  const input = snapshot()
  for (const change of [
    { now: "2026-12-26T18:30:00Z" },
    { locked: true },
    { settings: null },
  ]) {
    expect(composeToday({ ...input, ...change })).toEqual({
      actions: [],
      context: [],
    })
  }
})

it("cannot expose finance or rank a queue with ambiguous evidence", () => {
  const input = snapshot()
  input.maskMoney = true
  const queue = input.replies.leetcode!.facts.find(
    (f) => f.metric === "reviews_queue"
  )!
  queue.ref = input.replies.study!.facts[0].ref
  expect(composeToday(input).actions.map((a) => a.kind)).toEqual(["study"])
})
