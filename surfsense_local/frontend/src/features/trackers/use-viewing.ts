import { useEffect, useState, useSyncExternalStore } from "react"
import { useConsentChanges } from "@/features/egress/consent-changes"
import { indiaDay } from "./india-time"

function follow(look: () => void) {
  // Every second: a timer set for midnight stops while the computer sleeps, and
  // knows nothing of a clock that was changed.
  const timer = window.setInterval(look, 1_000)
  document.addEventListener("visibilitychange", look)
  return () => {
    clearInterval(timer)
    document.removeEventListener("visibilitychange", look)
  }
}
const ignore = () => () => {}
const dayInView = () => (document.hidden ? null : indiaDay(Date.now()))

/**
 * Names one unbroken look at the trackers; null while they are not in view.
 * Another client may disconnect or replace an account unseen, so what was read
 * holds only for the look it was read in. A look ends when the trackers close,
 * the tab is hidden, the day changes in India or network access is changed here.
 */
export function useViewing(active: boolean): string | null {
  const day = useSyncExternalStore(active ? follow : ignore, dayInView)
  const consent = useConsentChanges()
  const [look, setLook] = useState(0)
  const open = active && day !== null
  useEffect(() => {
    if (open) return () => setLook((n) => n + 1)
  }, [open])
  return open ? `${day} ${look} ${consent}` : null
}
