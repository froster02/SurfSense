// Sessions are signed cookies, keyed from the instance secret: nothing to store,
// and a password change, which bumps its version, ends every one (ADR 0074).
import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto"

export const COOKIE = "surfsense_session"
export const MAX_AGE_SECONDS = 30 * 24 * 60 * 60

export function sessionKey(secret: string, githubUserId?: number): Buffer {
  // A key of its own, so a session can never stand in for anything else the secret protects,
  // nor a password's for a GitHub account's, nor one account's for another's.
  const use = githubUserId === undefined ? "" : `-github-${githubUserId}`
  return Buffer.from(hkdfSync("sha256", secret, "", `surfsense-docker-session${use}`, 32))
}

function sign(key: Buffer, payload: string): string {
  return createHmac("sha256", key).update(payload).digest("base64url")
}

export function issue(key: Buffer, version: number, now: number): string {
  const payload = `${version}.${Math.floor(now / 1000)}`
  return `${payload}.${sign(key, payload)}`
}

export function valid(key: Buffer, token: string | undefined, version: number, now: number): boolean {
  return secondsLeft(key, token, version, now) > 0
}

/** How long this session still holds; 0 for one that does not. */
export function secondsLeft(key: Buffer, token: string | undefined, version: number, now: number): number {
  const parts = token?.split(".") ?? []
  if (parts.length !== 3) return 0
  const [tokenVersion, issued, signature] = parts
  const expected = Buffer.from(sign(key, `${tokenVersion}.${issued}`))
  const given = Buffer.from(signature)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return 0
  const age = now / 1000 - Number(issued)
  if (Number(tokenVersion) !== version || !(age >= 0)) return 0
  return Math.max(0, MAX_AGE_SECONDS - age)
}

// Strict: no other site's page, link or redirect carries it. A sign-in's
// callback needs none (verify.ts), and the app's own requests are same-site.
export function cookieHeader(token: string, secure: boolean): string {
  return [
    `${COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${MAX_AGE_SECONDS}`,
    ...(secure ? ["Secure"] : []),
  ].join("; ")
}

export function clearedCookieHeader(secure: boolean): string {
  return [`${COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Strict", "Max-Age=0", ...(secure ? ["Secure"] : [])].join(
    "; ",
  )
}

export function readCookie(header: string | undefined): string | undefined {
  for (const part of header?.split(";") ?? []) {
    const [name, ...value] = part.trim().split("=")
    if (name === COOKIE) return value.join("=")
  }
  return undefined
}
