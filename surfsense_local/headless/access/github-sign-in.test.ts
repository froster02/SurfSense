import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"

import { setPassword } from "./password-store.ts"
import { startAccess } from "./server.ts"

const OWNER = 1001
const HOST = "mac.example.ts.net"
const ORIGIN = `https://${HOST}`
// Invented values that must never reach a browser, a file or the log.
const CLIENT_SECRET = "synthetic-client-secret" // pragma: allowlist secret
const TOKEN = "synthetic-github-token" // pragma: allowlist secret
const PASSWORD = "correct horse battery" // pragma: allowlist secret

type Account = { id: unknown; login: string; name: string; email: string }
const account = (id: unknown): Account => ({ id, login: "owner", name: "The Owner", email: "owner@example.com" })

/** GitHub's two answers: a token for a code with the right verifier, then who it belongs to. */
async function standInGitHub(t: TestContext) {
  const github = {
    who: account(OWNER),
    challenges: new Map<string, string>(),
    exchanges: 0,
    userStatus: 200,
    url: "",
  }
  const server = createServer(async (request, response) => {
    const json = (status: number, body: unknown) => {
      response.writeHead(status, { "Content-Type": "application/json" })
      response.end(JSON.stringify(body))
    }
    let raw = ""
    for await (const chunk of request) raw += chunk
    if (request.url === "/login/oauth/access_token") {
      github.exchanges++
      const form = new URLSearchParams(raw)
      const challenge = createHash("sha256").update(form.get("code_verifier") ?? "").digest("base64url")
      const right =
        github.challenges.get(form.get("code") ?? "") === challenge &&
        form.get("client_secret") === CLIENT_SECRET &&
        form.get("redirect_uri") === `${ORIGIN}/access/github/callback`
      return json(200, right ? { access_token: TOKEN, token_type: "bearer" } : { error: "bad_verification_code" })
    }
    if (request.url === "/user" && request.headers.authorization === `Bearer ${TOKEN}`) {
      return json(github.userStatus, github.who)
    }
    json(404, {})
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  t.after(() => server.close())
  github.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return github
}

async function serve(t: TestContext, { dataDir, userId = OWNER }: { dataDir?: string; userId?: number } = {}) {
  const github = await standInGitHub(t)
  const folder = dataDir ?? mkdtempSync(join(tmpdir(), "surfsense-github-"))
  if (!dataDir) t.after(() => rmSync(folder, { recursive: true, force: true }))
  const server = await startAccess({
    dataDir: folder,
    secret: "a".repeat(64),
    allowedHosts: "",
    signInOff: false,
    github: {
      clientId: "synthetic-client",
      clientSecret: CLIENT_SECRET,
      userId,
      origin: ORIGIN,
      web: github.url,
      api: github.url,
    },
    gateway: () => "172.18.0.1",
  })
  t.after(() => server.close())
  const port = (server.address() as AddressInfo).port

  // Tailscale ends HTTPS on the Mac, so Caddy sees plain HTTP from the bridge.
  const ask = (path: string, init: RequestInit & { host?: string; headers?: Record<string, string> } = {}) =>
    fetch(`http://127.0.0.1:${port}${path}`, {
      redirect: "manual",
      ...init,
      headers: {
        "X-Forwarded-Host": init.host ?? HOST,
        "X-Forwarded-For": "172.18.0.1",
        "X-Forwarded-Proto": "http",
        ...init.headers,
      },
    })
  const verify = async (cookie = "", host = HOST) =>
    (await ask("/verify", { host, headers: { "X-Forwarded-Uri": "/api/documents", Cookie: cookie } })).status

  /** Presses the button and approves on GitHub: the address GitHub sends the browser back to. */
  async function approve(code = "code-1", body?: unknown) {
    const started = await ask("/access/github/start", {
      method: "POST",
      headers: { Origin: ORIGIN },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    assert.equal(started.status, 200)
    const url = new URL(((await started.json()) as { url: string }).url)
    github.challenges.set(code, url.searchParams.get("code_challenge") ?? "")
    const state = url.searchParams.get("state") ?? ""
    const setCookie = started.headers.getSetCookie()[0]
    return { url, state, setCookie, cookie: setCookie.split(";")[0], back: `/access/github/callback?code=${code}&state=${state}` }
  }
  async function signIn(code?: string) {
    const { back, cookie } = await approve(code)
    const response = await ask(back, { headers: { Cookie: cookie } })
    const session = response.headers.getSetCookie().find((c) => c.startsWith("surfsense_session=")) ?? ""
    return { response, session, cookie: session.split(";")[0] }
  }
  return { ask, verify, approve, signIn, github, dataDir: folder }
}

test("the owner's GitHub account signs in and opens the app", async (t) => {
  const { approve, ask, verify, signIn } = await serve(t)
  assert.equal(await verify(), 401)

  const { url, setCookie } = await approve()
  assert.equal(url.pathname, "/login/oauth/authorize")
  assert.equal(url.searchParams.get("redirect_uri"), `${ORIGIN}/access/github/callback`)
  assert.equal(url.searchParams.get("code_challenge_method"), "S256")
  // Nothing is asked of the account but who it is.
  assert.equal(url.searchParams.get("scope"), "")
  assert.match(setCookie, /HttpOnly/)
  assert.match(setCookie, /Secure/)
  // GitHub's redirect is cross-site, which a Strict cookie would miss.
  assert.match(setCookie, /SameSite=Lax/)

  const { response, session, cookie } = await signIn("code-2")
  assert.equal(response.status, 303)
  assert.equal(response.headers.get("location"), "/")
  assert.match(session, /SameSite=Strict/)
  assert.match(session, /Secure/)
  assert.equal(await verify(cookie), 200)
  const state = await (await ask("/access/state", { headers: { Cookie: cookie } })).json()
  assert.deepEqual(state, {
    password: false,
    signedIn: true,
    host: false,
    source: null,
    signInOff: false,
    github: true,
  })
})

test("another account is refused, whatever name and email it shows", async (t) => {
  const { signIn, github, verify } = await serve(t)
  // The same login, name and email; and an id that only looks equal.
  for (const [index, id] of [2002, String(OWNER), null, undefined].entries()) {
    github.who = account(id)
    const { response, session } = await signIn(`code-${index}`)
    assert.equal(response.headers.get("location"), "/?sign-in=refused")
    assert.equal(session, "")
  }
  assert.equal(await verify(), 401)
})

test("the offline check gets its sign-in back, and no other page can be named", async (t) => {
  const { approve, ask, github } = await serve(t)
  const land = async (code: string, page: unknown) => {
    const { back, cookie } = await approve(code, { page })
    return (await ask(back, { headers: { Cookie: cookie } })).headers.get("location")
  }
  assert.equal(await land("code-1", "/offline-check.html"), "/offline-check.html")
  for (const [index, page] of ["https://evil.example/", "//evil.example", "/api/documents", 7].entries()) {
    assert.equal(await land(`code-x${index}`, page), "/")
  }
  github.who = account(2002)
  assert.equal(await land("code-2", "/offline-check.html"), "/offline-check.html?sign-in=refused")
})

test("a forged, missing or replayed return is refused before GitHub is asked", async (t) => {
  const { approve, ask, github } = await serve(t)
  const failed = async (path: string, cookie?: string) => {
    const response = await ask(path, { headers: cookie ? { Cookie: cookie } : {} })
    assert.equal(response.headers.get("location"), "/?sign-in=failed")
    assert.ok(!response.headers.getSetCookie().some((c) => c.startsWith("surfsense_session=")))
  }
  const { back, cookie } = await approve()
  await failed("/access/github/callback?code=code-1&state=forged", cookie)
  await failed("/access/github/callback?code=code-1", cookie)
  // A link opened in a browser that did not start it.
  await failed(back)
  await failed(back, "surfsense_github_state=forged")
  assert.equal(github.exchanges, 0)

  assert.equal((await ask(back, { headers: { Cookie: cookie } })).headers.get("location"), "/")
  await failed(back, cookie)
  assert.equal(github.exchanges, 1)
})

test("a sign-in left for ten minutes is refused", async (t) => {
  const { approve, ask, github } = await serve(t)
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() })
  const { back, cookie } = await approve()
  t.mock.timers.setTime(Date.now() + 10 * 60_000 + 1)
  const response = await ask(back, { headers: { Cookie: cookie } })
  assert.equal(response.headers.get("location"), "/?sign-in=failed")
  assert.equal(github.exchanges, 0)
})

test("a cancelled sign-in or a GitHub error opens nothing", async (t) => {
  const { approve, ask, github, signIn } = await serve(t)
  const { state, cookie } = await approve()
  const cancelled = await ask(`/access/github/callback?error=access_denied&state=${state}`, { headers: { Cookie: cookie } })
  assert.equal(cancelled.headers.get("location"), "/?sign-in=failed")
  github.userStatus = 401
  const revoked = await signIn("code-2")
  assert.equal(revoked.response.headers.get("location"), "/?sign-in=failed")
  assert.equal(revoked.session, "")
})

test("no password opens it, set before or tried now", async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), "surfsense-github-"))
  t.after(() => rmSync(dataDir, { recursive: true, force: true }))
  await setPassword(dataDir, PASSWORD)
  const { ask, verify } = await serve(t, { dataDir })
  for (const path of ["/access/sign-in", "/access/password"]) {
    const response = await ask(path, {
      method: "POST",
      headers: { Origin: ORIGIN, "Content-Type": "application/json" },
      body: JSON.stringify({ password: PASSWORD, current: PASSWORD }),
    })
    assert.equal(response.status, 409)
    assert.equal(response.headers.get("set-cookie"), null)
  }
  assert.equal(await verify(), 401)
})

