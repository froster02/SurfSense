// Shows what moving the Study progress would do, and changes nothing.
// Usage and safety: README.md. What it prints holds counts only; the questions,
// notes and answers go into the two private files.

import { execFileSync } from "node:child_process"
import { chmodSync, mkdirSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { parseArgs } from "node:util"

import { compare } from "./compare.mjs"
import { contentOf, FILES } from "./content.mjs"
import { meaningsOf } from "./history.mjs"
import { recordsOf } from "./records.mjs"
import { report } from "./report.mjs"
import { readSources } from "./sources.mjs"

// The revision docs/proposals/frostos/README.md pins.
const PIN = "9a02590a576d906e70804724bdda542ca579f58f" // pragma: allowlist secret (a public commit id)

/** One source's records under content ids, and what has no single id. */
function mapped(page, state, meanings) {
  const { records, unreadable } = recordsOf(page, state)
  const byId = new Map()
  const ambiguous = []
  const unmatched = []
  for (const { kind, key, value } of records) {
    if (kind === "setting") {
      byId.set(`${page}/${key}`, { kind, value })
      continue
    }
    const known = meanings.get(key) ?? []
    if (known.length > 1) ambiguous.push({ kind, key, value, meanings: known })
    else if (!known.length) unmatched.push({ kind, key, value })
    else {
      const id = `${known[0].id}/${kind}`
      const before = byId.get(id)
      // Java answers saved both by position and by id, with different states.
      if (before && JSON.stringify(before.value) !== JSON.stringify(value)) {
        ambiguous.push({ kind, key, value, alsoSaved: before.value, meanings: known })
      } else byId.set(id, { kind, value, title: known[0].title })
    }
  }
  return { records: byId, ambiguous, unmatched, unreadable, saved: records.length + unreadable.length }
}

export function preview({ repository, revision = PIN, ...files }) {
  const sources = readSources(files)
  const pages = Object.keys(FILES).map((page) => {
    const meanings = meaningsOf(page, repository, revision)
    const holders = sources
      .filter((source) => source.pages[page])
      .map((source) => {
        const { state, synced, updatedAt } = source.pages[page]
        const { label, kind } = source
        return { label, kind, synced, updatedAt, ...mapped(page, state, meanings) }
      })
    const titles = new Map(
      holders.flatMap(({ records }) => [...records].map(([id, { title }]) => [id, title]))
    )
    return {
      page,
      file: FILES[page],
      rows: compare(holders).map((row) => ({ ...row, title: titles.get(row.id) ?? row.id })),
      holders: holders.map(({ records, ...holder }) => ({
        ...holder,
        counts: Object.fromEntries(
          Object.entries(Object.groupBy([...records.values()], ({ kind }) => kind)).map(
            ([kind, list]) => [kind, list.length]
          )
        ),
      })),
      notCaptured: sources.filter((source) => !source.pages[page]).map(({ label }) => label),
      broken: sources.filter((source) => source.broken.includes(page)).map(({ label }) => label),
    }
  })
  return { revision, sources: sources.map(({ label, kind }) => ({ label, kind })), pages }
}

/** Private answers never land where git could pick them up. */
function refuseTracked(directory) {
  let inside
  try {
    inside = execFileSync("git", ["-C", directory, "rev-parse", "--is-inside-work-tree"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim()
  } catch {
    return
  }
  if (inside !== "true") return
  try {
    execFileSync("git", ["-C", directory, "check-ignore", "-q", join(directory, "preview.json")])
  } catch {
    throw new Error("--out is inside a git repository that does not ignore it; choose a private folder")
  }
}

function main() {
  const { values } = parseArgs({
    options: {
      source: { type: "string" },
      revision: { type: "string" },
      browser: { type: "string", multiple: true, default: [] },
      backup: { type: "string", multiple: true, default: [] },
      cloud: { type: "string" },
      out: { type: "string" },
    },
  })
  if (!values.source || !values.out || !(values.browser.length || values.backup.length || values.cloud)) {
    throw new Error("Needs --source, --out and at least one --browser, --backup or --cloud; see README.md")
  }
  const out = resolve(values.out)
  mkdirSync(out, { recursive: true, mode: 0o700 })
  refuseTracked(out)
  const result = preview({
    repository: values.source,
    revision: values.revision,
    browsers: values.browser,
    backups: values.backup,
    cloudFile: values.cloud,
  })
  const { counts, markdown } = report(result)
  for (const [name, text] of [
    ["preview.json", `${JSON.stringify(result, null, 2)}\n`],
    ["report.md", markdown],
  ]) {
    const path = join(out, name)
    writeFileSync(path, text, { mode: 0o600 })
    chmodSync(path, 0o600)
  }
  console.table(counts)
  console.log(`Private details: ${join(out, "report.md")}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
