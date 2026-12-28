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
  const items = dossier.map((q) => ({ q, d: "E", f: "—", must: q === "Red" }))
  return {
    dossier: script(`const patterns = ${JSON.stringify([{ name: "Colours &amp; more", pct: "30%", items }])}
      document.getElementById("x").innerHTML = "never needed"`),
    decsprint: script(`const WEEKS = [{ n: "WEEK 0", t: "Warm-up", goal: "Learn", days: [{ d: "2030-01-01" }] }]
      const ALL = [{ d: "2030-01-01", light: true, items: [
      { id: "2030-01-01:sd", html: '<span class="chip HLD">HLD</span><b>Queue</b><small>Out loud</small>' },
      { id: "2030-01-01:lc0", star: true, html: '<span class="chip LC">LC</span><a href="https://example.invalid/maze" target="_blank">Maze</a><small>Graph</small>' },
      { id: "2030-01-01:lc1", star: true, html: 'Pick two · <a href="https://example.invalid/a">A ↗</a> · <a href="https://example.invalid/b">B ↗</a><small>Timed</small>' }] }]`),
    leave: script(`const LC = (s) => "https://example.invalid/" + s, DEALS = [[7, "Maze", "maze"]]
      const BLOCKS = { java: "Java" }, PLAN = [{ name: "Base", goal: "Rebuild", date: "2030-01-01",
      check: { mins: 30, ask: "Explain", rubric: ["Named it"] },
      blocks: { java: { mins: 90, topics: [{ id: "t-map", title: "Maps<K,V>", k: "Buckets, not *trees*", opt: 1, deal: 1 }] } } }]`),
    phase2: script(`const BANKS = [{ name: "Bank", tier: "custom", items: [{ q: "Why?", d: "H", off: true, a: ["Use <code>a_b</code> &lt;T&gt;", "<b>Always</b>"] }] }]
      const WORKED = [{ name: "Shop", tier: "official", round: "Design", note: "First", blocks: [{ h: "Clarify", items: ["Who?"] }] }]
      const PLAN = [{ n: "Week", date: "Mon", focus: "Basics", tasks: [{ t: "Read", tag: "ops" }] }]
      const STORIES = [{ t: "Outage", p: "Ownership", prompt: "What broke?" }]
      const STAR_FIELDS = [{ k: "s", label: "Situation", hint: "short" }]
      const DOMAIN_FIELDS = [{ k: "flow", label: "Flow", hint: "steps", ph: "e.g. one" }]
      const FRAMEWORKS = [{ name: "Five", tier: "official", tag: "design", sub: "A spine", steps: ["<b>Ask</b>"] }]
      const CHEATS = [{ name: "Codes", tier: "reported", html: '<table class="t"><tr><th>Code</th><th>Use</th></tr><tr><td><b>1|2</b></td><td>a &lt; b</td></tr></table><pre><code>a -&gt; *b*</code></pre><div style="x">Say it</div>' }]
      const PITFALLS = [{ name: "Haste", tier: "official", items: ["Wait"] }]
      const bankId = () => "bank.bank.why", workedId = () => "worked.shop", taskId = () => "task.week.read"
      const storyId = (s, f) => "story.outage." + f, domainId = (k) => "domain." + k`),
    sde2: script(`const PLAN = [{ w: "Week 1", title: "Core", focus: "Heaps", tasks: [{ d: "D1", t: "Start" }] }]
      const DSA = [{ p: "Arrays", items: [["Two sum", "E"]] }]
      const QUESTIONS = [{ c: "Java", s: "F", q: "What is a heap?" }]`),
    studyplan: script(`const PLAN = [{ n: "Week 01", t: "Base", goal: "Runs", tasks: [{ x: "Deploy", s: "Twice", trap: 1 }, { x: "Tear down" }] }]`),
    superjava: script(`const TOPICS = [{ name: "Core", links: [{ t: "Guide", url: "https://example.invalid/guide" }],
      items: [{ q: "What is a teapot?", d: "M", iv: true, a: ["A pot"], url: "https://example.invalid/teapot" }] }]
      ${javaIds ? 'function idOf() { return "core.what-is-a-teapot" }' : ""}`),
    sysdesign: `<h2>Day 1</h2><h3 class="sec">Schedule</h3>
      <label><input type="checkbox" data-id="sd_1" data-day="0"><span>Draw it<small>On paper</small></span></label>`,
    vd: script(`const LC = (s) => "https://example.invalid/" + s, TYPE = { dsa: "DSA", java: "Java" }
      const P = { maze: { n: 7, title: "Maze", d: "H", pat: "Graphs", co: "Shop, Bank" } }
      const tasks = [
        { id: "w0d0t0", type: "dsa", mins: 75, title: "Solve 2", desc: "Graphs", probs: ["maze"] },
        { id: "w0d0t1", type: "java", mins: 20, title: "Cards", desc: "Cache<K,V>", links: [["Open", "#java"]] }]
      const SCHEDULE = [{ w: 0, W: { name: "Graphs I", dsa: "BFS" }, days: [{ date: new Date(2030, 0, 1), tasks }] }]
      const SCENARIOS = [{ q: "It is slow?", h: ["Look"] }], HLD = [{ t: "Links", co: "Shop", u: "https://example.invalid/links", k: ["Ids"] }]
      const LLD = [{ t: "Garage", k: ["Spots"] }], FLASH = [["Maps", "What is Map<K,V>?", "A table"]]
      const RESOURCES = [["Reading", [["One", "https://example.invalid/one"]]]], TIPS = [["Rest", "Sleep"]]
      const PULSE = [{ t: "News", p: "Quiet", s: [["Source", "https://example.invalid/source"]] }]
      const ALL_TASKS = tasks, MOCKS = [["Sunday", "First mock", "Out loud"]], RUBRIC = ["Clear"]`),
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
