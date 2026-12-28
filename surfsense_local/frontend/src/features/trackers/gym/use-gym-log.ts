import { useRef, useState } from "react"
import { requestJson } from "@/lib/api"
import { newId } from "@/lib/new-id"
import { indiaDay } from "../india-time"
import type { TrackerFeed } from "../use-tracker-source"
import type { WorkoutType } from "./workout-type"

export type GymDraft = {
  /** Made once per reviewed session: sending it again cannot add a second one. */
  id: string
  /** The connection it was reviewed for: the server refuses it for any other. */
  connection: string
  day: string
  minutes: number
  type: WorkoutType
}
type Outcome = "saved" | "migration" | "invalid" | "unconfirmed" | null
type Entry = {
  account: number
  open: boolean
  type: WorkoutType
  minutes: string
  draft: GymDraft | null
  outcome: Outcome
}

const blank = (account: number): Entry => ({
  account,
  open: false,
  type: "Strength",
  minutes: "",
  draft: null,
  outcome: null,
})

/**
 * The session being logged. It lives above the pages, so a half-typed or
 * failed entry is still there after a visit to another page. It belongs to the
 * account it was typed for, and goes with it.
 */
export function useGymLog(health: TrackerFeed<"health">) {
  const { account, reading } = health
  const [entry, setEntry] = useState(() => blank(account))
  if (entry.account !== account) setEntry(blank(account))
  const [saving, setSaving] = useState(false)
  // State lags a second click in the same frame; this does not.
  const sending = useRef(false)

  // A save can settle after its account is gone, and then says nothing.
  const change = (next: Partial<Entry>) =>
    setEntry((now) => (now.account === account ? { ...now, ...next } : now))
  const today = reading && indiaDay(reading.updated)
  const outdated =
    !saving &&
    entry.draft !== null &&
    today !== null &&
    entry.draft.day !== today
  const draft = outdated ? null : entry.draft

  const save = async () => {
    if (!draft || sending.current) return
    sending.current = true
    setSaving(true)
    change({ outcome: null })
    try {
      const { status } = await requestJson<{ status: string }>(
        "/trackers/health/gym",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...draft, confirmed: true }),
        }
      )
      if (status === "saved") {
        change({ ...blank(account), outcome: "saved" })
        health.outdate()
      } else if (status === "invalid") {
        // The date or connection may have changed since review.
        health.outdate()
        change({ draft: null, outcome: "invalid" })
      } else {
        change({
          outcome: status === "migration" ? "migration" : "unconfirmed",
        })
      }
    } catch {
      change({ outcome: "unconfirmed" })
    } finally {
      sending.current = false
      setSaving(false)
    }
  }
  return {
    open: entry.open,
    type: entry.type,
    minutes: entry.minutes,
    draft,
    outcome: outdated ? "invalid" : entry.outcome,
    saving,
    start: () => change({ open: true, outcome: null }),
    setType: (type: WorkoutType) => change({ type }),
    setMinutes: (minutes: string) => change({ minutes }),
    review: () => {
      if (!reading?.connection || !today) {
        change({ draft: null, outcome: "invalid" })
        health.outdate()
        return
      }
      change({
        outcome: null,
        draft: {
          id: newId(),
          connection: reading.connection,
          day: today,
          minutes: Number(entry.minutes),
          type: entry.type,
        },
      })
    },
    edit: () => change({ draft: null }),
    close: () => change(blank(account)),
    save,
  }
}
export type GymLog = ReturnType<typeof useGymLog>
