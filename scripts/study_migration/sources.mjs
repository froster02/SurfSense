// Reads the captures and the cloud rows, and refuses a mix of accounts.

import { readFileSync } from "node:fs"
import { basename } from "node:path"

import { FILES } from "./content.mjs"

const PAGES = Object.keys(FILES)

function json(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"))
  } catch {
    // The parser's own message quotes the file, and its answers are private.
    throw new Error(`${basename(path)} cannot be read as JSON`)
  }
}

/** A browser profile: what capture.js saved. A page's text stays as it was. */
function browser(path) {
  const capture = json(path)
  if (capture.format !== "frostos-study-capture" || capture.version !== 1) {
    throw new Error(`${basename(path)} is not a capture made by capture.js`)
  }
  const pages = {}
  const broken = []
  for (const page of PAGES) {
    const saved = capture.pages[page]
    if (saved === null || saved === undefined) continue
    try {
      pages[page] = { state: JSON.parse(saved), synced: Boolean(capture.syncedWith?.[page]) }
    } catch {
      broken.push(page)
    }
  }
  const accounts = new Set(Object.values(capture.syncedWith ?? {}).filter(Boolean))
  return { label: basename(path, ".json"), kind: "browser", pages, broken, accounts }
}

/** The owner's rows of user_progress, as a list of { user_id, page, data, updated_at }. */
function cloud(path) {
  const rows = json(path)
  if (!Array.isArray(rows) || rows.some((row) => !row?.user_id || !row.page)) {
    throw new Error(`${basename(path)} must be a list of rows with user_id, page, data`)
  }
  const pages = {}
  for (const { page, data, updated_at } of rows) {
    if (!PAGES.includes(page)) continue
    if (pages[page]) throw new Error(`${basename(path)} holds ${page} more than once`)
    pages[page] = {
      state: typeof data === "string" ? JSON.parse(data) : data,
      synced: true,
      updatedAt: updated_at ?? null,
    }
  }
  const accounts = new Set(rows.map((row) => row.user_id))
  return { label: "cloud", kind: "cloud", pages, broken: [], accounts }
}

/** "vd=file": the text or file one page's own backup or export button gave. */
function backup(argument) {
  const [page, path] = argument.split(/=(.*)/s)
  if (!PAGES.includes(page) || !path) {
    throw new Error(`--backup needs page=file, with one of: ${PAGES.join(", ")}`)
  }
  // It does not say whether its browser had synced, so a gap is asked about.
  return {
    label: `${page} backup ${basename(path, ".json")}`,
    kind: "browser",
    pages: { [page]: { state: json(path), synced: true } },
    broken: [],
    accounts: new Set(),
  }
}

export function readSources({ browsers = [], backups = [], cloudFile }) {
  const sources = [
    ...browsers.map(browser),
    ...backups.map(backup),
    ...(cloudFile ? [cloud(cloudFile)] : []),
  ]
  if (new Set(sources.map(({ label }) => label)).size < sources.length) {
    throw new Error("Two captures share a file name; rename one after its Brave profile")
  }
  if (new Set(sources.flatMap(({ accounts }) => [...accounts])).size > 1) {
    throw new Error("The files belong to more than one account; nothing was compared")
  }
  return sources
}
