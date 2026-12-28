import { cleanup, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "@/test-utils"
import {
  contract,
  deferred,
  page,
  pause,
  reads,
  refreshButton,
  sourceOf,
} from "./tracker-page-harness"
import type { TrackerSource, TrackerView } from "./tracker-sources"

// jsdom keeps the focus on a button that is switched off and a browser does not,
// so these also ask that it never is. The focus itself is checked in Chromium:
// surfsense_local/acceptance/tracker-focus.test.ts.

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

type Id = TrackerSource["id"]

/** Answers `first`, then holds every later read of `id` for the test to settle. */
function holdSecondRead(id: Id, first: () => Response) {
  const held = deferred()
  let calls = 0
  const fetch = vi.fn(async (input: string) => {
    const source = sourceOf(input)
    if (!source) return Response.json({ links: [] })
    if (source !== id) return Response.json(contract[source])
    return ++calls === 1 ? first() : held.promise
  })
  vi.stubGlobal("fetch", fetch)
  const count = () => reads(fetch).filter((url) => sourceOf(url) === id).length
  return { settle: held.settle, count }
}

async function pressWhileHeld(
  button: () => HTMLButtonElement,
  count: () => number
) {
  const user = userEvent.setup()
  await waitFor(() =>
    expect(button().getAttribute("aria-disabled")).not.toBe("true")
  )
  button().focus()
  await user.keyboard("{Enter}")
  await waitFor(() => expect(count()).toBe(2))
  await waitFor(() =>
    expect(button().getAttribute("aria-disabled")).toBe("true")
  )
  expect(button().disabled).toBe(false)
  expect(document.activeElement).toBe(button())
  await user.keyboard("{Enter}")
  await user.keyboard(" ")
  await user.click(button())
  await pause()
  expect(count()).toBe(2)
  expect(document.activeElement).toBe(button())
}

const places: [TrackerView, string, Id][] = [
  ["study", "Study Sprint", "study"],
  ["leetcode", "LeetCode", "leetcode"],
  ["health", "Health & Sleep", "health"],
  ["gym", "Gym", "health"],
  ["expenses", "Expenses", "expenses"],
  ["overview", "Study Sprint", "study"],
]
const outcomes: [string, (id: Id) => Response][] = [
  ["success", (id) => Response.json(contract[id])],
  ["failure", () => new Response(null, { status: 503 })],
]

it.each(
  places.flatMap(([view, name, id]) =>
    outcomes.map(([outcome, answer]) => ({ view, name, id, outcome, answer }))
  )
)(
  "keeps the focus on Refresh and reads once: $view, $outcome",
  async ({ view, name, id, outcome, answer }) => {
    const { settle, count } = holdSecondRead(id, () =>
      Response.json(contract[id])
    )
    render(page(view))
    await screen.findByRole("button", { name: `Refresh ${name}` })
    await waitFor(() => expect(count()).toBe(1))
    await pressWhileHeld(() => refreshButton(name), count)

    settle(answer(id))
    await waitFor(() =>
      expect(refreshButton(name).getAttribute("aria-disabled")).toBe("false")
    )
    expect(document.activeElement).toBe(refreshButton(name))
    expect(screen.queryAllByText(/Sync failed/).length > 0).toBe(
      outcome === "failure"
    )
  }
)

const signIn = {
  status: "pending",
  url: "https://project.supabase.co/auth/v1/authorize?provider=github",
  callback: "http://127.0.0.1:4929/api/trackers/study/callback",
}

it.each([
  {
    name: "Try again",
    view: "study" as const,
    first: () => new Response(null, { status: 503 }),
  },
  {
    name: "Try again Study Sprint",
    view: "overview" as const,
    first: () => new Response(null, { status: 503 }),
  },
  {
    name: "Check sign-in",
    view: "study" as const,
    first: () => Response.json(signIn),
  },
])(
  "keeps the focus on “$name” ($view) while it reads",
  async ({ name, view, first }) => {
    const { settle, count } = holdSecondRead("study", first)
    render(page(view))
    const button = () => screen.getByRole<HTMLButtonElement>("button", { name })
    await screen.findByRole("button", { name })
    await pressWhileHeld(button, count)
    settle(first())
    await waitFor(() =>
      expect(button().getAttribute("aria-disabled")).toBe("false")
    )
    expect(document.activeElement).toBe(button())
  }
)
