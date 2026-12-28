import type { DeviceStatus } from "../device-store"
import { readyCopy } from "../download"
import { pageKept } from "../page-kept"
import {
  readRecords,
  type Conflict,
  type Waiting,
} from "../sync/synced-records"
import { CHECK_PAGE } from "./check-page"
import { useSpace, type Look } from "./use-space"

type Private = {
  /** Every record was read back, and the page that opens them is kept too. */
  ready: boolean
  /** The room set aside for edits is gone. */
  full: boolean
  conflicts: Conflict[]
  refused: Waiting[]
}
export type DeviceCopy = DeviceStatus & Private

const REHEARSAL: Look<Private> = {
  space: "rehearsal",
  nothing: { ready: false, full: false, conflicts: [], refused: [] },
  read: async (store) => {
    const [downloaded, reserve, kept, { conflicts, refused }] =
      await Promise.all([
        readyCopy(store),
        store.hasReserve(),
        pageKept(CHECK_PAGE),
        readRecords(store),
      ])
    return {
      ready: downloaded !== null && kept,
      full: downloaded !== null && !reserve,
      conflicts,
      refused,
    }
  },
}

/** The offline copy the device panel is about. */
export const useDeviceCopy = () => useSpace(REHEARSAL)
