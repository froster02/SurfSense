import { cleanup, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { page, serve } from "@/features/trackers/tracker-page-harness"
import { render } from "@/test-utils"
import type { Recommended } from "./api"
import { ExercisePanel } from "./exercise-panel"

const player = vi.hoisted(() => ({
  load: vi.fn(async () => true),
  play: vi.fn(),
  pause: vi.fn(),
  compare: vi.fn(),
  dispose: vi.fn(),
}))
vi.mock("./player", () => ({
  ExercisePlayer: vi.fn(function () {
    return player
  }),
}))

const row = (id: string, name: string) => ({
  id,
  name,
  muscles: [
    { name: "Chest", share: 1 },
    { name: "Triceps", share: 0.4 },
  ],
  mistakes: [{ id: "flare", label: "Elbows flare out", region: "elbows" }],
  equipment: ["bench", "dumbbell"],
})
const found: Recommended = {
  exercises: [row("one", "Bench Press"), row("two", "Chest Fly")],
  injury: false,
  unused: [],
}

let answer: () => Response | Promise<Response>
let clip: () => Response
const sent: { path: string; body: unknown }[] = []

beforeEach(() => {
  answer = () => Response.json(found)
  clip = () => new Response(null, { status: 204 })
  sent.length = 0
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init: RequestInit) => {
      const path = input.replace(/^\/api/, "")
      sent.push({ path, body: JSON.parse(String(init.body)) })
      return path.endsWith("/recommendations") ? answer() : clip()
    })
  )
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

async function suggest(ask: string) {
  render(<ExercisePanel active />)
  const user = userEvent.setup()
  await user.type(
    screen.getByLabelText("What do you want to train?"),
    `${ask}{Enter}`
  )
  return user
}

it("lists what fits the person's words", async () => {
  await suggest("chest with dumbbells")
  const list = await screen.findByRole("list", { name: "Suggested exercises" })
  const [first] = within(list).getAllByRole("listitem")
  expect(first.textContent).toContain("Bench PressChest, Triceps")
  expect(first.textContent).toContain("bench, dumbbell")
  expect(screen.getByText("2 exercises")).toBeTruthy()
  expect(sent).toEqual([
    {
      path: "/exercises/recommendations",
      body: { ask: "chest with dumbbells" },
    },
  ])
})

it("shows one exercise at a time in 3D, with its mistakes", async () => {
  const user = await suggest("chest")
  const show = await screen.findAllByRole("button", { name: "Show in 3D" })
  expect(sent).toHaveLength(1)
  await user.click(show[0])
  await waitFor(() =>
    expect(player.load).toHaveBeenCalledWith("one", "male", [1, 0.4])
  )
  expect(sent[1]).toEqual({
    path: "/exercises/one/clip",
    body: { sex: "male" },
  })

  const wrong = await screen.findByRole("button", { name: "Elbows flare out" })
  await waitFor(() => expect(wrong).toHaveProperty("disabled", false))
  await user.click(wrong)
  expect(player.compare).toHaveBeenLastCalledWith(
    expect.objectContaining({ id: "flare", region: "elbows" })
  )
  await user.click(wrong)
  expect(player.compare).toHaveBeenLastCalledWith(null)

  await user.click(screen.getByRole("button", { name: "Female figure" }))
  await waitFor(() =>
    expect(player.load).toHaveBeenLastCalledWith("one", "female", [1, 0.4])
  )
  await user.click(screen.getByRole("button", { name: "Show in 3D" }))
  await waitFor(() =>
    expect(player.load).toHaveBeenLastCalledWith("two", "male", [1, 0.4])
  )
  expect(player.dispose).toHaveBeenCalledTimes(2)
  expect(screen.getAllByRole("img")).toHaveLength(1)
})

it("says what a failed 3D view needs, and tries again", async () => {
  clip = () => new Response(null, { status: 502 })
  const user = await suggest("chest")
  const [first] = await screen.findAllByRole("button", { name: "Show in 3D" })
  await user.click(first)
  expect(await screen.findByText(/raw\.githubusercontent\.com/)).toBeTruthy()
  expect(player.load).not.toHaveBeenCalled()
  clip = () => new Response(null, { status: 204 })
  await user.click(screen.getByRole("button", { name: "Try again" }))
  await waitFor(() => expect(player.load).toHaveBeenCalledOnce())
})

it("suggests nothing when pain or an injury is mentioned", async () => {
  answer = () => Response.json({ exercises: [], injury: true, unused: [] })
  await suggest("legs, my knee hurts")
  expect(await screen.findByText(/cannot judge pain or an injury/)).toBeTruthy()
  expect(screen.queryByRole("list")).toBeNull()
})

it("names the words that played no part", async () => {
  answer = () =>
    Response.json({ exercises: [], injury: false, unused: ["fun", "stuff"] })
  await suggest("fun stuff")
  expect(await screen.findByText(/No exercise fits/)).toBeTruthy()
  expect(screen.getByText("Not understood: fun, stuff")).toBeTruthy()
})

it("keeps the question when the answer fails", async () => {
  answer = () => new Response(null, { status: 500 })
  await suggest("chest")
  expect(await screen.findByText(/could not be loaded. Try again/)).toBeTruthy()
  expect(screen.getByLabelText<HTMLInputElement>(/train/).value).toBe("chest")
})

it("is on the Gym page even while Health is not connected", async () => {
  serve({})
  render(page("gym"))
  expect(await screen.findByRole("region", { name: "Exercises" })).toBeTruthy()
  cleanup()
  render(page("health"))
  expect(screen.queryByRole("region", { name: "Exercises" })).toBeNull()
})
