// Invented pages and answers only, from invented-source.mjs.

import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { after, test } from "node:test"

import { questionsOf, toAnswer } from "./decisions.mjs"
import { studyExport } from "./export.mjs"
import { capture, cloud, commit, file, latest, pages, root, source } from "./invented-source.mjs"
import { preview } from "./preview.mjs"

const here = import.meta.dirname
after(() => rmSync(root, { recursive: true, force: true }))

const look = (files, revision = latest) => preview({ repository: source, revision, ...files })
const make = (result, answered) => studyExport({ preview: result, answered, repository: source, owner: 7 })
const answer = (result, choose) => {
  const answers = toAnswer(questionsOf(result))
  for (const [id, entry] of Object.entries(answers)) entry.choose = choose(id, entry)
  return answers
}
const said = ({ file: { records } }) => {
  const titles = new Map(records.map(({ id, title }) => [id, title]))
  return records
    .filter(({ item }) => item)
    .map((record) => [titles.get(record.item), record.kind ?? record.type, record.value ?? record.text ?? record.stage])
}

const everyKind = () => ({
  browsers: [capture({
    dossier: { 0: 1 },
    decsprint: { "2030-01-01:sd": true, "star:2030-01-01:lc0": 1 },
    leave: {
      done: { "t-map": 1 }, rate: { "t-map": 2 }, notes: { d1java: "line one\nline two" },
      mins: { d1java: 25 }, closed: { d1: true }, deal: { "t-map": "maze" },
    },
    phase2: { schemaVersion: 2, q: { "bank.bank.why": 3 }, day: { "task.week.read": 1 }, notes: { "story.outage.s": "text" } },
    vd: {
      done: { w0d0t0: 1893456000000 }, notes: { rb0_0: "3" },
      rev: { maze: { stage: 2, next: "2030-01-05" } }, theme: "dark",
    },
  })],
})

test("content and every kind of answer become records", () => {
  const made = make(look(everyKind()))
  const { records, format, owner } = made.file
  assert.deepEqual([format, owner], ["frostos-study-1", 7])
  assert.deepEqual(records.filter(({ type }) => type === "goal").map(({ archived }) => archived), [
    true, false, false, true, false, false, false, true, false,
  ])
  assert.deepEqual(said(made).map(([, kind, value]) => [kind, value]), [
    ["done", true], ["done", true], ["star", true],
    ["done", true], ["rating", 2], ["note", "line one\nline two"], ["minutes", 25], ["closed", true], ["problem", "maze"],
    ["status", 3], ["done", true], ["note", "text"],
    ["done", 1893456000000], ["score", "3"], ["revision", 2],
  ])
  assert.ok(!JSON.stringify(records).includes("dark"), "a page's own setting is not progress")
})

test("an unanswered question holds the whole export back", () => {
  const result = look({
    browsers: [capture({ sde2: { q: { 0: 3 } } })],
    cloudFile: cloud({ sde2: { q: { 0: 2 } } }),
  })
  assert.equal(make(result).open, 1)
  assert.equal(make(result).file, undefined)
  assert.deepEqual(said(make(result, answer(result, () => "2"))), [["What is a heap?", "status", 2]])
  assert.deepEqual(said(make(result, answer(result, () => "none"))), [])
  assert.equal(make(result, answer(result, () => "constructor")).open, 1)
})

test("an answer given to an older preview is asked again, and stays unanswered", () => {
  const conflict = (value) => look({
    browsers: [capture({ sde2: { q: { 0: value } } }, { name: "Home" })],
    cloudFile: cloud({ sde2: { q: { 0: 2 } } }),
  })
  const old = answer(conflict(3), () => "1")
  const now = conflict(1)
  assert.equal(make(now, old).open, 1)
  // What the command writes back must not turn the old answer into a new one.
  assert.equal(make(now, toAnswer(questionsOf(now), old)).open, 1)
})

test("a key with two meanings goes to the question the owner names", () => {
  const moved = commit(pages({ dossier: ["Green", "Red", "Blue"] }))
  const result = look({ browsers: [capture({ dossier: { 0: 1 } })] }, moved)
  const red = answer(result, (_, { choices }) => Object.keys(choices).find((name) => choices[name].startsWith("Red")))
  assert.deepEqual(said(make(result, red)), [["Red", "done", true]])
})

