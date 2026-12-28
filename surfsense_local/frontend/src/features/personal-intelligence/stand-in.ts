import { vi } from "vitest"

import contract from "../../../../backend/tests/unit/personal_intelligence/facts_contract.json"

// The backend as other windows may also change it. The facts are the reply its
// own tests pin, so a test here fails when the two sides stop agreeing.

export type Id = keyof typeof contract
export { contract }
type Source = {
  connection: string | null
  allowed: boolean
  revision: string | null
  network: boolean
}

/** Answers settings and facts by the rules of the real routes. */
export function serve(changes: Partial<Record<Id, Partial<Source>>> = {}) {
  let given = 0
  /** Each permission is a new one, also for the same account. */
  const permission = (allowed: boolean) => ({
    allowed,
    revision: allowed ? `permission-${++given}` : null,
  })
  const source = (id: Id): Source => ({
    connection: id + "-1",
    network: true,
    ...permission(changes[id]?.allowed ?? false),
    ...changes[id],
  })
  const now = {
    enabled: false,
    down: false,
    sources: {
      study: source("study"),
      leetcode: source("leetcode"),
      health: source("health"),
      expenses: source("expenses"),
    },
    /** What the next facts request gets instead of the pinned reply. */
    facts: null as null | ((init?: RequestInit) => Promise<Response>),
    /** What the next change of a setting gets instead of being made. */
    change: null as null | (() => Promise<Response>),
  }
  const fetch = vi.fn(async (input: string, init?: RequestInit) => {
    // Docker's build puts /api before every path.
    const path = String(input).replace(/^\/api/, "")
    const id = path.split("/")[4] as Id | undefined
    if (path.endsWith("/intelligence/routine")) return Response.json(null)
    if (now.down) throw new TypeError("offline")
    if (path.startsWith("/trackers/intelligence/facts/") && id) {
      if (now.facts) return now.facts(init)
      const { provenance } = contract[id]
      const { revision } = now.sources[id]
      return Response.json({
        ...contract[id],
        // The pinned fixture restarts numbering per source. Live refs are unique.
        facts: contract[id].facts.map((f) => ({ ...f, ref: id + "-" + f.ref })),
        provenance: { ...provenance, policy_revision: revision },
      })
    }
    if (!path.startsWith("/trackers/intelligence/settings"))
      return Response.json([])
    if (init?.method === "PUT") {
      if (now.change) return now.change()
      const body = JSON.parse(String(init.body))
      if (!id) now.enabled = body.enabled
      else if (body.allowed && body.connection !== now.sources[id].connection)
        return Response.json({ detail: "another account" }, { status: 409 })
      else now.sources[id] = { ...now.sources[id], ...permission(body.allowed) }
    }
    return Response.json({ enabled: now.enabled, sources: now.sources })
  })
  vi.stubGlobal("fetch", fetch)
  const calls = (part: string, method = "GET") =>
    fetch.mock.calls.filter(
      ([input, init]) =>
        String(input).includes(`/trackers/intelligence/${part}`) &&
        (init?.method ?? "GET") === method
    )
  return { now, permission, fetch, calls }
}
