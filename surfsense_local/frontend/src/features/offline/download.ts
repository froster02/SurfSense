import type { DeviceStore } from "./device-store"

const READY = "ready"

/** What the copy holds, once all of it was read back; null until then. */
export async function readyCopy(store: DeviceStore): Promise<string | null> {
  return (await store.read<string | null>(READY)) ?? null
}

/**
 * Keeps `parts` for use offline, after setting aside room for edits. The copy
 * counts as ready only once every record was read back, so one cut short never
 * looks complete. One tab at a time, from taking ready back to saying it again,
 * or it could be said of two downloads' records. The browser lets the next one
 * in when a tab is closed. Not the sync's lock: edits are sent meanwhile.
 */
export async function download(
  store: DeviceStore,
  version: string,
  parts:
    Iterable<Record<string, unknown>> | AsyncIterable<Record<string, unknown>>
): Promise<void> {
  await navigator.locks.request("surfsense-offline-download", async () => {
    await store.save({ [READY]: null })
    await store.holdReserve()
    const kept: string[] = []
    for await (const part of parts) {
      await store.save(part)
      kept.push(...Object.keys(part))
    }
    for (const id of kept)
      if ((await store.read(id)) === undefined)
        throw new Error("a record is missing after the download")
    await store.save({ [READY]: version })
  })
}
