// One page's saved progress as single records, each with the key it was saved
// under. Nothing is dropped: what is not understood is returned as such.

const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value)

const flag = (value) => value === true || value === 1
const status = (value) => [1, 2, 3].includes(value)
const text = (value) => typeof value === "string"
const minutes = (value) => Number.isInteger(value) && value > 0
// vd.html saves when a task was ticked, the only page that keeps a time.
const moment = (value) => flag(value) || (Number.isInteger(value) && value > 1e12)
const revision = (value) =>
  isObject(value) && Number.isInteger(value.stage) && text(value.next)

// Part of the saved object, kind of record, the section of content.mjs that
// names its keys, and what a value must look like.
const PARTS = {
  phase2: {
    q: ["status", "q", status],
    day: ["done", "day", flag],
    notes: ["note", "notes", text],
  },
  sde2: {
    tasks: ["done", "tasks", flag],
    dsa: ["done", "dsa", flag],
    q: ["status", "q", status],
  },
  superjava: { q: ["status", "q", status] },
  leave: {
    done: ["done", "topic", flag],
    rate: ["rating", "topic", status],
    notes: ["note", "block", text],
    mins: ["minutes", "block", minutes],
    closed: ["closed", "day", flag],
    deal: ["problem", "topic", text],
  },
  vd: {
    done: ["done", "task", moment],
    notes: ["note", "task", text],
    rev: ["revision", "problem", revision],
  },
}

/** The kinds of answer that the items of one section take. */
export function answersTo(page, section) {
  if (!PARTS[page]) return ["done"]
  if (section === "rubric") return ["score"]
  return Object.values(PARTS[page]).flatMap(([kind, named]) => (named === section ? [kind] : []))
}

// Written by the pages for themselves, not progress.
const NOT_PROGRESS = {
  phase2: ["schemaVersion"],
  superjava: ["schemaVersion"],
  vd: ["flashIdx", "theme"],
}

function* flat(page, state) {
  for (const [key, value] of Object.entries(state)) {
    if (page === "decsprint" && key.startsWith("star:")) {
      yield { kind: "star", key: `:${key.slice(5)}`, value, ok: flag(value) }
    } else {
      yield { kind: "done", key: `:${key}`, value, ok: flag(value) }
    }
  }
}

function* parted(page, state) {
  for (const [part, saved] of Object.entries(state)) {
    if (NOT_PROGRESS[page]?.includes(part)) {
      yield { kind: "setting", key: `setting:${part}`, value: saved, ok: true }
      continue
    }
    const known = PARTS[page][part]
    if (!known || !isObject(saved)) {
      yield { kind: "unknown", key: part, value: saved, ok: false }
      continue
    }
    const [kind, section, valid] = known
    for (const [key, value] of Object.entries(saved)) {
      const rubric = page === "vd" && part === "notes" && /^rb\d+_\d+$/.test(key)
      yield {
        kind: rubric ? "score" : kind,
        key: `${rubric ? "rubric" : section}:${key}`,
        value,
        ok: valid(value),
      }
    }
  }
}

// The pages delete a key to clear it, but the first sync can bring one back
// empty. An empty value says the same as none.
const isEmpty = (value) =>
  value === null || value === false || value === 0 || value === "" ||
  (isObject(value) && !Object.keys(value).length)

/** { records, unreadable }: every saved value is in one of the two. */
export function recordsOf(page, state) {
  if (!isObject(state)) {
    return { records: [], unreadable: [{ kind: "unknown", key: "", value: state }] }
  }
  // sysdesign.html also accepts this older wrapper.
  const saved = page === "sysdesign" && isObject(state.tasks) ? state.tasks : state
  const records = []
  const unreadable = []
  for (const { ok, ...record } of (PARTS[page] ? parted : flat)(page, saved)) {
    if (isEmpty(record.value)) continue
    ;(ok ? records : unreadable).push(record)
  }
  return { records, unreadable }
}
