// FrostOS as a browser meets it: the built page and the real access service on
// one origin, as Caddy puts them, with invented accounts and no GitHub.
import { copyFileSync, mkdtempSync, rmSync } from "node:fs"
import { readFile } from "node:fs/promises"
import { createServer, request as ask, type IncomingMessage, type Server, type ServerResponse } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { extname, join, resolve } from "node:path"
import { DatabaseSync } from "node:sqlite"

import type { BrowserContext } from "playwright"

import { endEverySession, sessionVersion } from "../headless/access/github-session-version.ts"
import { startAccess } from "../headless/access/server.ts"
import { COOKIE, issue, sessionKey } from "../headless/access/session.ts"
import { SyncApi } from "./sync-api.ts"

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

/** What happens to one operation on its way to the sync API and back. */
export type Fault =
  // It never arrives.
  | "lost"
  // It is decided, and the answer never comes back.
  | "answer-lost"
  // It is decided, and the answer waits for `release`.
  | "answer-held"

export async function startFrostOS({ sync = false } = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), "frostos-acceptance-"))
  let install: Install = { userId: OWNER, secret: SECRET }
  let access: Server
  /** A status every /access request gets instead of the service's own answer. */
  let gateway: number | null = null
  const paths: string[] = []
  /** What became of each request to the sync API: names and results only. */
  const trace: string[] = []
  const api = sync ? new SyncApi(dataDir, SECRET, OWNER) : null
  await api?.start()
  const faults: Fault[] = []
  let release = () => {}
  let held = Promise.resolve()

  /** Caddy's part: the access service is asked first, then /api goes on without its prefix. */
  async function toApi(request: IncomingMessage, response: ServerResponse) {
    const chunks: Buffer[] = []
    for await (const chunk of request) chunks.push(chunk as Buffer)
    const { port } = access.address() as AddressInfo
    const verdict = await fetch(`http://127.0.0.1:${port}/verify`, {
      headers: {
        cookie: request.headers.cookie ?? "",
        "x-forwarded-host": request.headers.host ?? "",
        "x-forwarded-for": "192.0.2.1",
        "x-forwarded-uri": request.url ?? "",
      },
    })
    const called = `${request.method} ${request.url!.split("?")[0]}`
    if (!verdict.ok) {
      trace.push(`${called}: sign-in ${verdict.status}`)
      return response.writeHead(verdict.status).end()
    }
    const fault = request.method === "POST" ? faults.shift() : undefined
    if (!api || gateway !== null) return response.writeHead(gateway ?? 502).end()
    if (fault === "lost") return request.socket.destroy()
    try {
      const answer = await fetch(`http://127.0.0.1:${api.port}${request.url!.slice("/api".length)}`, {
        method: request.method,
        headers: { "Content-Type": "application/json" },
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      })
      const body = await answer.text()
      trace.push(`${called}: ${answer.status}${fault ? ` ${fault}` : ""}`)
      if (fault === "answer-lost") return request.socket.destroy()
      if (fault === "answer-held") await held
      response.writeHead(answer.status, { "Content-Type": "application/json" }).end(body)
    } catch (error) {
      trace.push(`${called}: ${String((error as Error).cause ?? error)}`)
      response.writeHead(502).end()
    }
  }

  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? "/", "http://frostos")
    const file = pathname === "/" ? "/index.html" : pathname
    if (pathname.startsWith("/api/")) return toApi(request, response)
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
    // The pages' own files only: anything else they asked for would be a fault.
    if (!/^\/(assets\/[\w.-]+|offline-check[\w.-]*|index\.html)$/.test(file)) return response.writeHead(404).end()
    try {
      const body = await readFile(join(DIST, file))
      response.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" }).end(body)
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
    dataDir,
    paths,
    trace,
    api: api!,
    /** For the next operations, one each. */
    next(...given: Fault[]) {
      faults.push(...given)
      if (given.includes("answer-held")) held = new Promise((resolve) => (release = resolve))
    },
    release: () => release(),
    /** The server's own view: every record, deleted ones too. */
    async records(): Promise<{ version: number; deleted: boolean; fields: { text?: string; done?: boolean } }[]> {
      const answer = await fetch(`http://127.0.0.1:${api!.port}/sync/rehearsal/records`)
      return ((await answer.json()) as { records: [] }).records
    },
    /** Keeps the sync store as it is now. The answer puts it back, as a recovery does. */
    async backUp() {
      const [file, copy] = ["sync/rehearsal.db", "backup.db"].map((name) => join(dataDir, name))
      await api!.kill()
      const whole = new DatabaseSync(file)
      whole.exec("PRAGMA wal_checkpoint(TRUNCATE)")
      whole.close()
      copyFileSync(file, copy)
      await api!.start()
      return async () => {
        await api!.kill()
        for (const end of ["", "-wal", "-shm"]) rmSync(file + end, { force: true })
        copyFileSync(copy, file)
        const restored = new DatabaseSync(file)
        // As docker/frostos/backup/frostos_backup/restore.py does.
        restored.prepare("UPDATE history SET id = ?").run(crypto.randomUUID())
        restored.close()
        await api!.start()
      }
    },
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
      release()
      await api?.kill()
      server.closeAllConnections()
      server.close()
      access.close()
      rmSync(dataDir, { recursive: true, force: true })
    },
  }
}

export type FrostOS = Awaited<ReturnType<typeof startFrostOS>>
