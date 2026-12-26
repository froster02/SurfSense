import { act, cleanup, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ThemeProvider } from "@/components/theme-provider"
import { askEgress } from "@/features/egress/ask-egress"
import { openIssueReport } from "@/features/feedback/issue-report-state"
import { request } from "@/lib/api"
import { render } from "@/test-utils"

import App from "./App"

vi.mock("@/app/app-bootstrap", () => ({
  AppBootstrap: () => <p>Private page</p>,
}))
// It would meet the 401 below on its own, before the test sends one.
vi.mock("@/features/models/local/installs/install-feed", () => ({
  InstallFeed: () => null,
}))

afterEach(() => {
  cleanup()
  toast.dismiss()
  vi.unstubAllGlobals()
})

describe("the app in the Docker image", { tags: ["docker"] }, () => {
  it("locks its dialogs and toasts with its pages", async () => {
    let outage = false
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string) => {
        if (outage) return new Response(null, { status: 503 })
        return input === "/access/state"
          ? Response.json({ password: true, signedIn: true, signInOff: false })
          : new Response(null, { status: 401 })
      })
    )
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <App />
      </ThemeProvider>
    )
    await screen.findByText("Private page")
    const asked = [1, 2].map((n) =>
      askEgress({
        destination: `host:private-${n}.example`,
        host: `private-${n}.example`,
        allow: async () => {},
      })
    )
    act(() => {
      toast.error("Private toast", { duration: Infinity })
      openIssueReport({ error: "Private error" })
    })
    const shown = () => document.documentElement.outerHTML
    await waitFor(() => expect(shown()).toMatch(/Private toast/))
    await waitFor(() => expect(shown()).toMatch(/private-1\.example/))

    outage = true
    vi.mocked(fetch).mockImplementationOnce(
      async () => new Response(null, { status: 401 })
    )
    await act(() => request("/documents").catch(() => undefined))
    await screen.findByRole("heading", {
      name: "We couldn’t verify your session",
    })
    expect(shown()).not.toMatch(/Private (page|toast|error)|private-\d/)
    expect(await Promise.all(asked)).toEqual([false, false])

    // Raised by work that ended during the lock.
    act(() => void toast.error("Private late toast", { duration: Infinity }))
    expect(shown()).not.toMatch(/Private late toast/)
    outage = false
    await user.click(screen.getByRole("button", { name: "Retry" }))
    await screen.findByText("Private page")
    expect(shown()).not.toMatch(/toast<|Private error|private-\d/)
  })
})
