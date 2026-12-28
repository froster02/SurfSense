// The first of two notes that the server is owed a sign-out. The device store
// holds the other, so that one of them failing never undoes a sign-out.
const OWED = "surfsense:sign-out-owed:v1"

export function signOutNoted(): boolean {
  return localStorage.getItem(OWED) !== null
}

/** Never throws: a full localStorage must not stop the lock that follows. */
export function noteSignOut(): void {
  try {
    localStorage.setItem(OWED, "1")
  } catch {
    // The device store's own note stands alone.
  }
}

export function clearSignOutNote(): void {
  localStorage.removeItem(OWED)
}
