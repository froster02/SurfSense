import { useCallback, useEffect, useRef, useState } from "react"

import { askDeviceKey } from "../device-key"
import {
  DeviceLockedError,
  deviceStore,
  type DeviceStatus,
  type DeviceStore,
} from "../device-store"
import { readyCopy } from "../download"
import { pageKept } from "../page-kept"
import {
  readRecords,
  type Conflict,
  type Waiting,
} from "../sync/synced-records"
import { watchSession } from "../watch-session"
import { CHECK_PAGE } from "./check-page"

export type DeviceCopy = DeviceStatus & {
  /** Every record was read back, and the page that opens them is kept too. */
  ready: boolean
  /** The room set aside for edits is gone. */
  full: boolean
  conflicts: Conflict[]
  refused: Waiting[]
}

const NOTHING_PRIVATE = {
  ready: false,
  full: false,
  conflicts: [],
  refused: [],
}
// A longer wait than a timer takes.
const LONGEST_MS = 2 ** 31 - 1

async function readCopy(store: DeviceStore): Promise<DeviceCopy> {
  const status = await store.status()
  if (status.state !== "open") return { ...status, ...NOTHING_PRIVATE }
  const [downloaded, reserve, kept, { conflicts, refused }] = await Promise.all(
    [
      readyCopy(store),
      store.hasReserve(),
      pageKept(CHECK_PAGE),
      readRecords(store),
    ]
  )
  return {
    ...status,
    ready: downloaded !== null && kept,
    full: downloaded !== null && !reserve,
    conflicts,
    refused,
  }
}

/**
 * This browser's offline copy as it is now. Null before the first look, and
 * where the browser keeps nothing. A lock in any tab empties it at once, and
 * `away` says when the page is put away and must show nothing private.
 */
export function useDeviceCopy() {
  const [copy, setCopy] = useState<DeviceCopy | null>(null)
  const [away, setAway] = useState(false)
  const current = useRef<{ store: DeviceStore; look: () => Promise<void> }>(
    undefined
  )

  useEffect(() => {
    const store = deviceStore()
    // Only the newest look may show: an older one could bring back what a lock hid.
    let newest = 0
    let expiry: ReturnType<typeof setTimeout> | undefined
    const look = async (): Promise<void> => {
      const mine = ++newest
      let found: DeviceCopy | null = null
      try {
        found = await readCopy(store)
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
        setCopy((now) => now && { ...now, state: "locked", ...NOTHING_PRIVATE })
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
  }, [])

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
