// What a saved key has meant over the life of its page. Four pages save by
// position, so a key means what stood there when it was saved, and that moment
// is not recorded anywhere.

import { execFileSync } from "node:child_process"

import { contentOf, FILES } from "./content.mjs"

const git = (repository, ...args) =>
  execFileSync("git", ["-C", repository, ...args], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  })

export const pageAt = (page, repository, revision) =>
  git(repository, "show", `${revision}:${FILES[page]}`)

/** Saved key to { id, title } at one revision. */
export const contentAt = (page, repository, revision) =>
  contentOf(page, pageAt(page, repository, revision))

/** Saved key to its meanings, newest first; more than one is a question for the owner. */
export function meaningsOf(page, repository, revision) {
  if (git(repository, "rev-parse", "--is-shallow-repository").trim() === "true") {
    throw new Error("The source checkout is shallow; run git fetch --unshallow in it first")
  }
  const file = FILES[page]
  const revisions = git(repository, "log", "--format=%H", revision, "--", file)
    .split("\n")
    .filter(Boolean)
  if (!revisions.length) throw new Error(`${file} is not in the source at ${revision}`)
  const meanings = new Map()
  for (const commit of revisions) {
    // A revision that removed the page has no content to read.
    if (!git(repository, "ls-tree", commit, "--", file)) continue
    for (const [key, { id, title }] of contentAt(page, repository, commit)) {
      const known = meanings.get(key) ?? []
      if (!known.some((meaning) => meaning.title === title)) {
        known.push({ id, title, lastSeen: commit })
      }
      meanings.set(key, known)
    }
  }
  return meanings
}
