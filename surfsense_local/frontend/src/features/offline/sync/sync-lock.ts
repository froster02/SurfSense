import type { Space } from "../device-database"

/** One tab at a time, or an older answer could be written over a newer one. */
export const alone = <T>(space: Space, work: () => Promise<T>): Promise<T> =>
  navigator.locks.request(`surfsense-sync-${space}`, work) as Promise<T>
