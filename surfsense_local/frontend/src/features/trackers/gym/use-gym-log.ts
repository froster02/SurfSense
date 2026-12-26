import { useRef, useState } from "react"
import { requestJson } from "@/lib/api"
import { indiaDay } from "../india-time"
import type { WorkoutType } from "./workout-type"

export type GymDraft = {
  /** Made once per reviewed session: sending it again cannot add a second one. */
  id: string
  day: string
  minutes: number
  type: WorkoutType
}
type Outcome = "saved" | "migration" | "invalid" | "unconfirmed" | null

/**
 * The session being logged. It lives above the pages, so a half-typed or
 * failed entry is still there after a visit to another page.
 */
export function useGymLog(onSaved: () => void) {
  const [open, setOpen] = useState(false)
  const [type, setType] = useState<WorkoutType>("Strength")
  const [minutes, setMinutes] = useState("")
  const [draft, setDraft] = useState<GymDraft | null>(null)
  const [outcome, setOutcome] = useState<Outcome>(null)
  const [saving, setSaving] = useState(false)
  // State lags a second click in the same frame; this does not.
  const sending = useRef(false)

  const close = () => {
    setOpen(false)
    setDraft(null)
    setMinutes("")
    setOutcome(null)
  }
  const save = async () => {
    if (!draft || sending.current) return
    sending.current = true
    setSaving(true)
    setOutcome(null)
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
        close()
        setOutcome("saved")
        onSaved()
      } else if (status === "invalid") {
        // Midnight passed since the review: the owner looks at the day again.
        setDraft(null)
        setOutcome("invalid")
      } else {
        setOutcome(status === "migration" ? "migration" : "unconfirmed")
      }
    } catch {
      setOutcome("unconfirmed")
    } finally {
      sending.current = false
      setSaving(false)
    }
  }
  return {
    open,
    type,
    minutes,
    draft,
    outcome,
    saving,
    start: () => {
      setOpen(true)
      setOutcome(null)
    },
    setType,
    setMinutes,
    review: () => {
      setOutcome(null)
      setDraft({
        id: crypto.randomUUID(),
        day: indiaDay(Date.now()),
        minutes: Number(minutes),
        type,
      })
    },
    edit: () => setDraft(null),
    close,
    save,
  }
}
export type GymLog = ReturnType<typeof useGymLog>
