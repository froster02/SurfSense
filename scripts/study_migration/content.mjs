// What each saved key stands for in one revision of a Study page.
// The page's own code runs to build its lists, so nothing is copied from the
// private source repository into this one.

import { createHash } from "node:crypto"
import vm from "node:vm"

const plain = (html) =>
  String(html ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()

/** An id that depends on the text, not on its place, and does not reveal it. */
export function contentId(page, section, text) {
  const hash = createHash("sha256").update(plain(text)).digest("hex").slice(0, 12)
  return `${page}/${section}/${hash}`
}

// Enough of a browser for the pages' start-up code: every lookup gives another
// stand-in. A list that is built before the first failure is still readable.
function standIn() {
  const target = () => {}
  const proxy = new Proxy(target, {
    get(_, name) {
      if (name === Symbol.toPrimitive) return () => ""
      if (name === Symbol.iterator) return () => [][Symbol.iterator]()
      if (name === "length") return 0
      return proxy
    },
    set: () => true,
    apply: () => proxy,
    construct: () => proxy,
  })
  return proxy
}

function run(html) {
  const page = standIn()
  const context = vm.createContext({
    window: page,
    document: page,
    navigator: page,
    location: page,
    Chart: page,
    ESS: page,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    addEventListener() {},
    getComputedStyle: () => page,
    setTimeout() {},
    setInterval() {},
    clearTimeout() {},
    clearInterval() {},
    console: { log() {}, warn() {}, error() {} },
  })
  for (const [, code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    try {
      vm.runInContext(code, context, { timeout: 5000 })
    } catch {
      // The lists above the failure are read below; a missing one is an error there.
    }
  }
  return (expression) => vm.runInContext(expression, context, { timeout: 5000 })
}

const at = (section, key) => `${section}:${key}`

// Each page gives [saved key, text, the id the page itself uses if it has one,
// "position" if this key is an older one for the item just given].
const PAGES = {
  dossier: {
    file: "index.html",
    *items(read) {
      let position = 0
      for (const pattern of read("patterns")) {
        for (const item of pattern.items) yield [at("", position++), item.q]
      }
    },
  },
  decsprint: {
    file: "dec-sprint.html",
    // The date is fixed, the number of the problem within the day is a position.
    *items(read) {
      for (const day of read("ALL")) {
        for (const item of day.items) yield [at("", item.id), `${day.d} ${plain(item.html)}`]
      }
    },
  },
  leave: {
    file: "leave.html",
    *items(read) {
      for (const [index, day] of read("PLAN").entries()) {
        const name = `d${index + 1}`
        yield [at("day", name), day.name, name]
        yield [at("block", `${name}check`), `${day.name}: closing check`, `${name}check`]
        for (const [block, { topics }] of Object.entries(day.blocks)) {
          yield [at("block", name + block), `${day.name}: ${block}`, name + block]
          for (const topic of topics) yield [at("topic", topic.id), topic.title, topic.id]
        }
      }
    },
  },
  phase2: {
    file: "phase2.html",
    *items(read) {
      for (const [b, bank] of read("BANKS").entries()) {
        for (const [i, item] of bank.items.entries()) {
          const id = read(`bankId(${b},${i})`)
          yield [at("q", id), item.q, id]
        }
      }
      for (const [w, worked] of read("WORKED").entries()) {
        const id = read(`workedId(${w})`)
        yield [at("q", id), worked.name, id]
      }
      for (const [p, phase] of read("PLAN").entries()) {
        for (const [t, task] of phase.tasks.entries()) {
          const id = read(`taskId(${p},${t})`)
          yield [at("day", id), task.t, id]
        }
      }
      for (const [s, story] of read("STORIES").entries()) {
        for (const field of read("STAR_FIELDS")) {
          const id = read(`storyId(${s},${JSON.stringify(field.k)})`)
          yield [at("notes", id), `${story.t}: ${field.label}`, id]
        }
      }
      for (const field of read("DOMAIN_FIELDS")) {
        const id = read(`domainId(${JSON.stringify(field.k)})`)
        yield [at("notes", id), field.label, id]
      }
    },
  },
  sde2: {
    file: "sde2.html",
    *items(read) {
      for (const [w, week] of read("PLAN").entries()) {
        for (const [t, task] of week.tasks.entries()) yield [at("tasks", `${w}-${t}`), task.t]
      }
      for (const [g, group] of read("DSA").entries()) {
        for (const [i, item] of group.items.entries()) yield [at("dsa", `${g}-${i}`), item[0]]
      }
      for (const [i, item] of read("QUESTIONS").entries()) yield [at("q", i), item.q]
    },
  },
  studyplan: {
    file: "study-plan.html",
    *items(read) {
      for (const [w, week] of read("PLAN").entries()) {
        for (const [t, task] of week.tasks.entries()) yield [at("", `${w}-${t}`), task.x]
      }
    },
  },
  superjava: {
    file: "superjava.html",
    // Saved by position at first, by the page's own id since.
    *items(read) {
      const named = read("typeof idOf === 'function'")
      for (const [t, topic] of read("TOPICS").entries()) {
        for (const [i, item] of topic.items.entries()) {
          const id = named ? read(`idOf(${t},${i})`) : undefined
          if (id) yield [at("q", id), item.q, id]
          yield [at("q", `${t}-${i}`), item.q, id, "position"]
        }
      }
    },
  },
  sysdesign: {
    file: "sysdesign.html",
    *items(_, html) {
      const box =
        /<input type="checkbox" data-id="([^"]+)"[^>]*>([\s\S]*?)<\/label>/g
      for (const [, id, label] of html.matchAll(box)) yield [at("", id), label, id]
    },
  },
  vd: {
    file: "vd.html",
    // A task's id is its week, day and place in the day.
    *items(read) {
      for (const task of read("ALL_TASKS")) {
        const problems = (task.probs ?? []).join(" ")
        yield [at("task", task.id), `${task.id.split("t")[0]} ${task.title} ${task.desc ?? ""} ${problems}`]
      }
      for (const [slug, problem] of Object.entries(read("P"))) {
        yield [at("problem", slug), problem.title, slug]
      }
      for (const [m, mock] of read("MOCKS").entries()) {
        for (const [r, row] of read("RUBRIC").entries()) {
          yield [at("rubric", `rb${m}_${r}`), `mock ${m + 1}: ${row} ${plain(JSON.stringify(mock))}`]
        }
      }
    },
  },
}

export const FILES = Object.fromEntries(
  Object.entries(PAGES).map(([page, { file }]) => [page, file])
)

/** Saved key to { id, title }, for one page at one revision. */
export function contentOf(page, html) {
  const items = new Map()
  const seen = new Map()
  for (const [key, text, ownId, older] of PAGES[page].items(run(html), html)) {
    const section = key.split(":")[0] || "item"
    let id = ownId ? `${page}/${section}/${ownId}` : contentId(page, section, text)
    // The same text twice on a page is two items; the later one says so.
    const times = (seen.get(id) ?? 0) + (ownId && older ? 0 : 1)
    seen.set(id, times)
    if (times > 1) id += `~${times}`
    items.set(key, { id, title: plain(text) })
  }
  if (!items.size) throw new Error(`${PAGES[page].file} gave no items; the page has changed`)
  return items
}
