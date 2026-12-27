// FrostOS as a browser meets it: the built page and the real access service on
// one origin, as Caddy puts them, with invented accounts and no GitHub.
import { mkdtempSync, rmSync } from "node:fs"
import { readFile } from "node:fs/promises"
import { createServer, request as ask, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { extname, join, resolve } from "node:path"

import type { BrowserContext } from "playwright"

import { endEverySession, sessionVersion } from "../headless/access/github-session-version.ts"
import { startAccess } from "../headless/access/server.ts"
import { COOKIE, issue, sessionKey } from "../headless/access/session.ts"

export const DIST = resolve(process.env.FROSTOS_DIST ?? join(import.meta.dirname, "../frontend/dist"))
export const PAGE = "/offline-check.html"

const OWNER = 1001
const SECRET = "a".repeat(64) // pragma: allowlist secret
const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".webmanifest": "application/manifest+json",
}

type Install = { userId: number; secret: string }

export async function startFrostOS() {
  const dataDir = mkdtempSync(join(tmpdir(), "frostos-acceptance-"))
  let install: Install = { userId: OWNER, secret: SECRET }
  let access: Server
  /** A status every /access request gets instead of the service's own answer. */
  let gateway: number | null = null
  const paths: string[] = []

  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? "/", "http://frostos")
    if (pathname.startsWith("/access/")) {
      paths.push(pathname)
      if (gateway !== null) return response.writeHead(gateway).end()
      const { port } = access.address() as AddressInfo
      const onward = ask(
        {
          port,
          host: "127.0.0.1",
          path: request.url,
          method: request.method,
          headers: { ...request.headers, "x-forwarded-host": request.headers.host, "x-forwarded-for": "192.0.2.1" },
        },
        (answer) => answer.pipe(response.writeHead(answer.statusCode ?? 502, answer.headers)),
      )
      onward.on("error", () => response.writeHead(502).end())
      return request.pipe(onward)
    }
    // The page's own files only: anything else it asked for would be a fault.
    if (!/^\/(assets\/[\w.-]+|offline-check[\w.-]*)$/.test(pathname)) return response.writeHead(404).end()
    try {
      const body = await readFile(join(DIST, pathname))
      response.writeHead(200, { "Content-Type": TYPES[extname(pathname)] ?? "application/octet-stream" }).end(body)
    } catch {
      response.writeHead(404).end()
    }
  })
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready))
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  async function run(next: Partial<Install>) {
    access?.close()
    install = { ...install, ...next }
    access = await startAccess({
      dataDir,
      secret: install.secret,
      allowedHosts: "",
      signInOff: false,
      github: { clientId: "invented", clientSecret: "invented", userId: install.userId, origin }, // pragma: allowlist secret
      gateway: () => null,
    })
  }
  await run({})

  return {
    origin,
    page: origin + PAGE,
    paths,
    /** What a return from GitHub leaves in the browser. */
    async signIn(context: BrowserContext) {
      const value = issue(sessionKey(install.secret, install.userId), sessionVersion(dataDir), Date.now())
      await context.addCookies([{ name: COOKIE, value, url: origin, httpOnly: true, sameSite: "Strict" }])
    },
    /** From another device. */
    signOutEverywhere: () => endEverySession(dataDir),
    /** The same address, now another account's or another installation's. */
    become: run,
    behind(status: number | null) {
      gateway = status
    },
    async stop() {
      server.closeAllConnections()
      server.close()
      access.close()
      rmSync(dataDir, { recursive: true, force: true })
    },
  }
}

export type FrostOS = Awaited<ReturnType<typeof startFrostOS>>
