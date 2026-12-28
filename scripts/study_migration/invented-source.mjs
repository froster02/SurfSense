// A small Study source repository with the nine pages, saved the way the real
// ones save. Every page and answer in it is invented.

import { execFileSync } from "node:child_process"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { FILES } from "./content.mjs"

export const OWNER = "owner-0001"
export const root = mkdtempSync(join(tmpdir(), "study-"))
export const source = join(root, "source")

const git = (...args) =>
  execFileSync("git", ["-C", source, "-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], {
    encoding: "utf8",
  }).trim()

const script = (code) => `<html><script src="sync.js"></script><script>${code}</script></html>`

export function pages({ dossier = ["Red", "Green", "Blue"], javaIds = true } = {}) {
  const items = dossier.map((q) => ({ q }))
  return {
    dossier: script(`const patterns = ${JSON.stringify([{ name: "Colours", items }])}
      document.getElementById("x").innerHTML = "never needed"`),
    decsprint: script(`const ALL = [{ d: "2030-01-01", items: [
      { id: "2030-01-01:sd", html: "<b>Queue</b>" }, { id: "2030-01-01:lc0", html: "Maze" }] }]`),
    leave: script(`const PLAN = [{ name: "Base", blocks: { java: { topics: [{ id: "t-map", title: "Maps" }] } } }]`),
    phase2: script(`const BANKS = [{ name: "Bank", items: [{ q: "Why?" }] }], WORKED = [{ name: "Shop" }]
      const PLAN = [{ n: "Week", tasks: [{ t: "Read" }] }], STORIES = [{ t: "Outage" }]
      const STAR_FIELDS = [{ k: "s", label: "Situation" }], DOMAIN_FIELDS = [{ k: "flow", label: "Flow" }]
      const bankId = () => "bank.bank.why", workedId = () => "worked.shop", taskId = () => "task.week.read"
      const storyId = (s, f) => "story.outage." + f, domainId = (k) => "domain." + k`),
    sde2: script(`const PLAN = [{ tasks: [{ t: "Start" }] }], DSA = [{ items: [["Two sum", "E"]] }]
      const QUESTIONS = [{ q: "What is a heap?" }]`),
    studyplan: script(`const PLAN = [{ tasks: [{ x: "Deploy" }, { x: "Tear down" }] }]`),
    superjava: script(`const TOPICS = [{ name: "Core", items: [{ q: "What is a teapot?" }] }]
      ${javaIds ? 'function idOf() { return "core.what-is-a-teapot" }' : ""}`),
    sysdesign: `<label><input type="checkbox" data-id="sd_1" data-day="0"><span>Draw it</span></label>`,
    vd: script(`const ALL_TASKS = [{ id: "w0d0t0", title: "Solve 2", probs: ["maze"] }], P = { maze: { title: "Maze" } }
      const MOCKS = [["First mock"]], RUBRIC = ["Clear"]`),
  }
}

export function commit(content) {
  for (const [page, html] of Object.entries(content)) writeFileSync(join(source, FILES[page]), html)
  git("add", "-A")
  git("commit", "-qm", "pages")
  return git("rev-parse", "HEAD")
}

let files = 0
export const file = (value, name = `file-${++files}`) => {
  const path = join(root, `${name}.json`)
  writeFileSync(path, typeof value === "string" ? value : JSON.stringify(value))
  return path
}

export const capture = (saved, { synced = [], account = OWNER, name } = {}) =>
  file(
    {
      format: "frostos-study-capture",
      version: 1,
      pages: Object.fromEntries(Object.entries(saved).map(([p, s]) => [p, JSON.stringify(s)])),
      syncedWith: Object.fromEntries(synced.map((page) => [page, account])),
    },
    name
  )

export const cloud = (saved, account = OWNER) =>
  file(Object.entries(saved).map(([page, data]) => ({
    user_id: account, page, data, updated_at: "2030-01-02T00:00:00Z",
  })))

execFileSync("git", ["init", "-q", source])
export const latest = commit(pages())
