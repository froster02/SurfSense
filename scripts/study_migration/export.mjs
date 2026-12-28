// Turns a preview and the owner's answers into the file FrostOS imports
// (docs/architecture/study-store.md). Usage and safety: README.md.

import { createHash } from "node:crypto"
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { parseArgs } from "node:util"

import { contentOf, FILES } from "./content.mjs"
import { questionsOf, settle, toAnswer } from "./decisions.mjs"
import { detailsOf } from "./details.mjs"
import { GOALS } from "./goals.mjs"
import { pageAt } from "./history.mjs"
import { materialsOf } from "./materials.mjs"
import { refuseTracked } from "./private-folder.mjs"
import { answersTo } from "./records.mjs"

const EARLIER = "No longer on the page"

/** The same for the same thing in every export, and says nothing about it. */
const name = (type, ...parts) =>
  `${type}-${createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 32)}`

function contentRecords(page, repository, revision, order) {
  const goal = name("goal", page)
  const records = [{ id: goal, type: "goal", ...GOALS[page], order }]
  const topics = new Map()
  const items = new Map()
  const add = (id, { under, ...shown }, type = "question") => {
    if (items.has(id)) return
    if (!topics.has(under.title)) {
      const topic = name("topic", page, under.title)
      topics.set(under.title, topic)
      records.push({ id: topic, type: "topic", goal, ...under, order: topics.size - 1 })
    }
    items.set(id, name(type, id))
    records.push({
      id: items.get(id),
      type,
      goal,
      topic: topics.get(under.title),
      ...shown,
      order: items.size - 1,
    })
  }
  const html = pageAt(page, repository, revision)
  const content = contentOf(page, html)
  const details = new Map(
    [...detailsOf(page, html)].map(([key, shown]) => [content.get(key)?.id, shown])
  )
  for (const { id } of content.values()) {
    if (!details.has(id)) throw new Error(`${FILES[page]} shows ${id} in a way that is not known here`)
    add(id, { answers: answersTo(page, id.split("/")[1]), ...details.get(id) })
  }
  for (const shown of materialsOf(page, html)) {
    const id = `${page}/material/${JSON.stringify([shown.under.title, shown.title])}`
    if (items.has(id)) throw new Error(`${FILES[page]} has two texts under one name`)
    add(id, shown, "material")
  }
  return { records, items, add }
}

/** Named after its item, so that every device gives the same answer the same name. */
function answerRecord({ kind, value }, item) {
  const id = `${kind}-${item}`
  if (kind === "note") return { id, type: "note", item, text: value }
  if (kind === "revision") {
    return { id, type: "revision", item, stage: value.stage, next: value.next }
  }
  return { id, type: "progress", item, kind, value }
}

// Ticked is true, 1 or, on one page, the time of the tick. The time says most.
const settled = (kind, values) => {
  if (!["done", "star", "closed"].includes(kind)) return values[0].value
  const times = values.map(({ value }) => Number(value)).filter((time) => time > 1)
  return times.length ? Math.max(...times) : true
}

/** Record id to the one answer to keep. */
function answersOf({ pages }, { taken, doubted }) {
  const answers = new Map()
  for (const { id, kind, title, outcome, values } of pages.flatMap(({ rows }) => rows)) {
    if (kind === "setting" || doubted.has(id)) continue
    if (outcome === "same" || outcome === "add") {
      answers.set(id, { id, kind, title, value: settled(kind, values) })
    }
  }
  for (const { from, ...answer } of taken) {
    const kept = { ...answer, value: settled(answer.kind, [answer]) }
    const before = answers.get(answer.id)
    if (before && JSON.stringify(before.value) !== JSON.stringify(kept.value)) {
      throw new Error(`${from} gives a question another answer than it already has. Choose "none" there, or the same answer`)
    }
    answers.set(answer.id, kept)
  }
  return answers
}

export function studyExport({ preview, answered = {}, repository, owner }) {
  const questions = questionsOf(preview)
  const decided = settle(questions, answered)
  if (decided.open) return { open: decided.open, questions }
  const answers = answersOf(preview, decided)
  const records = Object.keys(FILES).flatMap((page, order) => {
    const content = contentRecords(page, repository, preview.revision, order)
    for (const answer of answers.values()) {
      if (!answer.id.startsWith(`${page}/`)) continue
      const item = answer.id.slice(0, -answer.kind.length - 1)
      content.add(item, {
        title: answer.title,
        under: { title: EARLIER },
        answers: answersTo(page, item.split("/")[1]),
      })
      content.records.push(answerRecord(answer, content.items.get(item)))
    }
    return content.records
  })
  return { open: 0, file: { format: "frostos-study-1", owner, records } }
}

function keep(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 })
  chmodSync(path, 0o600)
}

function main() {
  const { values } = parseArgs({
    options: {
      source: { type: "string" },
      preview: { type: "string" },
      owner: { type: "string" },
    },
  })
  if (!values.source || !values.preview || !/^[1-9]\d*$/.test(values.owner ?? "")) {
    throw new Error("Needs --source, --preview and --owner, a GitHub account number; see README.md")
  }
  const folder = dirname(resolve(values.preview))
  const names = ["decisions.json", "export.json"]
  refuseTracked(folder, names)
  const [decisions, out] = names.map((file) => join(folder, file))
  const read = (path) => {
    try {
      return JSON.parse(readFileSync(path, "utf8"))
    } catch {
      throw new Error(`${path} cannot be read as JSON`)
    }
  }
  const shown = read(values.preview)
  if (!shown.revision || !Array.isArray(shown.pages)) throw new Error("--preview is not a preview.json of preview.mjs")
  const answered = existsSync(decisions) ? read(decisions) : {}
  const result = studyExport({
    preview: shown,
    answered,
    repository: values.source,
    owner: Number(values.owner),
  })
  if (result.open) {
    keep(decisions, toAnswer(result.questions, answered))
    throw new Error(`Unanswered: ${result.open}. Fill in "choose" in ${decisions} and run this again.`)
  }
  keep(out, result.file)
  console.table(
    Object.fromEntries(
      Object.entries(Object.groupBy(result.file.records, ({ type }) => type)).map(([type, list]) => [
        type,
        { records: list.length },
      ])
    )
  )
  console.log(`Private export: ${out}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
