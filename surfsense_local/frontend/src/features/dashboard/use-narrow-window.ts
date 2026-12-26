import { useSyncExternalStore } from "react"

// The sidebar's 272 px and the rail's 56 would leave a tracker page under 700.
const NARROW = "(max-width: 1023px)"

function subscribe(listener: () => void) {
  const query = window.matchMedia?.(NARROW)
  query?.addEventListener("change", listener)
  return () => query?.removeEventListener("change", listener)
}

/** Whether the window has no room for the sidebar beside a tracker page. */
export function useNarrowWindow(): boolean {
  return useSyncExternalStore(
    subscribe,
    // Absent in jsdom, where every test is a wide window.
    () => window.matchMedia?.(NARROW).matches ?? false
  )
}
