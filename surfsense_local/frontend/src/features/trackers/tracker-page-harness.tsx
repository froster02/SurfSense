import { act, screen } from "@testing-library/react"
import { vi } from "vitest"
import contract from "../../../../backend/tests/unit/trackers/detail_contract.json"
import { TrackerPage } from "./tracker-page"
import type { TrackerSource, TrackerView } from "./tracker-sources"

// Set-up shared by the tracker page tests. The replies are the ones the backend
// pins, so a test here fails when the two sides stop agreeing.

type Id = TrackerSource["id"]
export type Replies = Partial<Record<Id, unknown>>

export { contract }

/** The pinned reply of one source with some of its values changed. */
export function reply(id: Id, values: Record<string, unknown> = {}) {
  return {
    ...contract[id],
    values: { ...contract[id].values, ...values },
  }
}

export const page = (view: TrackerView, active = true) => (
  <TrackerPage
    view={view}
    active={active}
    onSelect={() => {}}
    onBack={() => {}}
  />
)

export function sourceOf(url: string): Id | null {
  const match = /\/trackers\/(study|leetcode|health|expenses)(\?|$)/.exec(url)
  return (match?.[1] as Id | undefined) ?? null
}

/** Answers each source with the contract, or with what the test gives instead. */
export function serve(replies: Replies = contract, links: unknown[] = []) {
  const fetch = vi.fn(async (input: string) => {
    const id = sourceOf(input)
    return Response.json(
      id ? (replies[id] ?? { status: "disconnected" }) : { links }
    )
  })
  vi.stubGlobal("fetch", fetch)
  return fetch
}

/** Tracker reads only; the links list is read once and is no tracker. */
export function reads(fetch: ReturnType<typeof vi.fn>) {
  return (
    fetch.mock.calls
      // Docker's build puts /api before every path.
      .map(([input]) => String(input).replace(/^\/api/, ""))
      .filter((url) => sourceOf(url) !== null)
  )
}

/** Lets pending promises and their state updates settle under fake timers. */
export async function settle() {
  for (let i = 0; i < 10; i++) await act(async () => {})
}

/** Real time for a zero-delay read to start, so "no read" is an observation. */
export const pause = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })

/** A read that waits until its signal aborts, like a slow network. */
export const hanging = (init: RequestInit) =>
  new Promise<Response>((_, reject) =>
    init.signal?.addEventListener("abort", () =>
      reject(new DOMException("aborted", "AbortError"))
    )
  )

/** A request the test settles by hand. */
export function deferred() {
  let settle!: (response: Response) => void
  const promise = new Promise<Response>((resolve) => (settle = resolve))
  return { promise, settle }
}

export const refreshButton = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name: `Refresh ${name}` })

export const region = (name: string) => screen.getByRole("region", { name })
