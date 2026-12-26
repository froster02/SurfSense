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
  /** Goes up when the account ends, and when another may have taken its place. */
  account: number
}
type Held<S extends Id> = State<S> & {
  /** What the account was last known by; null when none is connected. */
  owner: string | null
  /** The look at the trackers that all this was learned in. */
  viewing: string | null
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

const NOTHING = { reading: null, signIn: null, refusal: null, checkedAt: null }

/** No account is connected any more, or none that may still be read. */
function ended<S extends Id>(now: Held<S>, next: Partial<Held<S>>): Held<S> {
  return {
    ...now,
    ...NOTHING,
    owner: null,
    account: now.owner === null ? now.account : now.account + 1,
    ...next,
  }
}

/**
 * One source's data. It reads only while its page is open in the current
 * `viewing`: any other source makes no request, and what it read is dropped
 * after a minute. Values live in memory only, and never outlast a viewing.
 */
export function useTrackerSource<S extends Id>(
  id: S,
  onPage: boolean,
  viewing: string | null,
  revision: number
): TrackerFeed<S> {
  const [held, set] = useState<Held<S>>({
    ...NOTHING,
    status: "loading",
    account: 0,
    owner: null,
    viewing: null,
  })
  const [running, setRunning] = useState<Method | null>(null)
  const request = useRef<{
    controller: AbortController
    method: Method
  } | null>(null)
  const seen = useRef(revision)
  /** The last answer that a page may still reuse. */
  const answer = useRef<{
    at: number
    revision: number
    viewing: string | null
    status: FeedStatus
  } | null>(null)
  const [writes, countWrite] = useState(0)
  // A write outdates every earlier read. The effect below drops one in flight
  // and reads again, now if the page is showing, else when it next is.
  const outdate = useCallback(() => {
    answer.current = null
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
      // The owner has let go of the account, whatever the server says to it.
      if (method === "DELETE") set((now) => ended(now, { status: "loading" }))
      const fail = (status: FeedStatus) => {
        const checkedAt = Date.now()
        set((now) => ({
          ...now,
          ...NOTHING,
          // Only what this look already showed: it was allowed a moment ago.
          reading: now.viewing === viewing ? now.reading : null,
          status,
          checkedAt,
          viewing,
        }))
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
        const { status } = reply
        const checkedAt = Date.now()
        answer.current = {
          at: checkedAt,
          revision: seen.current,
          viewing,
          status,
        }
        if (status === "unavailable") {
          fail(status)
        } else if (status === "live") {
          const { reading } = reply
          // An unnamed connection is only vouched for by the look it was seen in.
          const owner = reading.connection ?? viewing
          set((now) => ({
            ...NOTHING,
            status,
            reading,
            checkedAt,
            viewing,
            owner,
            account: now.owner === owner ? now.account : now.account + 1,
          }))
          // Connecting answers with a summary; the page needs the details. And a
          // server still on another day has not read this one's yet.
          if (method === "POST") outdate()
          else if (indiaDay(reading.updated) !== indiaDay(checkedAt))
            answer.current = null
        } else {
          const signIn = status === "pending" ? reply.signIn : null
          set((now) => ended(now, { status, signIn, checkedAt, viewing }))
        }
      } catch (error) {
        if (controller.signal.aborted) return
        if (error instanceof MalformedReading) fail("malformed")
        else if (!(error instanceof ApiError)) fail("unreachable")
        else if (error.status !== 401 && error.status !== 403)
          fail("unavailable")
        else {
          const consent = error.code === "egress_disabled"
          const checkedAt = Date.now()
          set((now) =>
            ended(now, {
              status: consent ? "consent" : "unavailable",
              refusal: consent ? error : null,
              checkedAt,
              viewing,
            })
          )
        }
      } finally {
        if (request.current?.controller === controller) request.current = null
        setRunning(request.current?.method ?? null)
      }
    },
    [id, outdate, viewing]
  )

  // Compared here and not cleared in an effect, which would let one frame through.
  const current: State<S> =
    held.viewing === viewing
      ? held
      : {
          ...held,
          status: held.reading ? "loading" : held.status,
          reading: null,
          checkedAt: null,
        }
  const { status, reading, checkedAt, refusal } = current
  const shown = onPage && viewing !== null

  useEffect(() => {
    seen.current = revision
  }, [revision])
  useEffect(() => {
    if (!shown) return
    const last = answer.current
    const fresh =
      last?.revision === revision &&
      // The owner says when a sign-in is done; asking before would discard it.
      (last.status === "pending" ||
        (last.viewing === viewing && Date.now() - last.at < FRESH_MS))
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
  }, [run, revision, shown, viewing, writes])
  useEffect(() => {
    if (!shown || status === "pending" || NEEDS_OWNER.includes(status)) return
    // A page switch can reuse a reading, but cannot give it another minute.
    // The initial read and any overdue read are scheduled by the effect above.
    if (checkedAt === null) return
    const remaining = checkedAt + FRESH_MS - Date.now()
    const timer = window.setTimeout(
      () => void run("GET"),
      Math.max(0, remaining)
    )
    return () => clearTimeout(timer)
  }, [shown, status, run, checkedAt])
  useEffect(() => {
    if (shown || !reading || checkedAt === null) return
    // Nobody asks for it now, so after the minute neither a page nor the
    // sidebar may still count on it.
    const timer = window.setTimeout(
      () => set((now) => ({ ...now, ...NOTHING, status: "loading" })),
      checkedAt + FRESH_MS - Date.now()
    )
    return () => clearTimeout(timer)
  }, [shown, reading, checkedAt])

  return {
    ...current,
    id,
    busy: running !== null,
    writing: running !== null && running !== "GET",
    refresh: () => void run("GET"),
    connect: (details) => void run("POST", details),
    disconnect: () => void run("DELETE"),
    allow: async () => {
      if (refusal && (await askEgressFor(refusal))) outdate()
    },
    outdate,
  }
}
