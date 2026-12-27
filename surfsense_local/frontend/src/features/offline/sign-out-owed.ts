import { deviceStore, type DeviceStore } from "./device-store"
import { clearSignOutNote, signOutNoted } from "./sign-out-note"

// Signing out must work without the server, which alone can end the cookie. The
// debt is remembered, and paid before this browser's session is used again.

async function withStore<T>(work: (store: DeviceStore) => Promise<T>) {
  const store = deviceStore()
  try {
    return await work(store)
  } finally {
    await store.close()
  }
}

export async function signOutOwed(): Promise<boolean> {
  return (
    signOutNoted() ||
    // A browser that keeps no database has no copy, and only the note above.
    (await withStore((store) => store.owesSignOut()).catch(() => false))
  )
}

/** Throws while the server cannot be reached; the debt then stays. */
export async function settleSignOut(): Promise<void> {
  if (!(await signOutOwed())) return
  const response = await fetch("/access/sign-out", { method: "POST" })
  if (!response.ok) throw new Error(`sign out: ${response.status}`)
  // Left over, it only means one sign-out more.
  await withStore((store) => store.signOutSettled()).catch(() => undefined)
  clearSignOutNote()
}
