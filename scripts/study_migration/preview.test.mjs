// Invented pages and answers only, from invented-source.mjs.

import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import { readFileSync, rmSync, statSync } from "node:fs"
import { join } from "node:path"
import { after, test } from "node:test"
import vm from "node:vm"

import { FILES } from "./content.mjs"
import { capture, cloud, commit, file, latest, OWNER, pages, root, source } from "./invented-source.mjs"
import { preview } from "./preview.mjs"

const here = import.meta.dirname

const look = (options) => {
  const result = preview({ repository: source, revision: latest, ...options })
  return (page) => result.pages.find((entry) => entry.page === page)
}
const outcomes = ({ rows }) => Object.fromEntries(rows.map(({ title, outcome }) => [title, outcome]))

after(() => rmSync(root, { recursive: true, force: true }))

test("progress that never left the browser is offered, not lost", () => {
  const at = look({ browsers: [capture({ dossier: { 0: 1, 2: 1 } })], cloudFile: cloud({ dossier: { 0: 1 } }) })
  assert.deepEqual(outcomes(at("dossier")), { Red: "same", Blue: "add" })
})

test("an answer missing after a sync is asked about, since it may have been cleared", () => {
  const browsers = [capture({ dossier: { 0: 1 } }, { synced: ["dossier"] })]
  const at = look({ browsers, cloudFile: cloud({ dossier: { 0: 1, 1: 1 } }) })
  assert.deepEqual(outcomes(at("dossier")), { Red: "same", Green: "confirm" })
  const other = look({
    browsers: [capture({ dossier: { 1: 1 } }, { synced: ["dossier"] })],
    cloudFile: cloud({ dossier: {} }),
  })
  assert.deepEqual(outcomes(other("dossier")), { Green: "confirm" })
})

test("different values are a conflict, whatever the page's time says", () => {
  const at = look({
    browsers: [capture({ sde2: { tasks: {}, dsa: {}, q: { 0: 3 } } })],
    cloudFile: cloud({ sde2: { tasks: {}, dsa: {}, q: { 0: 2 } } }),
  })
  assert.equal(at("sde2").rows[0].outcome, "conflict")
  assert.deepEqual(at("sde2").rows[0].values.map(({ value }) => value), [3, 2])
})

test("two Brave profiles are compared with each other and the cloud", () => {
  const browsers = [
    capture({ leave: { rate: { "t-map": 1 }, notes: { d1java: "line one\nline two" } } }, { name: "Home" }),
    capture({ leave: { rate: { "t-map": 3 } } }, { name: "Work" }),
  ]
  const { rows } = look({ browsers })("leave")
  assert.deepEqual(rows.map(({ kind, outcome }) => [kind, outcome]), [["rating", "conflict"], ["note", "add"]])
  assert.equal(rows[1].values[0].value, "line one\nline two")
})

test("a page that moved its questions gives every meaning of a saved place", () => {
  const moved = commit(pages({ dossier: ["Green", "Red", "Blue"] }))
  const at = look({ revision: moved, browsers: [capture({ dossier: { 0: 1, 2: 1 } })] })("dossier")
  assert.deepEqual(outcomes(at), { Blue: "same" })
  const [{ ambiguous }] = at.holders
  assert.deepEqual(ambiguous.map(({ meanings }) => meanings.map(({ title }) => title)), [["Green", "Red"]])
  // The revision in use then settles it.
  assert.deepEqual(look({ browsers: [capture({ dossier: { 0: 1 } })] })("dossier").holders[0].ambiguous, [])
})

test("an answer saved by place and one saved by id are the same record", () => {
  const at = look({
    browsers: [capture({ superjava: { q: { "0-0": 2 } } })],
    cloudFile: cloud({ superjava: { schemaVersion: 2, q: { "core.what-is-a-teapot": 2 } } }),
  })("superjava")
  assert.deepEqual(at.rows.filter(({ kind }) => kind === "status").map(({ outcome }) => outcome), ["same"])
})

