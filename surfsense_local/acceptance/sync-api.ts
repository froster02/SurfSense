// The Python side of a sync, as a process a test can kill and start again.
import { spawn, type ChildProcess } from "node:child_process"
import { existsSync } from "node:fs"
import { createServer, type AddressInfo } from "node:net"
import { join } from "node:path"

const BACKEND_PYTHON = join(import.meta.dirname, "../backend/.venv/bin/python")
const PYTHON = process.env.FROSTOS_PYTHON ?? (existsSync(BACKEND_PYTHON) ? BACKEND_PYTHON : "python3")

async function freePort(): Promise<number> {
  const server = createServer()
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready))
  const { port } = server.address() as AddressInfo
  await new Promise((closed) => server.close(closed))
  return port
}

export class SyncApi {
  port = 0
  private child: ChildProcess | undefined
  private env: Record<string, string>

  constructor(dataDir: string, secret: string, owner: number) {
    this.env = {
      SURFSENSE_LOCAL_DATA_DIR: dataDir,
      SURFSENSE_LOCAL_SECRET: secret,
      SURFSENSE_LOCAL_OWNER_GITHUB_ID: String(owner),
    }
  }

  async start() {
    this.port = await freePort()
    const child = spawn(PYTHON, [join(import.meta.dirname, "sync_api.py"), String(this.port)], {
      env: { PATH: process.env.PATH, ...this.env },
      stdio: ["ignore", "inherit", "inherit"],
    })
    this.child = child
    for (let tries = 0; tries < 200; tries++) {
      if (child.exitCode !== null) throw new Error(`the sync API did not start (${PYTHON})`)
      const up = await fetch(`http://127.0.0.1:${this.port}/openapi.json`).then(
        (answer) => answer.ok,
        () => false,
      )
      if (up) return
      await new Promise((later) => setTimeout(later, 50))
    }
    throw new Error("the sync API did not answer")
  }

  /** As a power cut would: no chance to finish anything. */
  async kill() {
    const child = this.child
    if (!child || child.exitCode !== null || child.signalCode !== null) return
    const gone = new Promise((exited) => child.once("exit", exited))
    child.kill("SIGKILL")
    await gone
  }
}
