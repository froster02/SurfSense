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
  reply,
  serve,
  settle,
  sourceOf,
} from "./tracker-page-harness"

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

const denied = () =>
  Response.json(
    {
      detail: {
        code: "egress_disabled",
        message: "private diagnostic",
        destination: "host:example.supabase.co",
        host: "example.supabase.co",
      },
    },
    { status: 403 }
  )
/** Answers Study with each given reply in turn, then keeps to the last. */
function serveStudy(...answers: (() => Response | Promise<Response>)[]) {
  let turn = 0
  const fetch = vi.fn(async (input: string, init?: RequestInit) => {
    if (init?.method === "DELETE")
      return Response.json({ status: "disconnected" })
    if (sourceOf(input) !== "study") return Response.json({ links: [] })
    return answers[Math.min(turn++, answers.length - 1)]()
  })
  vi.stubGlobal("fetch", fetch)
  return fetch
}
const live =
  (completed = 8) =>
  () =>
    Response.json(reply("study", { completed }))
const shown = () => screen.queryByText(/of 50 questions/)

it.each([
  [
    "unavailable",
    () => Response.json({ status: "unavailable" }),
    "Sync failed",
  ],
  [
    "offline",
    () => {
      throw new TypeError("private diagnostic")
    },
    "SurfSense is not responding",
  ],
  [
    "malformed",
    () => Response.json(reply("study", { completed: "private diagnostic" })),
    "Unexpected reply",
  ],
])(
  "keeps the last values, dated, through an %s refresh",
  async (_, answer, problem) => {
    serveStudy(live(), answer, live(9))
    render(page("study"))
    await screen.findByText(/of 50 questions/)
    const user = userEvent.setup()
    await user.click(refreshButton("Study Sprint"))
    expect(
      await screen.findByText(`${problem}. Showing values from 14:30 IST.`)
    ).toBeTruthy()
    expect(shown()).toBeTruthy()
    expect(document.body.textContent).not.toContain("private diagnostic")
    await user.click(refreshButton("Study Sprint"))
    expect(await screen.findByText("Updated 14:30 IST")).toBeTruthy()
    expect(screen.queryByText(/Showing values from/)).toBeNull()
  }
)

it.each([
  ["expired", () => Response.json({ status: "expired" }), "Sign in again"],
  [
    "disconnected",
    () => Response.json({ status: "disconnected" }),
    "Not connected",
  ],
  ["refused network access", denied, "Network access is off"],
  [
    "a signed-out session",
    () => new Response(null, { status: 401 }),
    "Sync failed",
  ],
])("clears the values on %s", async (_, answer, problem) => {
  serveStudy(live(), answer)
  render(page("study"))
  await screen.findByText(/of 50 questions/)
  await userEvent.setup().click(refreshButton("Study Sprint"))
  expect(await screen.findByRole("heading", { name: problem })).toBeTruthy()
  expect(shown()).toBeNull()
  expect(document.body.textContent).not.toContain("private diagnostic")
})

it("does not show yesterday's values as today's", async () => {
  const slow = deferred()
  serveStudy(live(), () => slow.promise)
  const view = render(page("study"))
  await screen.findByText(/of 50 questions/)
  view.rerender(page("study", false))
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 86_400_000)
  view.rerender(page("study"))
  await waitFor(() => expect(shown()).toBeNull())
  expect(screen.getByText("Checking…")).toBeTruthy()
})

it("drops a read in flight when the owner disconnects", async () => {
  const slow = deferred()
  const fetch = serveStudy(live(), () => slow.promise)
  render(page("study"))
  await screen.findByText(/of 50 questions/)
  const user = userEvent.setup()
  await user.click(refreshButton("Study Sprint"))
  await user.click(screen.getByRole("button", { name: "Disconnect" }))
  expect(
    await screen.findByRole("heading", { name: "Not connected" })
  ).toBeTruthy()
  slow.settle(live()())
  await pause()
  expect(shown()).toBeNull()
  expect(
    fetch.mock.calls.filter(([, init]) => init?.method === "DELETE")
  ).toHaveLength(1)
})

