import { useQuery } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { setDestinationsEnabled } from "@/features/egress/api"
import { requestJson } from "@/lib/api"

const path = "/trackers/intelligence/calendar"
export const hosts = [
  "accounts.google.com",
  "oauth2.googleapis.com",
  "openidconnect.googleapis.com",
  "www.googleapis.com",
]
type Status = {
  status: "setup" | "network" | "disconnected" | "pending" | "connected"
  connection?: string
}
type Interval = [number, number]
type Coverage = {
  connection: string
  day: string
  at: number
  busy: Interval[]
}
const ttl = 5 * 60_000
function intervals(data: unknown): data is Interval[] {
  return (
    Array.isArray(data) &&
    data.every(
      (pair) =>
        Array.isArray(pair) &&
        pair.length === 2 &&
        pair.every(Number.isInteger) &&
        0 <= pair[0] &&
        pair[0] < pair[1] &&
        pair[1] <= 1440
    )
  )
}

export function useCalendar(day: string) {
  const status = useQuery({
    queryKey: ["calendar", "connection"],
    queryFn: ({ signal }) =>
      requestJson<Status>(path, { signal, cache: "no-store" }),
    gcTime: 0,
    retry: false,
    refetchInterval: (q) => (q.state.data?.status === "pending" ? 3000 : 10000),
  })
  const state = status.isError ? "error" : (status.data?.status ?? "loading")
  const connection = state === "connected" ? status.data?.connection : undefined
  const [coverage, set] = useState<Coverage>()
  const [requested, request] = useState(false)
  const [working, work] = useState(false)
  const [failed, fail] = useState(false)
  const [url, link] = useState("")
  const current = useRef<AbortController | null>(null)

  useEffect(() => {
    return () => current.current?.abort()
  }, [])
  if (url && !working && state !== "pending") link("")
  if (coverage && (coverage.connection !== connection || coverage.day !== day))
    set(undefined)
  useEffect(() => {
    if (!coverage) return
    const expire = () => {
      if (Date.now() - coverage.at >= ttl) set(undefined)
    }
    const timer = window.setTimeout(
      expire,
      Math.max(0, coverage.at + ttl - Date.now())
    )
    window.addEventListener("focus", expire)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener("focus", expire)
    }
  }, [coverage])

  async function run(action: "allow" | "connect" | "forget" | "check") {
    current.current?.abort()
    const controller = new AbortController()
    current.current = controller
    const { signal } = controller
    fail(false)
    work(true)
    set(undefined)
    link("")
    if (action === "check") request(true)
    try {
      if (action === "allow")
        await setDestinationsEnabled(
          hosts.map((host) => "host:" + host),
          true
        )
      if (action === "forget")
        await requestJson(path, { method: "DELETE", signal })
      if (action === "connect") {
        const result = await requestJson<{ url: string }>(path + "/connect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
          signal,
        })
        const target = new URL(result.url)
        if (
          target.origin !== "https://accounts.google.com" ||
          target.pathname !== "/o/oauth2/v2/auth"
        )
          throw new Error()
        if (!signal.aborted) link(target.href)
      }
      if (action === "check" && connection) {
        const at = Date.now()
        const reply = await requestJson<{
          status: string
          busy: unknown
          connection: string
          day: string
        }>(path + "/availability", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ connection }),
          signal,
        })
        if (
          reply.status === "live" &&
          reply.connection === connection &&
          reply.day === day &&
          intervals(reply.busy) &&
          !signal.aborted
        ) {
          const latest = await status.refetch()
          if (
            !signal.aborted &&
            latest.isSuccess &&
            latest.data.status === "connected" &&
            latest.data.connection === connection &&
            Date.now() - at < ttl
          )
            set({ connection, day, busy: reply.busy, at })
          return
        }
      }
      if (!signal.aborted) await status.refetch()
    } catch {
      if (!signal.aborted) fail(true)
    } finally {
      if (!signal.aborted) work(false)
    }
  }
  const verified =
    coverage && connection === coverage.connection && day === coverage.day
      ? coverage
      : undefined
  return {
    state,
    working,
    failed,
    url,
    run,
    verified,
    requested,
    busy: requested ? (verified?.busy ?? null) : undefined,
    retry: () => void status.refetch(),
    reset: () => {
      current.current?.abort()
      work(false)
      fail(false)
      request(false)
      set(undefined)
    },
  }
}
