import { useSyncExternalStore } from "react"

// Changes this window made to what SurfSense may reach. What was read under an
// earlier answer may no longer be allowed.
let changes = 0
const listeners = new Set<() => void>()

export function noteConsentChange() {
  changes++
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** A number that differs after every change of network access. */
export function useConsentChanges(): number {
  return useSyncExternalStore(subscribe, () => changes)
}