it.each([
  [
    "expenses",
    { spent: 1.5, weekly: { "2026-02-31": 0.75 }, monthly: { "2026-13": 3 } },
  ],
  [
    "leetcode",
    { due: 1, queue: [{ slug: "a", title: "Leak", dueDate: "2026-02-31" }] },
  ],
  [
    "health",
    {
      days: [{ day: "2026-12-26", sleepStatus: "missing", asleepMinutes: 400 }],
    },
  ],
  ["study", { completed: 51 }],
] as const)(
  "shows a malformed %s reply as a problem of that tracker alone",
  async (id, values) => {
    serve({ ...contract, [id]: reply(id, values) })
    const view = render(page("overview"))
    expect(await screen.findByText(/3 of 4 updated/)).toBeTruthy()
    view.rerender(page(id))
    expect(
      await screen.findByRole("heading", { name: "Unexpected reply" })
    ).toBeTruthy()
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/NaN|Infinity|Leak|6h 40m/)
  }
)

it("leaves an expired sign-in alone until the owner acts", async () => {
  vi.useFakeTimers()
  try {
    const fetch = serveStudy(() => Response.json({ status: "expired" }))
    render(page("study"))
    vi.advanceTimersByTime(1)
    await settle()
    expect(screen.getByRole("heading", { name: "Sign in again" })).toBeTruthy()
    vi.advanceTimersByTime(600_000)
    await settle()
    expect(reads(fetch)).toHaveLength(1)
  } finally {
    vi.useRealTimers()
  }
})

it("reads the details after LeetCode connects with a summary", async () => {
  let connected = false
  const fetch = vi.fn(async (input: string, init?: RequestInit) => {
    if (sourceOf(input) !== "leetcode") return Response.json({ links: [] })
    if (init?.method === "POST") {
      connected = true
      return Response.json(reply("leetcode", { queue: undefined }))
    }
    return Response.json(
      connected ? contract.leetcode : { status: "disconnected" }
    )
  })
  vi.stubGlobal("fetch", fetch)
  render(page("leetcode"))
  const user = userEvent.setup()
  await user.click(await screen.findByRole("button", { name: "Connect" }))
  await user.type(
    screen.getByLabelText("LeetcodeAgain API key"),
    "lcg_synthetic"
  )
  await user.click(screen.getByRole("button", { name: "Connect" }))
  expect(await screen.findByRole("list", { name: "Review next" })).toBeTruthy()
  const urls = fetch.mock.calls.map(([url]) => url).join(" ")
  expect(urls).not.toContain("lcg_synthetic")
})

it("keeps the project reference across pages but never the key", async () => {
  serve({})
  const view = render(page("study"))
  const user = userEvent.setup()
  await user.click(await screen.findByRole("button", { name: "Connect" }))
  await user.type(screen.getByLabelText("Supabase project reference"), "abc")
  await user.type(screen.getByLabelText("Publishable or anon key"), "secret")
  view.rerender(page("overview"))
  view.rerender(page("study"))
  await user.click(await screen.findByRole("button", { name: "Connect" }))
  const value = (label: string) =>
    screen.getByLabelText<HTMLInputElement>(label).value
  expect(value("Supabase project reference")).toBe("abc")
  expect(value("Publishable or anon key")).toBe("")
})

it("asks only the tracker routes and stores nothing but the masking choice", async () => {
  const fetch = serve()
  const view = render(page("overview"))
  await screen.findByRole("region", { name: "Expenses" })
  for (const next of [
    "study",
    "leetcode",
    "health",
    "gym",
    "expenses",
  ] as const)
    view.rerender(page(next))
  await pause()
  for (const [url] of fetch.mock.calls)
    expect(url).toMatch(/^(\/api)?\/trackers\//)
  expect({ ...localStorage, ...sessionStorage }).toEqual({})
  view.unmount()
  expect(document.body.textContent).toBe("")
})
