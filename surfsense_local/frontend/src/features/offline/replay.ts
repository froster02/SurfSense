import { SignedOutError, type DeviceKey } from "./device-key"
import { DeviceLockedError, type DeviceStore, type Edit } from "./device-store"

export type Replayed =
  | "sent"
  // The session ended here or elsewhere: nothing more was sent, and the device is locked.
  | "signed-out"
  | "refused"
  | "offline"

/**
 * Sends the waiting edits in order, each only after the server says this
 * session still holds: it may have been signed out while the device was away.
 * An edit is forgotten only once `send` has returned.
 */
export async function replay(
  store: DeviceStore,
  ask: (device: string) => Promise<DeviceKey>,
  send: (edit: Edit) => Promise<void>
): Promise<Replayed> {
  try {
    for (const edit of await store.edits()) {
      if ((await store.unlock(ask)) !== "open") return "refused"
      await send(edit)
      await store.settle(edit.id)
    }
    return "sent"
  } catch (error) {
    if (error instanceof DeviceLockedError) return "signed-out"
    if (error instanceof SignedOutError) {
      await store.lock()
      return "signed-out"
    }
    return "offline"
  }
}
