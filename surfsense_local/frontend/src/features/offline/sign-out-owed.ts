// Signing out must work without the server, which alone can end the cookie. The
// debt is remembered, and paid before this browser's session is used again.
const OWED = "surfsense:sign-out-owed:v1"

export function signOutOwed(): boolean {
  return localStorage.getItem(OWED) !== null
}

export function oweSignOut(): void {
  localStorage.setItem(OWED, "1")
}

/** Throws while the server cannot be reached; the debt then stays. */
export async function settleSignOut(): Promise<void> {
  if (!signOutOwed()) return
  const response = await fetch("/access/sign-out", { method: "POST" })
  if (!response.ok) throw new Error(`sign out: ${response.status}`)
  localStorage.removeItem(OWED)
}