test("nothing saved is dropped in silence", () => {
  const at = look({
    browsers: [capture({ vd: { done: { w0d0t0: 1893456000000, w9d9t9: 1 }, notes: { rb0_0: "3" }, extra: { a: 1 }, rev: { maze: { stage: 1, next: "2030-01-05" } } } })],
  })("vd")
  const [holder] = at.holders
  assert.deepEqual(holder.unmatched.map(({ key }) => key), ["task:w9d9t9"])
  assert.deepEqual(holder.unreadable.map(({ key }) => key), ["extra"])
  assert.deepEqual(at.rows.map(({ kind }) => kind), ["done", "score", "revision"])
  assert.equal(holder.saved, 5)
})

test("a page that cannot be read is named, and the others go on", () => {
  const path = file({
    format: "frostos-study-capture", version: 1, syncedWith: {},
    pages: { dossier: "{cut", studyplan: '{"0-1":1}' },
  })
  const at = look({ browsers: [path] })
  assert.equal(at("dossier").broken.length, 1)
  assert.deepEqual(outcomes(at("studyplan")), { "Tear down": "same" })
})

test("a pasted backup is previewed like any other source", () => {
  const at = look({
    backups: [`vd=${file({ done: { w0d0t0: 1 }, notes: {} })}`],
    cloudFile: cloud({ vd: { done: {}, notes: {} } }),
  })
  assert.deepEqual(at("vd").rows.map(({ outcome }) => outcome), ["confirm"])
})

test("a cut file is refused without quoting what is in it", () => {
  const path = file("SECRET {cut")
  assert.throws(() => look({ cloudFile: path }), ({ message }) => !message.includes("SECRET"))
})

test("files of two accounts are refused", () => {
  const other = cloud({ dossier: { 0: 1 } }, "someone-else")
  const browsers = [capture({ dossier: { 1: 1 } }, { synced: ["dossier"] })]
  assert.throws(() => look({ browsers, cloudFile: other }), /more than one account/)
})

test("a shallow checkout is refused, since old meanings would be missed", () => {
  const shallow = join(root, "shallow")
  execFileSync("git", ["clone", "-q", "--depth", "1", `file://${source}`, shallow])
  const browsers = [capture({ dossier: { 0: 1 } })]
  assert.throws(() => preview({ repository: shallow, revision: "HEAD", browsers }), /unshallow/)
})

test("the capture holds all nine pages, and never the sign-in", () => {
  const keys = readFileSync(join(here, "capture.js"), "utf8")
    .match(/PAGES = \{([^}]+)\}/)[1]
    .matchAll(/: "([^"]+)"/g)
  const stored = Object.fromEntries([...keys].map(([, key]) => [key, '{"0":1}']))
  Object.assign(stored, { "sb-project-auth-token": "TOKEN", "ess-synced:dossier": OWNER })
  const read = []
  let saved
  const names = vm.runInNewContext(readFileSync(join(here, "capture.js"), "utf8"), {
    localStorage: { getItem: (key) => (read.push(key), stored[key] ?? null) },
    location: { origin: "https://study.example" },
    document: { createElement: () => ({ click() {} }) },
    URL: { createObjectURL: (blob) => (saved = blob) },
    Blob: class { constructor([text]) { this.text = text } },
    Date,
  })
  assert.equal(names.length, 9)
  assert.deepEqual(Object.keys(JSON.parse(saved.text).pages), Object.keys(FILES))
  assert.ok(!saved.text.includes("TOKEN") && !read.some((key) => key.startsWith("sb-")))
  assert.equal(look({ browsers: [file(saved.text)] })("dossier").holders[0].synced, true)
})

test("the command prints counts only and keeps the details private", () => {
  const run = (out) =>
    spawnSync(process.execPath, [
      join(here, "preview.mjs"), "--source", source, "--revision", latest, "--out", out,
      "--browser", capture({ leave: { notes: { d1java: "SECRET NOTE" } } }),
    ], { encoding: "utf8" })
  const out = join(root, "private")
  const done = run(out)
  assert.equal(done.status, 0, done.stderr)
  assert.doesNotMatch(done.stdout, /SECRET NOTE/)
  const report = join(out, "report.md")
  assert.match(readFileSync(join(out, "preview.json"), "utf8"), /SECRET NOTE/)
  assert.match(readFileSync(report, "utf8"), /Mac app is not included/)
  if (process.platform !== "win32") assert.equal(statSync(report).mode & 0o777, 0o600)
  // A folder git would pick up is refused.
  const tracked = run(join(source, "out"))
  assert.equal(tracked.status, 1)
  assert.match(tracked.stderr, /private folder/)
})
