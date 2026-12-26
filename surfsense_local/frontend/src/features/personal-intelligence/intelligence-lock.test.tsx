import { QueryClientProvider } from "@tanstack/react-query"
import { act, cleanup, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { AccessGate } from "@/features/access/access-gate"
import { request } from "@/lib/api"
import { queryClient } from "@/lib/query-client"
import { render } from "@/test-utils"

import { IntelligenceSettings } from "./intelligence-settings"
import { serve } from "./stand-in"

const html = () => document.documentElement.outerHTML

afterEach(() => {
  cleanup()
  queryClient.clear()
  vi.unstubAllGlobals()
})

describe("facts behind the sign-in", { tags: ["docker"] }, () => {
  it.each([
    ["the session has ended", { signedIn: false }],
    ["nobody can tell whether it has", null],
  ])("are gone when %s", async (_, then) => {
    const { now, fetch, calls } = serve({ study: { allowed: true } })
    now.enabled = true
    let refused = false
    const state = {
      password: true,
      host: false,
      source: "app",
      signInOff: false,
    }
    vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
      if (String(input) === "/access/state") {
        if (!refused) return Response.json({ ...state, signedIn: true })
        if (!then) throw new TypeError("offline")
        return Response.json({ ...state, ...then })
      }
      return refused ? new Response(null, { status: 401 }) : fetch(input, init)
    })
    const user = userEvent.setup()
    render(
      <QueryClientProvider client={queryClient}>
        <AccessGate>
          <IntelligenceSettings />
        </AccessGate>
      </QueryClientProvider>
    )
    await user.click(
      await screen.findByRole("button", {
        name: "Show facts from Study Sprint",
      })
    )
    await screen.findByText(/^Number of Islands/)

    refused = true
    await act(async () => {
      await request("/documents").catch(() => undefined)
    })
    expect(html()).not.toContain("Number of Islands")
    expect(screen.queryByRole("switch")).toBeNull()
    expect(queryClient.getQueryCache().getAll()).toEqual([])
    expect(calls("facts")).toHaveLength(1)
  })
})
