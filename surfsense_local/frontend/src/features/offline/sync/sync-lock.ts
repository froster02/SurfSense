/** One tab at a time, or an older answer could be written over a newer one. */
export const alone = <T>(work: () => Promise<T>): Promise<T> =>
  navigator.locks.request("surfsense-sync-rehearsal", work) as Promise<T>
