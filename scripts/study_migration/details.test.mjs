// Invented pages only, from invented-source.mjs.

import assert from "node:assert/strict"
import { rmSync } from "node:fs"
import { after, test } from "node:test"

import { studyExport } from "./export.mjs"
import { commit, latest, pages, root, source } from "./invented-source.mjs"
import { markdownOf } from "./markdown.mjs"
import { preview } from "./preview.mjs"

after(() => rmSync(root, { recursive: true, force: true }))

function shown(revision = latest) {
  const { file } = studyExport({ preview: preview({ repository: source, revision }), repository: source, owner: 7 })
  const topics = new Map(file.records.filter(({ type }) => type === "topic").map((topic) => [topic.id, topic]))
  return (title) => {
    const { id, type, goal, order, topic, answers, ...rest } = file.records.find(
      (record) => record.type === "question" && record.title === title
    )
    const { title: under, body: about } = topics.get(topic)
    return JSON.parse(JSON.stringify({ ...rest, under, about }))
  }
}

test("an item comes with its heading, answer, link, labels, day and minutes", () => {
  const item = shown()
  assert.deepEqual(item("What is a teapot?"), {
    title: "What is a teapot?", under: "Core", about: "- [Guide](https://example.invalid/guide)",
    tags: ["Medium", "Interview"], body: "- A pot", link: "https://example.invalid/teapot",
  })
  assert.deepEqual(item("Solve 2"), {
    title: "Solve 2", under: "Week 1: Graphs I", about: "- BFS", day: "2030-01-01", minutes: 75,
    tags: ["DSA"], body: "Graphs", link: "https://example.invalid/maze",
  })
  assert.deepEqual(item("7. Maze"), {
    title: "7. Maze", under: "Graphs", tags: ["Hard", "Shop", "Bank"], link: "https://example.invalid/maze",
  })
  assert.deepEqual(item("Closing check"), {
    title: "Closing check", under: "Day 1: Base", about: "Rebuild", day: "2030-01-01", minutes: 30,
    body: "Explain\n\n- Named it",
  })
  assert.deepEqual(item("Draw it"), {
    title: "Draw it", under: "Day 1", tags: ["Schedule"], body: "On paper",
  })
  assert.deepEqual(item("Queue"), {
    title: "Queue", under: "WEEK 0: Warm-up", about: "Learn", day: "2030-01-01", tags: ["HLD", "Light day"], body: "Out loud",
  })
  assert.equal(item("Deploy").tags[0], "Trap")
  assert.equal(item("Red").under, "Colours & more")
  assert.equal(item("Shop").body, "First\n\n### Clarify\n\n- Who?")
})

test("several links stay with the text, and a link inside the old page goes", () => {
  const item = shown()
  assert.deepEqual([item("Pick two").body, item("Pick two").link], [
    "Timed\n\n- [A](https://example.invalid/a)\n- [B](https://example.invalid/b)", undefined,
  ])
  assert.deepEqual([item("Cards").body, item("Cards").link], ["Cache\\<K,V>", undefined])
})

test("text from a page is never HTML, and never markup it did not have", () => {
  const item = shown()
  assert.equal(item("Why?").body, "- Use `a_b` \\<T>\n- **Always**")
  assert.equal(item("Maps<K,V>").body, "Buckets, not \\*trees\\*")
  assert.equal(markdownOf('<img src=x onerror="go()">'), '\\<img src=x onerror="go()">')
  assert.equal(markdownOf('<a href="javascript:go()">Go</a>'), "Go")
  assert.equal(markdownOf("&lt;script&gt;"), "\\<script>")
})

test("a link that is no web address is left out", () => {
  const odd = pages()
  odd.superjava = odd.superjava.replace("https://example.invalid/teapot", "javascript:go()")
  assert.equal(shown(commit(odd))("What is a teapot?").link, undefined)
})

test("an item that the page shows in no known way stops the export", () => {
  const changed = pages()
  changed.sde2 = changed.sde2.replace("const QUESTIONS", "const TYPE = 1; let QUESTIONS")
  changed.sysdesign += '<label><input type="checkbox" data-id="sd_2">Bare</label>'
  assert.doesNotThrow(() => shown(commit(changed)))
  changed.decsprint = changed.decsprint.replace('days: [{ d: "2030-01-01" }]', "days: []")
  assert.throws(() => shown(commit(changed)), /not known here/)
})
