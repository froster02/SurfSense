// The Docker image's access service, which Caddy serves at /access/* on the
// page's own origin, outside the API (ADR 0074).

export type AccessState = {
  /** Whether the instance has a password; until it does, the app asks to set one. */
  password: boolean
  signedIn: boolean
  /** Whether this browser is on the Docker host itself. */
  host: boolean
  /** Who may change it: the app, or only the server's setup; null with none. */
  source: "app" | "setup" | null
  /** The server's own proxy or VPN signs people in, so this never asks. */
  signInOff: boolean
  /** One GitHub account signs in, and there is no password (ADR 0099). */
  github?: boolean
}

export const MIN_PASSWORD_LENGTH = 8

export type SignInResult =
  | { status: "signed-in" }
  | { status: "wrong" }
  | { status: "slowed"; retryAfterSeconds: number }
  | { status: "failed" }

export type PasswordResult =
  "saved" | "wrong-current" | "set-by-setup" | "slowed" | "too-short" | "failed"

function post(path: string, body?: unknown): Promise<Response> {
  return fetch(path, {
    method: "POST",
    headers:
      body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

// Longer than a slow network needs, short enough to say that nobody answers.
const STATE_TIMEOUT_MS = 10_000

/** Throws unless the service itself said who is asking. */
export async function getAccessState(): Promise<AccessState> {
  const response = await fetch("/access/state", {
    cache: "no-store",
    signal: AbortSignal.timeout(STATE_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`access state: ${response.status}`)
  const state = (await response.json()) as AccessState | null
  // Anything in front of SurfSense may answer 200 with a page of its own.
  for (const field of ["password", "signedIn", "signInOff"] as const)
    if (typeof state?.[field] !== "boolean")
      throw new Error("access state: not in the agreed form")
  return state as AccessState
}

export async function signIn(password: string): Promise<SignInResult> {
  const response = await post("/access/sign-in", { password })
  if (response.status === 204) return { status: "signed-in" }
  if (response.status === 401) return { status: "wrong" }
  if (response.status === 429) {
    return {
      status: "slowed",
      retryAfterSeconds: Number(response.headers.get("Retry-After")) || 60,
    }
  }
  return { status: "failed" }
}

/** Where to send the browser to sign in with GitHub, and then back to `page`. */
export async function startGitHubSignIn(page?: string): Promise<string> {
  const response = await post("/access/github/start", page && { page })
  if (!response.ok) throw new Error(`github start: ${response.status}`)
  const { url } = (await response.json()) as { url: string }
  return url
}

export async function signOut(): Promise<void> {
  await post("/access/sign-out")
}

/** GitHub sign-in only: ends every session, on every device. */
export async function signOutEverywhere(): Promise<void> {
  const response = await post("/access/sign-out-everywhere")
  if (!response.ok) throw new Error(`sign out everywhere: ${response.status}`)
}

/** Creates the first password, or changes it with the current one. */
export async function savePassword(
  password: string,
  current?: string
): Promise<PasswordResult> {
  const response = await post(
    "/access/password",
    current === undefined ? { password } : { current, password }
  )
  if (response.status === 204) return "saved"
  if (response.status === 403) return "wrong-current"
  if (response.status === 409) return "set-by-setup"
  if (response.status === 429) return "slowed"
  if (response.status === 422) return "too-short"
  return "failed"
}