test("a question saved twice with two answers never keeps one unasked", () => {
  const result = look({
    browsers: [capture({ superjava: { q: { "0-0": 1, "core.what-is-a-teapot": 3 } } })],
  })
  assert.equal(make(result).open, 1)
  assert.deepEqual(said(make(result, answer(result, () => "none"))), [])
  for (const [choice, value] of [["1", 3], ["2", 1]]) {
    assert.deepEqual(said(make(result, answer(result, () => choice))), [["What is a teapot?", "status", value]])
  }
})

test("two different answers chosen for one question are refused", () => {
  const result = look({
    browsers: [capture({ superjava: { q: { "0-0": 1, "core.what-is-a-teapot": 3 } } })],
    cloudFile: cloud({ superjava: { q: { "core.what-is-a-teapot": 2 } } }),
  })
  // Two for the one between the sources, 1 for the one saved under two keys.
  assert.throws(() => make(result, answer(result, () => "2")), /another answer/)
})

test("a question that left its page keeps its answer", () => {
  const before = commit(pages({ dossier: ["Red", "Green", "Blue", "Old one"] }))
  const after = commit(pages({ dossier: ["Red", "Green", "Blue"] }))
  assert.notEqual(before, after)
  const made = make(look({ browsers: [capture({ dossier: { 3: 1 } })] }, after))
  assert.deepEqual(said(made), [["Old one", "done", true]])
  const item = made.file.records.find(({ title }) => title === "Old one")
  assert.equal(made.file.records.find(({ id }) => id === item.topic).title, "No longer on the page")
})

test("a second export names everything as the first did, also after a move", () => {
  const moved = commit(pages({ dossier: ["Blue", "Red", "Green"] }))
  const ids = (made, type) => made.file.records.filter((record) => record.type === type).map(({ id }) => id).sort()
  const [one, two] = [make(look({}, latest)), make(look({}, moved))]
  for (const type of ["goal", "topic", "question"]) assert.deepEqual(ids(one, type), ids(two, type))
  assert.deepEqual(make(look({}, latest)), one)
})

test("FrostOS reads the file", (t) => {
  const backend = join(here, "../../surfsense_local/backend")
  const python = process.env.STUDY_PYTHON ?? "python3"
  const read = "import sys; from modules.study.export_file import read_export; print(len(read_export(sys.stdin.read()).records))"
  if (!process.env.STUDY_PYTHON && spawnSync(python, ["-c", "import pydantic"]).status !== 0) {
    return t.skip("needs Python with pydantic")
  }
  const made = make(look(everyKind()))
  const done = spawnSync(python, ["-c", read], { cwd: backend, input: JSON.stringify(made.file), encoding: "utf8" })
  assert.equal(done.status, 0, done.stderr)
  assert.equal(Number(done.stdout), made.file.records.length)
})

test("the command asks first, prints counts only and keeps its files private", () => {
  const out = join(root, "private")
  mkdirSync(out)
  const result = look({
    browsers: [capture({ leave: { notes: { d1java: "SECRET NOTE" } } })],
    cloudFile: cloud({ leave: { notes: { d1java: "SECRET OTHER" } } }),
  })
  const shown = join(out, "preview.json")
  writeFileSync(shown, JSON.stringify(result))
  const run = (path = shown, owner = "7") =>
    spawnSync(process.execPath, [join(here, "export.mjs"), "--source", source, "--preview", path, "--owner", owner], {
      encoding: "utf8",
    })
  const asked = run()
  assert.equal(asked.status, 1)
  assert.match(asked.stderr, /Unanswered: 1/)
  const decisions = join(out, "decisions.json")
  const answers = JSON.parse(readFileSync(decisions, "utf8"))
  for (const entry of Object.values(answers)) entry.choose = "1"
  writeFileSync(decisions, JSON.stringify(answers))
  const done = run()
  assert.equal(done.status, 0, done.stderr)
  assert.doesNotMatch(asked.stdout + asked.stderr + done.stdout + done.stderr, /SECRET/)
  const made = join(out, "export.json")
  assert.match(readFileSync(made, "utf8"), /SECRET NOTE/)
  if (process.platform !== "win32") {
    for (const path of [made, decisions]) assert.equal(statSync(path).mode & 0o777, 0o600)
  }
  writeFileSync(decisions, "SECRET {cut")
  assert.doesNotMatch(run().stderr, /SECRET/)
  assert.equal(run(shown, "me").status, 1)
  const tracked = join(source, "preview.json")
  writeFileSync(tracked, JSON.stringify(result))
  assert.match(run(tracked).stderr, /private folder/)
  assert.match(run(file("{}")).stderr, /not a preview/)
})
