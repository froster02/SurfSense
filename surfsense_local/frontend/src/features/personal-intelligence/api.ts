import type { TrackerSource } from "@/features/trackers/tracker-sources"
import { requestJson } from "@/lib/api"

import type { Metric } from "./fact-label"

type Id = TrackerSource["id"]
const PATH = "/trackers/intelligence"

export type SourceSetting = {
  /** Null while no account is connected. */
  connection: string | null
  allowed: boolean
  /** Which permission this is, or null without one. */
  revision: string | null
  /** Whether the tracker's host may be contacted at all. */
  network: boolean
}
export type Settings = {
  enabled: boolean
  sources: Record<Id, SourceSetting>
}

// Mirrors backend/modules/personal_intelligence/facts.py. Money is whole paise.
export type FactItem =
  | { title: string; topic: string }
  | { name: string; completed: number; total: number }
  | { slug: string; title: string; due: string }
  | { type: string; sessions: number; minutes: number }
  | { label: string; paise: number }
  | { first: string; paise: number }
export type Fact = {
  ref: string
  metric: Metric
  value: number | string | FactItem | FactItem[] | null
  unit: string
  quality: "recorded" | "corrected" | "calculated" | "pending" | "missing"
  start: string
  end: string
}
export type FactsReply = {
  status:
    | "live"
    | "off"
    | "not_allowed"
    | "disconnected"
    | "expired"
    | "unavailable"
    | "stale"
  provenance: {
    source: Id
    connection: string
    expires_at: string
    policy_revision: string
    fetched_at: string
    imported_at: string | null
  } | null
  facts: Fact[]
}

/** Switches and account names only. Facts are never put in the query cache. */
export const settingsQuery = {
  queryKey: ["personal-intelligence", "settings"],
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    requestJson<Settings>(`${PATH}/settings`, { signal, cache: "no-store" }),
  // Another window may have changed them since.
  staleTime: 0,
}

const put = (path: string, body: object) =>
  requestJson<Settings>(PATH + path, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })

export const setEnabled = (enabled: boolean) => put("/settings", { enabled })

/** Allows only the account that was on screen; the backend refuses another. */
export const setAllowed = (
  source: Id,
  allowed: boolean,
  connection: string | null
) => put(`/settings/${source}`, allowed ? { allowed, connection } : { allowed })

export const readFacts = (source: Id, signal: AbortSignal) =>
  requestJson<FactsReply>(`${PATH}/facts/${source}`, {
    signal,
    cache: "no-store",
  })
