import { expect, it } from "vitest"
import type { StudyTopic } from "../tracker-readings"
import { filterTopics, mustDoLeft, NO_FILTERS, nextUp } from "./study-plan"

const item = (
  title: string,
  difficulty = "Medium",
  mustDo = false,
  completed = false
) => ({ title, difficulty, mustDo, completed })
const topics: StudyTopic[] = [
  { name: "Untouched", completed: 0, items: [item("A"), item("B", "Easy")] },
  {
    name: "Started",
    completed: 1,
    items: [item("C", "Hard", true, true), item("D"), item("E", "Hard")],
  },
  { name: "Late", completed: 0, items: [item("F"), item("G", "Hard", true)] },
]
const titles = (rows: { item: { title: string } }[]) =>
  rows.map((row) => row.item.title)

it("puts pending must-do questions first, then started topics, then source order", () => {
  expect(titles(nextUp(topics))).toEqual(["G", "D", "E", "A", "B", "F"])
  expect(nextUp(topics)[0].topic).toBe("Late")
})

it("has nothing next when every question is done", () => {
  const done = [
    { name: "T", completed: 1, items: [item("Z", "Easy", true, true)] },
  ]
  expect(nextUp(done)).toEqual([])
  expect(mustDoLeft(done)).toBe(0)
})

it("counts the must-do questions still open", () => {
  expect(mustDoLeft(topics)).toBe(1)
})

it("combines filters, keeps source order and drops empty topics", () => {
  expect(filterTopics(topics, NO_FILTERS)).toEqual(topics)
  const hard = filterTopics(topics, { ...NO_FILTERS, difficulty: "Hard" })
  expect(hard.map((t) => [t.name, t.items.map((i) => i.title)])).toEqual([
    ["Started", ["C", "E"]],
    ["Late", ["G"]],
  ])
  const pendingHard = filterTopics(topics, {
    ...NO_FILTERS,
    difficulty: "Hard",
    state: "pending",
    mustDo: true,
  })
  expect(pendingHard.map((t) => t.name)).toEqual(["Late"])
  // The topic's own count stays the whole topic's, not the filtered rows'.
  expect(hard[0].completed).toBe(1)
})

it("searches titles without case or outer spaces", () => {
  const found = filterTopics(topics, { ...NO_FILTERS, query: "  d " })
  expect(found.map((t) => t.items.map((i) => i.title))).toEqual([["D"]])
  expect(filterTopics(topics, { ...NO_FILTERS, topic: "Late" })).toHaveLength(1)
})
