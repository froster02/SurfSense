import { cleanup, fireEvent, screen } from "@testing-library/react"
import { afterEach, it, vi, expect } from "vitest"
import { render } from "@/test-utils"
import { RoutineEditor } from "./routine-editor"
import { useRoutine } from "./routine"
function Preview() {
  const state = useRoutine()
  return <RoutineEditor state={state} />
}
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
it("saves explicit hours and reports a stale revision without overwriting it", async () => {
  const fetch = vi.fn(async (_path: string, init?: RequestInit) => {
    if (init?.method !== "PUT") return Response.json(null)
    const body = JSON.parse(String(init.body))
    return body.revision
      ? Response.json({}, { status: 409 })
      : Response.json({ ...body, revision: "saved" })
  })
  vi.stubGlobal("fetch", fetch)
  render(<Preview />)
  fireEvent.click(screen.getByText(/Weekly routine/))
  const start = await screen.findByLabelText("Start")
  fireEvent.change(start, { target: { value: "19:00" } })
  const save = screen.getByRole("button", { name: "Save" })
  expect(save.hasAttribute("disabled")).toBe(true)
  fireEvent.change(start, { target: { value: "08:30" } })
  fireEvent.click(save)
  await screen.findByText("Saved")
  expect(
    JSON.parse(String(fetch.mock.calls[1][1]?.body)).windows[0].start
  ).toBe(510)
  fireEvent.click(save)
  await screen.findByText(/Changed elsewhere/)
  expect(fetch).toHaveBeenCalledTimes(3)
})
