import { setSignedOutHandler } from "@/lib/api"

import { settleSignOut, signOutOwed } from "@/features/offline/sign-out-owed"

import { getAccessState, type AccessState } from "./api"

export type Access =
  // Before the first answer; nothing has been refused yet.
  | "starting"
  // The API refused a request, and nobody knows yet who is asking.
  | "checking"
  | "open"
  | "sign-in"
  | "github"
  | "setup"
  // The API refused a request, and the access service cannot say why.
  | "unverified"

function accessFor(state: AccessState): Access {
  if (state.signInOff || state.signedIn) return "open"
  if (state.github) return "github"
  return state.password ? "sign-in" : "setup"
}

/**
 * Decides whether the app may show. A 401 from the API locks it at once, and
 * only an answer newer than that 401 opens it again. `signsIn` says whether
 * this instance is known to have a way to sign in.
 */
export function watchAccess(show: (access: Access, signsIn: boolean) => void) {
  let current: Access = "starting"
  let signsIn = false
  let screen: Access = "sign-in"
  // Counts openings and questions. A request keeps the period it was sent in,
  // so its refusal does not end a later one.
  let period = 0
  // Another request was refused while the check was under way.
  let overtaken = false
  // The app opened again by itself after a refusal, which it may do once.
  let reopened = false

  const set = (next: Access) => {
    current = next
    show(next, signsIn)
  }
  const begin = () => {
    const mine = ++period
    setSignedOutHandler(() => refuse(mine))
    return mine
  }
  const ask = async (): Promise<Access> => {
    try {
      // A sign-out made offline ends the session before it opens anything.
      await settleSignOut()
      const state = await getAccessState()
      signsIn = (state.password || state.github === true) && !state.signInOff
      screen = state.github ? "github" : "sign-in"
      return accessFor(state)
    } catch {
      return "unverified"
    }
  }
  const open = () => {
    begin()
    set("open")
  }
  const check = async () => {
    const mine = begin()
    overtaken = false
    set("checking")
    const next = await ask()
    if (mine !== period) return
    if (next !== "open") return set(next)
    if (overtaken) return void check()
    // Signed in, and yet refused again: asking on would only go in circles.
    if (reopened) return set("unverified")
    reopened = true
    open()
  }
  const refuse = (sentIn: number) => {
    // A screen that waits for the owner has nothing to learn from it.
    if (current === "checking") overtaken = true
    else if (current === "open" && sentIn === period) void check()
  }

  return {
    start: async () => {
      const mine = begin()
      const next = await ask()
      if (mine !== period) return
      // Nothing was refused and nothing is loaded. The service is part of the
      // image; without it the API still refuses, and that locks the app.
      const owed = next === "unverified" && (await signOutOwed())
      if (mine !== period) return
      if (next === "unverified" && !owed) open()
      else set(next)
    },
    stop: () => {
      period++
      setSignedOutHandler(null)
    },
    /** Asks again because the owner said so; the screen stays meanwhile. */
    retry: async () => {
      reopened = false
      const mine = begin()
      const next = await ask()
      if (mine !== period) return
      if (next === "open") open()
      else set(next)
    },
    /** The access service has just accepted a password. */
    enter: () => {
      reopened = false
      open()
    },
    signIn: () => set(screen),
  }
}
