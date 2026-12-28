import { settleSignOut } from "./sign-out-owed"

export type DeviceKey = { key: string; owner: number; expiresInSeconds: number }

/** The server's answer to a session that ended or was signed out elsewhere. */
export class SignedOutError extends Error {}

const TIMEOUT_MS = 10_000
// The server itself says no: no session, or no GitHub sign-in here any more.
// Everything else (no answer, a gateway's 5xx) says nothing about the session.
const DENIED = [401, 403, 404]

/** Asks the access service, which answers only a session that still holds (ADR 0100). */
export async function askDeviceKey(device: string): Promise<DeviceKey> {
  // A session signed out here while offline must not open the copy again.
  await settleSignOut()
  const response = await fetch("/access/device-key", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ device }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (DENIED.includes(response.status)) throw new SignedOutError()
  if (!response.ok) throw new Error(`device key: ${response.status}`)
  const given = (await response.json()) as DeviceKey | null
  // Anything in front of SurfSense may answer 200 with a page of its own.
  if (
    typeof given?.key !== "string" ||
    !Number.isSafeInteger(given.owner) ||
    !(given.expiresInSeconds > 0)
  )
    throw new Error("device key: not in the agreed form")
  return given
}