test("a session ends for another configured account, after thirty days, and everywhere at once", async (t) => {
  const { signIn, verify, ask, dataDir } = await serve(t)
  const { cookie } = await signIn("code-1")
  const phone = (await signIn("code-2")).cookie

  const other = await serve(t, { dataDir, userId: 2002 })
  assert.equal(await other.verify(cookie), 401)

  const everywhere = (headers: Record<string, string>) =>
    ask("/access/sign-out-everywhere", { method: "POST", headers: { Origin: ORIGIN, ...headers } })
  assert.equal((await everywhere({})).status, 403)
  assert.equal((await everywhere({ Cookie: cookie, Origin: "https://evil.example" })).status, 403)
  assert.equal(await verify(phone), 200)
  assert.equal((await everywhere({ Cookie: cookie })).status, 204)
  assert.equal(await verify(phone), 401)
  assert.equal(await verify(cookie), 401)

  const fresh = (await signIn("code-3")).cookie
  assert.equal(await verify(fresh), 200)
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 30 * 24 * 60 * 60_000 + 1000 })
  assert.equal(await verify(fresh), 401)
})

test("it starts only on its own address, and only from its own page", async (t) => {
  const { ask, verify } = await serve(t)
  const elsewhere = await ask("/access/github/start", {
    method: "POST",
    host: "localhost:4931",
    headers: { Origin: "http://localhost:4931" },
  })
  // The cookie and GitHub's return belong to the one address, so the browser goes there.
  assert.deepEqual(await elsewhere.json(), { url: `${ORIGIN}/` })
  assert.equal(elsewhere.headers.get("set-cookie"), null)
  const crossSite = await ask("/access/github/start", { method: "POST", headers: { Origin: "https://evil.example" } })
  assert.equal(crossSite.status, 403)
  // With no list given, its own address is the list.
  assert.equal(await verify("", "evil.example"), 403)
  assert.equal(await verify(), 401)
})

test("no secret or token reaches the browser, a file or the log", async (t) => {
  const lines: string[] = []
  for (const name of ["log", "warn", "error"] as const) t.mock.method(console, name, (...args: unknown[]) => lines.push(args.join(" ")))
  const { signIn, approve, github, dataDir } = await serve(t)
  const seen: string[] = []
  const { url, setCookie } = await approve("code-0")
  seen.push(String(url), setCookie)
  const right = await signIn("code-1")
  github.who = account(2002)
  const wrong = await signIn("code-2")
  for (const { response } of [right, wrong]) {
    seen.push(JSON.stringify([...response.headers]), await response.text())
    assert.equal(response.headers.get("cache-control"), "no-store")
    assert.equal(response.headers.get("referrer-policy"), "no-referrer")
  }
  for (const file of readdirSync(dataDir)) seen.push(readFileSync(join(dataDir, file), "utf8"))
  const all = [...seen, ...lines].join("\n")
  for (const secret of [CLIENT_SECRET, TOKEN, "code-1", "code-2"]) assert.ok(!all.includes(secret), secret)
})
