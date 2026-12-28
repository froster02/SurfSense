import assert from "node:assert/strict"
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"

import { endEverySession, sessionVersion } from "./github-session-version.ts"
import { startAccess } from "./server.ts"
import { cookieHeader, issue, sessionKey } from "./session.ts"

const HOST = "mac.example.ts.net"
const ORIGIN = `https://${HOST}`
const SECRET = "a".repeat(64) // pragma: allowlist secret
const PHONE = "phone-0123456789abcdef"
const DAY = 24 * 60 * 60_000

async function serve(t: TestContext, { userId = 1001, secret = SECRET, github = true } = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), "surfsense-device-"))
  t.after(() => rmSync(dataDir, { recursive: true, force: true }))
  const server = await startAccess({
    dataDir,
    secret,
    allowedHosts: "",
    signInOff: false,
    github: github ? { clientId: "c", clientSecret: "s", userId, origin: ORIGIN } : undefined,
    gateway: () => null,
  })
  t.after(() => server.close())
  const port = (server.address() as AddressInfo).port
  const session = (at = Date.now()) => cookieHeader(issue(sessionKey(secret, userId), sessionVersion(dataDir), at), true).split(";")[0]
  const ask = (body: unknown, headers: Record<string, string> = { Cookie: session() }) =>
    fetch(`http://127.0.0.1:${port}/access/device-key`, {
      method: "POST",
      headers: { "X-Forwarded-Host": HOST, "Content-Type": "application/json", Origin: ORIGIN, ...headers },
      body: JSON.stringify(body),
    })
  return { ask, session, dataDir }
}

test("the owner's session gets the device's key again after every sign-in", async (t) => {
  const { ask, session, dataDir } = await serve(t)
  const first = await ask({ device: PHONE })
  assert.equal(first.status, 200)
  assert.equal(first.headers.get("cache-control"), "no-store")
  const given = (await first.json()) as { key: string; owner: number; expiresInSeconds: number }
  assert.equal(Buffer.from(given.key, "base64url").length, 32)
  assert.equal(given.owner, 1001)

  // Another sign-in, ten days old: the same key, for the twenty days that session has left.
  const later = (await (await ask({ device: PHONE }, { Cookie: session(Date.now() - 10 * DAY) })).json()) as typeof given
  assert.equal(later.key, given.key)
  assert.ok(Math.abs(later.expiresInSeconds - 20 * 24 * 60 * 60) <= 2, String(later.expiresInSeconds))

  for (const file of readdirSync(dataDir)) assert.ok(!readFileSync(join(dataDir, file), "utf8").includes(given.key))
})

test("another device, account or installation has another key", async (t) => {
  const key = async (options: Parameters<typeof serve>[1], device: string) => {
    const { ask } = await serve(t, options)
    return ((await (await ask({ device })).json()) as { key: string }).key
  }
  const keys = [
    await key({}, PHONE),
    await key({}, "laptop-0123456789abcdef"),
    await key({ userId: 2002 }, PHONE),
    await key({ secret: "b".repeat(64) }, PHONE),
  ]
  assert.equal(new Set(keys).size, 4)
})

test("no key without a live session, from another site, or for a malformed device", async (t) => {
  const { ask, session } = await serve(t)
  assert.equal((await ask({ device: PHONE }, {})).status, 403)
  assert.equal((await ask({ device: PHONE }, { Cookie: session(Date.now() - 30 * DAY - 1000) })).status, 403)
  assert.equal((await ask({ device: PHONE }, { Cookie: session(), Origin: "https://evil.example" })).status, 403)
  for (const device of [undefined, 7, "", "short", "x".repeat(200), "spaces are not allowed"]) {
    assert.equal((await ask({ device })).status, 422, String(device))
  }
})

test("a device signed out everywhere gets no key, and the same one after signing in again", async (t) => {
  const { ask, session, dataDir } = await serve(t)
  const phone = session()
  const before = (await (await ask({ device: PHONE }, { Cookie: phone })).json()) as { key: string }
  endEverySession(dataDir)
  assert.equal((await ask({ device: PHONE }, { Cookie: phone })).status, 403)
  const again = (await (await ask({ device: PHONE })).json()) as { key: string }
  assert.equal(again.key, before.key)
})

test("an installation with a password gives none", async (t) => {
  const { ask } = await serve(t, { github: false })
  assert.equal((await ask({ device: PHONE })).status, 404)
})
