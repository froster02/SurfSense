import { execFileSync } from "node:child_process"
import { join } from "node:path"

/** Private answers never land where git could pick them up. */
export function refuseTracked(directory, names) {
  let inside
  try {
    inside = execFileSync("git", ["-C", directory, "rev-parse", "--is-inside-work-tree"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim()
  } catch {
    return
  }
  if (inside !== "true") return
  try {
    for (const name of names) {
      execFileSync("git", ["-C", directory, "check-ignore", "-q", join(directory, name)])
    }
  } catch {
    throw new Error("the folder is inside a git repository that does not ignore it; choose a private folder")
  }
}
