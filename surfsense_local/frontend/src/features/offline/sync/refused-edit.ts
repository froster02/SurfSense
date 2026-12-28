import type { DeviceStore } from "../device-store"
import { alone } from "./sync-lock"
import { waitingOperations, type Waiting } from "./synced-records"

/**
 * Gives up one edit the server does not take. A later edit of the same record
 * stays, and is decided on its own. False if it is no longer refused.
 */
export function discardRefused(
  store: DeviceStore,
  { operation }: Waiting
): Promise<boolean> {
  // Not while it is being sent again: the server could still take it.
  return alone(store.space, async () => {
    const now = (await waitingOperations(store)).find(
      (one) => one.operation.id === operation.id
    )
    return now?.local.refused ? store.settle(operation.id) : false
  })
}
