import type { DeviceStore } from "@/features/offline/device-store"
import { editRecord } from "@/features/offline/sync/change-record"
import type { Json } from "@/features/offline/sync/operation"
import type { ShownRecord } from "@/features/offline/sync/synced-records"

/**
 * One answer to one item; null takes it back. `records` is what the person was
 * looking at. The name comes from the item, so two devices never answer it twice.
 */
export function answerItem(
  store: DeviceStore,
  records: ShownRecord[],
  item: string,
  kind: string,
  value: Json
): Promise<void> {
  const id = `${kind}-${item}`
  const seen = records.find((one) => one.id === id) ?? {
    id,
    version: 0,
    fields: {},
  }
  return editRecord(store, seen, { type: "progress", item, kind, value })
}
