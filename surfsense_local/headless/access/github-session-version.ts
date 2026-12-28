// The number each GitHub session carries. Raising it signs every device out, as
// a changed password does where there is one (ADR 0099). It starts at a random
// number, so a folder that lost this file, or a recovered one, matches no
// session from before.
import { randomInt } from "node:crypto"
import { readFileSync, renameSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const path = (dataDir: string) => join(dataDir, "github-access.json")

export function sessionVersion(dataDir: string): number {
  try {
    const { version } = JSON.parse(readFileSync(path(dataDir), "utf8")) as { version: unknown }
    if (!Number.isSafeInteger(version)) throw new Error("github-access.json has no version")
    return version as number
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
    return write(dataDir, randomInt(2 ** 48 - 1))
  }
}

export function endEverySession(dataDir: string): void {
  write(dataDir, sessionVersion(dataDir) + 1)
}

function write(dataDir: string, version: number): number {
  const temporary = `${path(dataDir)}.tmp`
  writeFileSync(temporary, JSON.stringify({ version }), { mode: 0o600 })
  renameSync(temporary, path(dataDir))
  return version
}
