// Sign-in with one GitHub account, named by its permanent id: a login, a name or
// an email can pass to someone else (ADR 0099). The token GitHub gives answers
// one question, who this is, and is then dropped.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto"

export type GitHubAccount = {
  clientId: string
  clientSecret: string
  userId: number
  /** The one address the app is opened on, such as https://mac.tailnet.ts.net. */
  origin: string
  /** GitHub itself, unless a test stands in for it. */
  web?: string
  api?: string
}

export type Outcome = "owner" | "refused" | "failed"

export const CALLBACK = "/access/github/callback"
// The pages a sign-in may return to. Never an address the request names.
const PAGES = ["/", "/offline-check.html"]
const STATE_COOKIE = "surfsense_github_state"
// As long as GitHub keeps its code.
const PENDING_MS = 10 * 60_000
// One owner needs a few at most; this only bounds the memory.
const MAX_PENDING = 50
const TIMEOUT_MS = 10_000

const random = () => randomBytes(32).toString("base64url")

function same(a: string, b: string): boolean {
  const [left, right] = [Buffer.from(a), Buffer.from(b)]
  return left.length === right.length && timingSafeEqual(left, right)
}

export class GitHubSignIn {
  private account: GitHubAccount
  private pending = new Map<string, { verifier: string; until: number; page: string }>()

  constructor(account: GitHubAccount) {
    this.account = account
  }

  /** Where to send the browser, and the cookie that ties the answer to it. */
  start(now: number, page?: unknown): { url: string; cookie: string } {
    for (const [state, { until }] of this.pending) if (until <= now) this.pending.delete(state)
    if (this.pending.size >= MAX_PENDING) this.pending.delete(this.pending.keys().next().value as string)
    const state = random()
    const verifier = random()
    this.pending.set(state, { verifier, until: now + PENDING_MS, page: PAGES.find((known) => known === page) ?? PAGES[0] })
    const url = new URL("/login/oauth/authorize", this.account.web ?? "https://github.com")
    url.search = new URLSearchParams({
      client_id: this.account.clientId,
      redirect_uri: this.account.origin + CALLBACK,
      // No scope: public facts are enough to say who it is.
      scope: "",
      state,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
      // Otherwise a refused account would be used again without a word.
      prompt: "select_account",
    }).toString()
    return { url: url.href, cookie: this.stateCookie(state, PENDING_MS / 1000) }
  }

  /** Settles a return from GitHub. Each start is used once, right or wrong. */
  async finish(query: URLSearchParams, cookies: string | undefined, now: number): Promise<{ outcome: Outcome; page: string }> {
    const state = query.get("state") ?? ""
    const held = cookies
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${STATE_COOKIE}=`))
      ?.slice(STATE_COOKIE.length + 1)
    const answer = (outcome: Outcome, page = PAGES[0]) => ({ outcome, page })
    if (!state || !held || !same(state, held)) return answer("failed")
    const flow = this.pending.get(state)
    this.pending.delete(state)
    const code = query.get("code")
    if (!flow || flow.until <= now || !code) return answer("failed", flow?.page)
    try {
      const owner = (await this.whoIs(code, flow.verifier)) === this.account.userId
      return answer(owner ? "owner" : "refused", flow.page)
    } catch (error) {
      console.error(`[access] GitHub sign-in failed: ${(error as Error).message}`)
      return answer("failed", flow.page)
    }
  }

  clearedCookie(): string {
    return this.stateCookie("", 0)
  }

  private stateCookie(value: string, seconds: number): string {
    // Lax: GitHub's redirect back is cross-site, which never carries a Strict one.
    return [
      `${STATE_COOKIE}=${value}`,
      "Path=/access/github",
      "HttpOnly",
      "SameSite=Lax",
      `Max-Age=${seconds}`,
      ...(this.account.origin.startsWith("https:") ? ["Secure"] : []),
    ].join("; ")
  }

  private async whoIs(code: string, verifier: string): Promise<unknown> {
    const exchanged = await fetch(new URL("/login/oauth/access_token", this.account.web ?? "https://github.com"), {
      method: "POST",
      headers: { Accept: "application/json" },
      body: new URLSearchParams({
        client_id: this.account.clientId,
        client_secret: this.account.clientSecret,
        code,
        redirect_uri: this.account.origin + CALLBACK,
        code_verifier: verifier,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const { access_token: token } = (await exchanged.json()) as { access_token?: unknown }
    // GitHub answers a wrong code with 200 and an error of its own.
    if (!exchanged.ok || typeof token !== "string") throw new Error("no token was given")
    const user = await fetch(new URL("/user", this.account.api ?? "https://api.github.com"), {
      headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "User-Agent": "SurfSense" },
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!user.ok) throw new Error(`the account was not given (${user.status})`)
    return ((await user.json()) as { id?: unknown }).id
  }
}
