import type { DeviceKey } from "./device-key"
import type { DeviceStore } from "./device-store"
import { settleSignOut } from "./sign-out-owed"

// A sleeping Mac behind Tailscale never makes the browser say "offline", so its
// return is noticed only by asking.
const ASK_EVERY_MS = 60_000

/**
 * Asks the server whether an open copy's session still holds: now, whenever the
 * connection or the page comes back, and every minute it is looked at. A
 * refusal locks every tab; no answer leaves the copy open until its own end.
 * `held` is called each time it does: the moment to sync.
 */
export function watchSession(
  store: DeviceStore,
  ask: (device: string) => Promise<DeviceKey>,
  held?: () => void
): () => void {
  let asking = false
  let again = false

  const check = async () => {
    // One made while the connection was away may hang; the next one counts.
    again = true
    if (asking) return
    asking = true
    while (again) {
      again = false
      try {
        await settleSignOut()
        if ((await store.status()).state !== "open") continue
        if ((await store.renew(ask)) === "open") held?.()
      } catch {
        // A refusal has already locked it. Anything else is no answer.
      }
    }
    asking = false
  }
  const now = () => void check()
  const seen = () => {
    if (document.visibilityState === "visible") now()
  }

  window.addEventListener("online", now)
  window.addEventListener("pageshow", now)
  document.addEventListener("visibilitychange", seen)
  const timer = setInterval(seen, ASK_EVERY_MS)
  now()
  return () => {
    window.removeEventListener("online", now)
    window.removeEventListener("pageshow", now)
    document.removeEventListener("visibilitychange", seen)
    clearInterval(timer)
  }
}
