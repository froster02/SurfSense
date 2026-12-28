import "fake-indexeddb/auto"
import { cleanup, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { deviceStore } from "@/features/offline/device-store"
import { signOutOwed } from "@/features/offline/sign-out-owed"
import { render } from "@/test-utils"

import { AccessGate } from "./access-gate"
import { AccessSettings } from "./access-settings"

const server = { online: true, signedIn: true, paths: [] as string[] }

function serve() {
  Object.assign(server, { online: true, signedIn: true, paths: [] })
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    if (!server.online) throw new TypeError("offline")
    const path = String(input)
    server.paths.push(path)
    if (path === "/access/state")
      return Response.json({
        password: false,
        signedIn: server.signedIn,
        host: false,
        source: null,
        signInOff: false,
        github: true,
      })
    server.signedIn = false
    return new Response(null, { status: 204 })
  })
  vi.stubGlobal("location", { ...window.location, reload: vi.fn() })
}

/** A device the owner has opened its offline copy on. */
async function trusted() {
  const store = deviceStore()
  await store.unlock(async () => ({
    key: btoa("k".repeat(32)),
    owner: 1001,
    expiresInSeconds: 3600,
  }))
  await store.save({}, "invented edit")
  return store
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe("sign-in and the offline copy", { tags: ["docker"] }, () => {
  it("signs out without a connection, and opens nothing until the server knows", async () => {
    serve()
    const store = await trusted()
    const view = render(<AccessSettings />)
    const button = await screen.findByRole("button", { name: "Sign out" })
    server.online = false
    await userEvent.setup().click(button)
    await waitFor(() => expect(window.location.reload).toHaveBeenCalled())
    expect(await store.status()).toEqual({ state: "locked", waiting: 1 })
    expect(await signOutOwed()).toBe(true)
    view.unmount()

    // The page again, its cookie still good.
    render(<AccessGate>the app</AccessGate>)
    const retry = await screen.findByRole("button", { name: "Retry" })
    expect(screen.queryByText("the app")).toBeNull()

    server.online = true
    server.paths = []
    await userEvent.setup().click(retry)
    await screen.findByRole("button", { name: "Continue with GitHub" })
    expect(server.paths.slice(0, 2)).toEqual([
      "/access/sign-out",
      "/access/state",
    ])
    await store.close()
  })

  it("locks the copy when the server says the session is over", async () => {
    serve()
    const store = await trusted()
    server.signedIn = false
    render(<AccessGate>the app</AccessGate>)
    await screen.findByRole("button", { name: "Continue with GitHub" })
    await waitFor(async () =>
      expect(await store.status()).toEqual({
        state: "locked",
        waiting: expect.any(Number),
      })
    )
    await store.close()
  })

  it("leaves the copy alone when the server only cannot be reached", async () => {
    serve()
    const store = await trusted()
    server.online = false
    render(<AccessGate>the app</AccessGate>)
    await screen.findByText("the app")
    expect((await store.status()).state).toBe("open")
    await store.close()
  })
})
