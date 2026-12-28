// Invented pages only, from invented-source.mjs.

import assert from "node:assert/strict"
import { rmSync } from "node:fs"
import { after, test } from "node:test"

import { studyExport } from "./export.mjs"
import { commit, latest, pages, root, source } from "./invented-source.mjs"
import { preview } from "./preview.mjs"

after(() => rmSync(root, { recursive: true, force: true }))

function materials(revision = latest) {
  const { file } = studyExport({ preview: preview({ repository: source, revision }), repository: source, owner: 7 })
  const titles = new Map(file.records.map(({ id, title }) => [id, title]))
  return file.records
    .filter(({ type }) => type === "material")
    .map(({ topic, title, tags, link, body }) => [titles.get(topic), title, tags, link, body])
}

test("what a page shows to read comes along", () => {
  const url = "https://example.invalid"
  assert.deepEqual(materials(), [
    ["Problems to deal", "7. Maze", undefined, `${url}/maze`, undefined],
    ["Frameworks", "Five", ["Official", "design"], undefined, "A spine\n\n- **Ask**"],
    ["Cheat sheets", "Codes", ["Reported"], undefined,
      "| Code | Use |\n| --- | --- |\n| **1\\|2** | a \\< b |\n\n```\na -> *b*\n```\n\nSay it"],
    ["Pitfalls", "Haste", ["Official"], undefined, "- Wait"],
    ["Production scenarios", "It is slow?", undefined, undefined, "- Look"],
    ["High-level design", "Links", ["Shop"], `${url}/links`, "- Ids"],
    ["Low-level design", "Garage", undefined, undefined, "- Spots"],
    ["Flash cards: Maps", "What is Map<K,V>?", ["Flash card"], undefined, "A table"],
    ["Resources", "Reading", undefined, undefined, `- [One](${url}/one)`],
    ["Tips", "Rest", undefined, undefined, "Sleep"],
    ["Market", "News", undefined, `${url}/source`, "Quiet"],
  ])
})

test("two texts under one name stop the export instead of losing one", () => {
  const twice = pages()
  twice.vd = twice.vd.replace('TIPS = [["Rest", "Sleep"]]', 'TIPS = [["Rest", "Sleep"], ["Rest", "Walk"]]')
  assert.throws(() => materials(commit(twice)), /two texts/)
})
