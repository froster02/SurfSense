// Invented pages and answers only, from invented-source.mjs.

import assert from "node:assert/strict"
import { rmSync } from "node:fs"
import { after, test } from "node:test"

import { studyExport } from "./export.mjs"
import { capture, latest, root, source } from "./invented-source.mjs"
import { preview } from "./preview.mjs"

after(() => rmSync(root, { recursive: true, force: true }))

const records = (browsers = []) =>
  studyExport({
    preview: preview({ repository: source, revision: latest, browsers }), repository: source, owner: 7,
  }).file.records

test("an item says which answers it takes", () => {
  const takes = Object.fromEntries(
    records().filter(({ type }) => type === "question").map(({ title, answers }) => [title, answers])
  )
  assert.deepEqual(takes, {
    Red: ["done"], Green: ["done"], Blue: ["done"],
    Queue: ["done"], Maze: ["done", "star"], "Pick two": ["done", "star"],
    Base: ["closed"], "Closing check": ["note", "minutes"], Java: ["note", "minutes"],
    "Maps<K,V>": ["done", "rating", "problem"],
    "Why?": ["status"], Shop: ["status"], Read: ["done"], Situation: ["note"], Flow: ["note"],
    Start: ["done"], "Two sum": ["done"], "What is a heap?": ["status"],
    Deploy: ["done"], "Tear down": ["done"],
    "What is a teapot?": ["status"], "Draw it": ["done"],
    "Solve 2": ["done", "note"], Cards: ["done", "note"], "7. Maze": ["revision"], Clear: ["score"],
  })
})

test("every answer in an export is one its item takes, under a name a device can work out", () => {
  const all = records([capture({
    dossier: { 0: 1 }, decsprint: { "star:2030-01-01:lc0": 1 },
    leave: { done: { "t-map": 1 }, rate: { "t-map": 2 }, mins: { d1java: 25 }, closed: { d1: true } },
    superjava: { q: { "0-0": 2 } },
    vd: { notes: { rb0_0: "3", w0d0t0: "text" }, rev: { maze: { stage: 2, next: "2030-01-05" } } },
  })])
  const items = new Map(all.map((record) => [record.id, record]))
  const answers = all.filter(({ item }) => item)
  assert.equal(answers.length, 10)
  for (const { id, item, type, kind = type } of answers) {
    assert.ok(items.get(item).answers.includes(kind), kind)
    assert.equal(id, `${kind}-${item}`)
    assert.match(id, /^[A-Za-z0-9_-]{1,64}$/)
  }
})
