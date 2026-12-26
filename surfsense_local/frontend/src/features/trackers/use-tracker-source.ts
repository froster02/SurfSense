import { useCallback, useEffect, useRef, useState } from "react"
import { askEgressFor } from "@/features/egress/ask-egress"
import { ApiError, requestJson } from "@/lib/api"
import { indiaDay } from "./india-time"
import {
  MalformedReading,
  readReply,
  type Reading,
  type SignIn,
} from "./tracker-readings"
import type { TrackerSource } from "./tracker-sources"

type Id = TrackerSource["id"]
export type FeedStatus =
  | "loading"
  | "live"
  | "disconnected"
  | "expired"
  // The source did not answer, or answered in a form nobody agreed on.
  | "unavailable"
  | "malformed"
  // SurfSense itself did not answer.
  | "unreachable"
  // Network access to the source is switched off.
  | "consent"
  // The connection details were refused.
  | "invalid"
  | "pending"

type State<S extends Id> = {
  status: FeedStatus
  /** Kept through a failed read, and then older than `status` says. */
  reading: Reading<S> | null
  signIn: SignIn | null
  refusal: ApiError | null
  /** This device's clock when the source last answered or failed to. */
  checkedAt: number | null
}

export type TrackerFeed<S extends Id = Id> = State<S> & {
  id: S
  /** A request is running. */
  busy: boolean
  /** The running request is a connect or a disconnect. */
  writing: boolean
  refresh: () => void
  connect: (details: Record<string, string>) => void
  disconnect: () => void
  /** Asks for the network access the last read was refused. */
  allow: () => void
  /** Drops what was read, because the source was just written to. */
  outdate: () => void
}

type Method = "GET" | "POST" | "DELETE"
// The poll interval: a page reopened within it shows the read it already has.
const FRESH_MS = 60_000
// Asking again cannot fix these by itself; the owner has to act first.
const NEEDS_OWNER: readonly FeedStatus[] = ["expired", "consent", "invalid"]

function empty<S extends Id>(
  status: FeedStatus,
  checkedAt: number | null = null
): State<S> {
  return { status, reading: null, signIn: null, refusal: null, checkedAt }
}

/**
 * One source's data. It reads only while `active`: a source on a page the owner
 * is not viewing makes no request and no timer, and reads again when its page
 * opens. Values live in memory only.
 */
export function useTrackerSource<S extends Id>(
  id: S,
  active: boolean,
  revision: number
): TrackerFeed<S> {
  const [state, set] = useState<State<S>>(() => empty("loading"))
  const [running, setRunning] = useState<Method | null>(null)
  const request = useRef<{
    controller: AbortController
    method: Method
  } | null>(null)
  const seen = useRef(revision)
  const readAt = useRef<{ at: number; revision: number } | null>(null)
  const [writes, countWrite] = useState(0)
  // A write outdates every earlier read. The effect below drops one in flight
  // and reads again, now if the page is showing, else when it next is.
  const outdate = useCallback(() => {
    readAt.current = null
    countWrite((n) => n + 1)
  }, [])

  const run = useCallback(
    async (method: Method, body?: Record<string, string>) => {
      if (request.current) {
        // A read gives way to the owner's own action, never to another read.
        if (method === "GET" || request.current.method !== "GET") return
        request.current.controller.abort()
      }
      const controller = new AbortController()
      request.current = { controller, method }
      setRunning(method)
      const last = readAt.current
      // Yesterday's "today" is wrong, not just old, so it is never shown again.
      if (last && indiaDay(last.at) !== indiaDay(Date.now())) {
        set(empty("loading"))
      }
      try {
        const reply = readReply(
          id,
          await requestJson<unknown>(
            `/trackers/${id}${method === "GET" ? "?include_details=true" : ""}`,
            {
              method,
              cache: "no-store",
              signal: controller.signal,
              ...(body
                ? {
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(body),
                  }
                : {}),
            }
          )
        )
        if (controller.signal.aborted) return
        const at = Date.now()
        if (reply.status === "live") {
          set({ ...empty("live", at), reading: reply.reading })
        } else if (reply.status === "pending") {
          set({ ...empty("pending", at), signIn: reply.signIn })
        } else if (reply.status === "unavailable") {
          set((now) => ({ ...empty(reply.status, at), reading: now.reading }))
        } else {
          set(empty(reply.status, at))
        }
        readAt.current = { at, revision: seen.current }
        // Connecting answers with a summary; the page needs the details.
        if (method === "POST" && reply.status === "live") outdate()
      } catch (error) {
        if (controller.signal.aborted) return
        const refused =
          error instanceof ApiError &&
          (error.status === 401 || error.status === 403)
        const status =
          error instanceof MalformedReading
            ? "malformed"
            : !(error instanceof ApiError)
              ? "unreachable"
              : error.code === "egress_disabled"
                ? "consent"
                : "unavailable"
        const at = Date.now()
        set((now) => ({
          ...empty(status, at),
          // A write that failed may still have reached the server.
          reading: refused || method !== "GET" ? null : now.reading,
          refusal: status === "consent" ? (error as ApiError) : null,
        }))
      } finally {
        if (request.current?.controller === controller) request.current = null
        setRunning(request.current?.method ?? null)
      }
    },
    [id, outdate]
  )

  useEffect(() => {
    seen.current = revision
  }, [revision])
  useEffect(() => {
    if (!active) return
    const last = readAt.current
    const fresh =
      last && last.revision === revision && Date.now() - last.at < FRESH_MS
    const first = fresh
      ? undefined
      : window.setTimeout(() => void run("GET"), 0)
    // Also after a reused read: a later refresh still has to be cancelled.
    return () => {
      clearTimeout(first)
      // Only reads are cancelled. A save or disconnect already sent still
      // settles, so its result is kept and the server is not left out of sync.
      if (request.current?.method === "GET") {
        request.current.controller.abort()
        request.current = null
      }
    }
  }, [run, revision, active, writes])
  useEffect(() => {
    if (!active || state.status === "pending") return
    const refresh = () => {
      if (!document.hidden) void run("GET")
    }
    const timer = NEEDS_OWNER.includes(state.status)
      ? undefined
      : window.setInterval(refresh, FRESH_MS)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [active, state.status, run])

  const { refusal } = state
  return {
    ...state,
    id,
    busy: running !== null,
    writing: running !== null && running !== "GET",
    refresh: () => void run("GET"),
    connect: (details) => void run("POST", details),
    disconnect: () => void run("DELETE"),
    allow: async () => {
      if (refusal && (await askEgressFor(refusal))) void run("GET")
    },
    outdate,
  }
}
