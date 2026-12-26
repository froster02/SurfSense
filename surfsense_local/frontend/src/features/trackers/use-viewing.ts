import { useEffect, useState, useSyncExternalStore } from "react"
import { useConsentChanges } from "@/features/egress/consent-changes"

function follow(look: () => void) {
  document.addEventListener("visibilitychange", look)
  return () => document.removeEventListener("visibilitychange", look)
}
const ignore = () => () => {}
const tabShows = () => !document.hidden

/**
 * Names one unbroken look at the trackers; null while they are not in view.
 * Another client may disconnect or replace an account unseen, so what was read
 * holds only for the look it was read in. A look ends when the trackers close,
 * the tab is hidden or network access is changed here.
 */
export function useViewing(active: boolean): string | null {
  const shows = useSyncExternalStore(active ? follow : ignore, tabShows)
  const consent = useConsentChanges()
  const [look, setLook] = useState(0)
  const open = active && shows
  useEffect(() => {
    if (open) return () => setLook((n) => n + 1)
  }, [open])
  return open ? `${look} ${consent}` : null
}
