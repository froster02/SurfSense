import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { Plugin, Rolldown } from "vite"

const WORKER = join(import.meta.dirname, "offline-shell-worker.js")

/** Every file `page` loads, itself first. */
export function shellFiles(
  page: string,
  bundle: Rolldown.OutputBundle
): string[] {
  const files = new Set([page])
  const add = (name: string) => {
    if (files.has(name)) return
    files.add(name)
    const output = bundle[name]
    if (output?.type !== "chunk") return
    const { importedCss, importedAssets } = output.viteMetadata ?? {}
    for (const next of [
      ...output.imports,
      ...output.dynamicImports,
      ...(importedCss ?? []),
      ...(importedAssets ?? []),
    ])
      add(next)
  }
  const html = String((bundle[page] as Rolldown.OutputAsset).source)
  for (const name of Object.keys(bundle)) if (html.includes(name)) add(name)
  return [...files]
}

/**
 * Writes the page's service worker, which keeps that page's files, and nothing
 * else, for use without a connection. Each file is held to its hash, so a server
 * halfway through an update cannot leave a mix of two versions (ADR 0100).
 */
export function offlineShell(page: string): Plugin {
  return {
    name: "offline-shell",
    apply: "build",
    writeBundle({ dir }, bundle) {
      const files = shellFiles(page, bundle).map((name) => [
        `/${name}`,
        `sha256-${createHash("sha256")
          .update(readFileSync(join(dir!, name)))
          .digest("base64")}`,
      ])
      const list = JSON.stringify(files)
      const version = createHash("sha256").update(list).digest("hex")
      writeFileSync(
        join(dir!, page.replace(/\.html$/, "-worker.js")),
        readFileSync(WORKER, "utf8")
          .replace("__FILES__", () => list)
          .replace("__VERSION__", () => version.slice(0, 16))
      )
    },
  }
}
