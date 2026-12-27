import { deviceStore } from "./device-store"
import { oweSignOut, settleSignOut } from "./sign-out-owed"

/** Locks this browser's offline copy in every tab. Waiting edits stay, encrypted. */
export async function lockDevice(): Promise<void> {
  const store = deviceStore()
  try {
    await store.lock()
  } finally {
    await store.close()
  }
}

/** Signs this browser out, now here and as soon as it can on the server. */
export async function leaveDevice(): Promise<void> {
  oweSignOut()
  try {
    await lockDevice()
  } finally {
    await settleSignOut()
  }
}
