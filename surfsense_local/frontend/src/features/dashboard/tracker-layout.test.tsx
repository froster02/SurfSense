import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { ThemeProvider } from "@/components/theme-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import { render } from "@/test-utils"
import contract from "../../../../backend/tests/unit/trackers/detail_contract.json"

import { DashboardPage } from "./dashboard-page"

const workspace = {
  id: 1,
  name: "My Workspace",
  created_at: "2026-09-05T00:00:00Z",
  updated_at: "2026-09-05T00:00:00Z",
}

function renderDashboard() {
  return render(
    <ThemeProvider>
      <TooltipProvider>
        <DashboardPage
          initialProviderAvailable={true}
          selection={{
            model_type: "text_gen",
            provider: "llamacpp",
            connection_id: null,
            name: "llama3.2:1b",
            updated_at: "2026-09-05T00:00:00Z",
          }}
          initialWorkspaces={[workspace]}
          onModelSelected={vi.fn()}
        />
      </TooltipProvider>
    </ThemeProvider>
  )
}

let narrow = false
let resized: (() => void)[] = []
/** Makes the window narrow or wide, as dragging its edge does. */
function resize(to: boolean) {
  narrow = to
  act(() => resized.forEach((listener) => listener()))
}
const column = () => document.getElementById("workspace-left-column")!
const rightToggle = () =>
  screen.queryByRole("button", { name: /(Hide|Show) right panel/ })
const openTrackers = async () => {
  const user = userEvent.setup()
  await user.click(await screen.findByRole("button", { name: "Trackers" }))
  await user.click(screen.getByRole("button", { name: "LeetCode" }))
  await screen.findByRole("heading", { level: 1, name: "LeetCode" })
  return user
}

beforeEach(() => {
  localStorage.clear()
  narrow = false
  resized = []
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      get matches() {
        return query.includes("max-width") && narrow
      },
      addEventListener: (_: string, listener: () => void) =>
        resized.push(listener),
      removeEventListener: (_: string, listener: () => void) => {
        resized = resized.filter((one) => one !== listener)
      },
    }),
  })
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.includes("/trackers/leetcode"))
        return Response.json(contract.leetcode)
      if (path.endsWith("/trackers/links")) return Response.json({ links: [] })
      if (path.endsWith("/llm/providers"))
        return Response.json([
          { name: "llamacpp", healthy: true, can_download: true },
        ])
      if (path.includes("/workspaces/1/")) return Response.json([])
      return Response.json({ detail: "not found" }, { status: 404 })
    })
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

function layoutTests() {
  it("gives a tracker page the right panel's room and gives it back", async () => {
    renderDashboard()
    await screen.findByRole("button", { name: "Hide right panel" })
    const before = { ...localStorage }
    const user = await openTrackers()
    expect(rightToggle()).toBeNull()
    expect(column().style.width).toBe("272px")
    await user.click(screen.getByRole("button", { name: "Back to chat" }))
    expect(
      await screen.findByRole("button", { name: "Hide right panel" })
    ).toBeTruthy()
    expect({ ...localStorage }).toEqual(before)
  })

  it("steps the sidebar aside in a narrow window, only while a tracker shows", async () => {
    renderDashboard()
    const user = await openTrackers()
    resize(true)
    expect(column().style.width).toBe("0px")
    expect(screen.queryByRole("button", { name: /sidebar/ })).toBeNull()
    // The shortcut must not flip a preference nobody can see change.
    await user.keyboard("{Meta>}b{/Meta}")
    // The page's own list takes over from the sidebar's.
    await user.selectOptions(screen.getByLabelText("Tracker page"), "Gym")
    expect(screen.getByRole("heading", { level: 1, name: "Gym" })).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Back to chat" }))
    expect(column().style.width).toBe("272px")
    resize(false)
    expect(column().style.width).toBe("272px")
  })

  it("shows the due count in the sidebar once a page has read it", async () => {
    renderDashboard()
    await openTrackers()
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "LeetCode 5 due at last sync" })
      ).toBeTruthy()
    )
  })
}

describe("the columns around a tracker page", () => {
  beforeEach(() => {
    vi.stubGlobal("surfsense", { apiUrl: "", platform: "darwin" })
  })
  layoutTests()
})

describe(
  "the columns around a tracker page in the Docker image",
  { tags: ["docker"] },
  layoutTests
)
