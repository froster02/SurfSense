import { useEffect, useState } from "react"
import { requestJson } from "@/lib/api"

export type WindowRule = {
  kind: "active" | "protected" | "focus" | "gym"
  days: number[]
  start: number
  end: number
}
export type Routine = {
  revision: string | null
  windows: WindowRule[]
  buffer: number
  duration: number
  sleep: number | null
}
export const path = "/trackers/intelligence/routine"
export const clock = (minutes: number) =>
  [Math.floor(minutes / 60) % 24, minutes % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":")
export function minutes(time: string) {
  const [h, m] = time.split(":").map(Number)
  return h * 60 + m
}

export function useRoutine() {
  const [saved, setSaved] = useState<Routine | null>()
  const [failed, setFailed] = useState(false)
  const [version, reload] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    requestJson<Routine | null>(path, {
      signal: controller.signal,
      cache: "no-store",
    }).then(
      (value) => {
        if (!controller.signal.aborted) setSaved(value)
      },
      () => {
        if (!controller.signal.aborted) setFailed(true)
      }
    )
    return () => controller.abort()
  }, [version])
  return {
    saved,
    setSaved,
    failed,
    reload: () => {
      setFailed(false)
      setSaved(undefined)
      reload((n) => n + 1)
    },
  }
}
