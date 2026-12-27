// Who SurfSense lets in: anyone with the password, unless the server's setup
// names one GitHub account (SURFSENSE_AUTH=github) or says its own proxy or VPN
// signs people in (SURFSENSE_AUTH=none).
import type { GitHubAccount } from "./access/github-sign-in.ts"

type Env = Record<string, string | undefined>

export type SignInMode = { kind: "password" } | { kind: "none" } | { kind: "github"; github: GitHubAccount }

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"])

function given(env: Env, name: string): string {
  const value = env[name]?.trim()
  if (!value) throw new Error(`SURFSENSE_AUTH=github needs ${name}`)
  return value
}

function githubAccount(env: Env): GitHubAccount {
  if (env.SURFSENSE_PASSWORD) {
    throw new Error("SURFSENSE_AUTH=github takes no password; leave SURFSENSE_PASSWORD empty")
  }
  const id = given(env, "SURFSENSE_GITHUB_USER_ID")
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
    throw new Error("SURFSENSE_GITHUB_USER_ID is the account's number, not its name")
  }
  const address = given(env, "SURFSENSE_ORIGIN")
  const url = URL.canParse(address) ? new URL(address) : null
  const secure = url?.protocol === "https:" || (url?.protocol === "http:" && LOOPBACK.has(url.hostname))
  if (!url || !secure || url.username || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("SURFSENSE_ORIGIN is the https:// address SurfSense is opened on, with no path")
  }
  return {
    clientId: given(env, "SURFSENSE_GITHUB_CLIENT_ID"),
    clientSecret: given(env, "SURFSENSE_GITHUB_CLIENT_SECRET"),
    userId: Number(id),
    origin: url.origin,
  }
}

export function signInMode(env: Env): SignInMode {
  const auth = env.SURFSENSE_AUTH?.trim()
  if (!auth) return { kind: "password" }
  if (auth === "none") return { kind: "none" }
  if (auth === "github") return { kind: "github", github: githubAccount(env) }
  throw new Error(
    `SURFSENSE_AUTH is "${auth}"; leave it empty for a password, set "github" for one GitHub account, or "none" to turn sign-in off`,
  )
}
