import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { runInNewContext } from "node:vm"
import { expect, it, vi } from "vitest"

import { offlineShell } from "./offline-shell"

const FILES: Record<string, string> = {
  "check.html": '<script src="./a.js"></script><link href="./a.css">',
  "a.js": "import './shared.js'",
  "shared.js": "1",
  "a.css": "p{}",
  "index.html": "<script src='./app.js'></script>",
  "app.js": "the rest of the app",
}

function build(files = FILES) {
  const dir = mkdtempSync(join(tmpdir(), "offline-shell-"))
  for (const [name, text] of Object.entries(files))
    writeFileSync(join(dir, name), text)
  const bundle = Object.fromEntries(
    Object.entries(files).map(([name, source]) => [
      name,
      name.endsWith(".js")
        ? {
            type: "chunk",
            imports: name === "a.js" ? ["shared.js"] : [],
            dynamicImports: [],
          }
        : { type: "asset", source },
    ])
  )
  const { writeBundle } = offlineShell("check.html")
  ;(writeBundle as unknown as (o: object, b: object) => void)({ dir }, bundle)
  return readFileSync(join(dir, "check-worker.js"), "utf8")
}

/** The worker, run as a browser would, with what it kept and answered. */
function run(source: string) {
  const handlers: Record<string, (event: object) => void> = {}
  const kept: { path: string; integrity: string }[] = []
  const cache = {
    addAll: async (requests: typeof kept) => void kept.push(...requests),
    match: async (path: string) => `kept ${path}`,
  }
  const names = ["surfsense-shell-old", "someone-else"]
  const removed: string[] = []
  runInNewContext(source, {
    self: {
      location: { origin: "https://mac.example" },
      addEventListener: (name: string, handler: (event: object) => void) =>
        (handlers[name] = handler),
    },
    caches: {
      open: async (name: string) => (names.push(name), cache),
      keys: async () => names,
      delete: async (name: string) => removed.push(name),
    },
    Request: function (path: string, init: { integrity: string }) {
      return { path, integrity: init.integrity }
    },
    URL,
    fetch: vi.fn(),
  })
  const fire = async (name: string, event: object = {}) => {
    let answer: unknown
    const take = (value: unknown) => (answer = value)
    handlers[name]({ ...event, waitUntil: take, respondWith: take })
    return await answer
  }
  return { fire, kept, removed, names }
}

it("keeps the page's own files, each held to its hash", async () => {
  const { fire, kept } = run(build())
  await fire("install")
  expect(kept.map(({ path }) => path).sort()).toEqual([
    "/a.css",
    "/a.js",
    "/check.html",
    "/shared.js",
  ])
  expect(kept.find(({ path }) => path === "/a.css")?.integrity).toBe(
    `sha256-${createHash("sha256").update("p{}").digest("base64")}`
  )
})

it("never answers for the API, the sign-in, another site or a write", async () => {
  const { fire } = run(build())
  const ask = (url: string, method = "GET") =>
    fire("fetch", { request: { url, method } })
  expect(await ask("https://mac.example/check.html?sign-in=failed")).toBe(
    "kept /check.html"
  )
  for (const url of [
    "https://mac.example/api/documents",
    "https://mac.example/access/device-key",
    "https://mac.example/app.js",
    "https://evil.example/a.js",
  ])
    expect(await ask(url), url).toBeUndefined()
  expect(await ask("https://mac.example/a.js", "POST")).toBeUndefined()
})

it("is a new version when any file changes, and then drops only its own old ones", async () => {
  const [one, two] = [build(), build({ ...FILES, "shared.js": "2" })]
  expect(one).not.toBe(two)
  expect(build()).toBe(one)
  const { fire, removed } = run(two)
  await fire("install")
  await fire("activate")
  expect(removed).toEqual(["surfsense-shell-old"])
})
