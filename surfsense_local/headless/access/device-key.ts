// The key a signed-in browser encrypts its offline copy with (ADR 0100). Worked
// out from the install's secret, so a fresh sign-in gives the same key back and
// nothing about a device is stored here.
import { hkdfSync } from "node:crypto"

const DEVICE = /^[A-Za-z0-9_-]{16,64}$/

export function isDevice(value: unknown): value is string {
  return typeof value === "string" && DEVICE.test(value)
}

export function deviceKey(secret: string, githubUserId: number, device: string): string {
  const use = `surfsense-device-key-github-${githubUserId}`
  return Buffer.from(hkdfSync("sha256", secret, device, use, 32)).toString("base64url")
}
