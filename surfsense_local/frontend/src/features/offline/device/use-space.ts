import { useCallback, useEffect, useRef, useState } from "react"

import type { Space } from "../device-database"
import { askDeviceKey } from "../device-key"
import {
  DeviceLockedError,
  deviceStore,
  type DeviceStatus,
  type DeviceStore,
} from "../device-store"
import { watchSession } from "../watch-session"

/** What a page reads from one space, and what it shows while it may not. */
export type Look<Private extends object> = {
  space: Space
  read: (store: DeviceStore) => Promise<Private>
  nothing: Private
}

// A longer wait than a timer takes.
const LONGEST_MS = 2 ** 31 - 1

/**
 * One space of this browser's copy as it is now. Null before the first look, and
 * where the browser keeps nothing. A lock in any tab empties it at once, and
 * `away` says when the page is put away and must show nothing private. `asked`
 * is a constant: another object is another store.
 */
export function useSpace<Private extends object>(asked: Look<Private>) {
  const [copy, setCopy] = useState<(DeviceStatus & Private) | null>(null)
  const [away, setAway] = useState(false)
  const current = useRef<{ store: DeviceStore; look: () => Promise<void> }>(
    undefined
  )

  useEffect(() => {
    const { space, read, nothing } = asked
    const store = deviceStore(undefined, space)
    const readCopy = async () => {
      const status = await store.status()
      return {
        ...status,
        ...(status.state === "open" ? await read(store) : nothing),
      }
    }
    // Only the newest look may show: an older one could bring back what a lock hid.
    let newest = 0
    let expiry: ReturnType<typeof setTimeout> | undefined
    const look = async (): Promise<void> => {
      const mine = ++newest
      let found: (DeviceStatus & Private) | null = null
      try {
        found = await readCopy()
      } catch (error) {
        // Locked between two of its reads: look again at what is left.
        if (mine === newest && error instanceof DeviceLockedError) return look()
      }
      if (mine !== newest) return
      setCopy(found)
      clearTimeout(expiry)
      if (found?.expiresAt)
        expiry = setTimeout(
          () => void look(),
          Math.min(Math.max(found.expiresAt - Date.now(), 0) + 50, LONGEST_MS)
        )
    }
    current.current = { store, look }

    // A download changes the copy many times a second. One look at a time will do.
    let following = false
    let again = false
    const follow = async () => {
      again = true
      if (following) return
      following = true
      while (again) {
        again = false
        await look()
      }
      following = false
    }
    store.onChange((change) => {
      if (change === "changed") return void follow()
      if (change === "locked")
        setCopy((now) => now && { ...now, state: "locked", ...nothing })
      void look()
    })
    const putAway = () => setAway(true)
    const back = () => void look().then(() => setAway(document.hidden))
    const turned = () => (document.hidden ? putAway() : back())
    window.addEventListener("pagehide", putAway)
    window.addEventListener("pageshow", back)
    document.addEventListener("visibilitychange", turned)
    void look()
    const unwatch = watchSession(store, askDeviceKey, () => void look())
    return () => {
      newest = Infinity
      clearTimeout(expiry)
      unwatch()
      window.removeEventListener("pagehide", putAway)
      window.removeEventListener("pageshow", back)
      document.removeEventListener("visibilitychange", turned)
      void store.close()
    }
  }, [asked])

  /** Does something with the copy, then shows what became of it. */
  const act = useCallback(
    async <T>(work: (store: DeviceStore) => Promise<T>): Promise<T> => {
      const { store, look } = current.current!
      try {
        return await work(store)
      } finally {
        await look()
      }
    },
    []
  )
  return { copy, away, act }
}
