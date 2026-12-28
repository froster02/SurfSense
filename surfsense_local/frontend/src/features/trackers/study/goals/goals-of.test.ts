import { expect, it } from "vitest"

import type { Fields } from "@/features/offline/sync/operation"
import { goalsOf } from "./goals-of"

// Invented records, in the shapes of modules/study/export_file.py.
const record = (id: string, fields: Fields) => ({
  id,
  version: 1,
  fields,
  waiting: false,
})
const goal = (id: string, order: number, archived = false) =>
  record(id, { type: "goal", title: id, order, archived })
const question = (id: string, order: number, over: Fields = {}) =>
  record(id, {
    type: "question",
    goal: "g1",
    title: id,
    order,
    answers: ["done"],
    ...over,
  })
const progress = (kind: string, item: string, value: Fields[string]) =>
  record(`${kind}-${item}`, { type: "progress", item, kind, value })

it("puts everything under its goal and topic, in the source's order", () => {
  const goals = goalsOf([
    question("q2", 2, { topic: "t1" }),
    question("q1", 1, { topic: "t1" }),
    question("loose", 5),
    record("sheet", {
      type: "material",
      goal: "g1",
      topic: "t2",
      title: "sheet",
      order: 0,
    }),
    record("t2", { type: "topic", goal: "g1", title: "Second", order: 2 }),
    record("t1", { type: "topic", goal: "g1", title: "First", order: 1 }),
    goal("g2", 2),
    goal("old", 0, true),
    goal("g1", 1),
  ])
  // An archived one comes last, wherever the source had it.
  expect(goals.map(({ id }) => id)).toEqual(["g1", "g2", "old"])
  expect(
    goals[0].topics.map(({ title, items }) => [title, items.map((i) => i.id)])
  ).toEqual([
    [null, ["loose"]],
    ["First", ["q1", "q2"]],
    ["Second", ["sheet"]],
  ])
  expect(goals[1].topics).toEqual([])
})

it("counts as finished what is done, closed or mastered", () => {
  const [{ topics }] = goalsOf([
    goal("g1", 1),
    question("ticked", 1),
    progress("done", "ticked", 1893456000000),
    question("open", 2),
    question("taken back", 3),
    progress("done", "taken back", null),
    question("mastered", 4, { answers: ["status"] }),
    progress("status", "mastered", 2),
    question("learning", 5, { answers: ["status"] }),
    progress("status", "learning", 1),
    question("closed", 6, { answers: ["closed"] }),
    progress("closed", "closed", true),
    // Only takes a note: nothing to finish.
    question("story", 7, { answers: ["note"] }),
  ])
  expect(topics[0].items.map(({ id, finished }) => [id, finished])).toEqual([
    ["ticked", true],
    ["open", false],
    ["taken back", false],
    ["mastered", true],
    ["learning", false],
    ["closed", true],
    ["story", null],
  ])
  expect([topics[0].finished, topics[0].total]).toEqual([3, 6])
})

it("brings each item its note, its next review and its other answers", () => {
  const [{ topics }] = goalsOf([
    goal("g1", 1),
    question("q", 1, { body: "Because.", link: "https://example.invalid/" }),
    progress("star", "q", true),
    record("note-q", { type: "note", item: "q", text: "My words" }),
    record("revision-q", {
      type: "revision",
      item: "q",
      stage: 2,
      next: "2030-01-05",
    }),
  ])
  expect(topics[0].items[0]).toMatchObject({
    body: "Because.",
    link: "https://example.invalid/",
    note: "My words",
    review: "2030-01-05",
    answers: { star: true },
  })
})

it("shows what names a goal or topic that is gone nowhere, and breaks on nothing", () => {
  const goals = goalsOf([
    goal("g1", 1),
    question("lost topic", 1, { topic: "gone" }),
    question("lost goal", 1, { goal: "gone" }),
    progress("done", "gone", true),
    record("half", { type: "question", goal: "g1" }),
    record("other", { text: "a rehearsal's note" }),
  ])
  // Its goal is still there, so it is not lost to the person.
  expect(
    goals[0].topics.flatMap(({ items }) => items.map((i) => i.id))
  ).toEqual(["lost topic"])
})
