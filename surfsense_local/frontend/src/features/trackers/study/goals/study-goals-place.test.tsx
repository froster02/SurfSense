import "fake-indexeddb/auto"
import { IDBFactory } from "fake-indexeddb"
import { act, cleanup, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { askDeviceKey } from "@/features/offline/device-key"
import { deviceStore } from "@/features/offline/device-store"
import { render } from "@/test-utils"
import { page } from "../../tracker-page-harness"

let github: boolean
let asked: string[]

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  asked = []
  vi.stubGlobal("fetch", async (path: string) => {
    asked.push(path)
    if (path === "/access/device-key")
      return Response.json({
        key: btoa("k".repeat(32)),
        owner: 1001,
        expiresInSeconds: 3600,
      })
    if (path === "/access/state")
      return Response.json({
        password: false,
        signedIn: true,
        signInOff: false,
        github,
      })
    return Response.json({ status: "disconnected", links: [] })
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const settled = () => act(() => new Promise((later) => setTimeout(later, 100)))

it(
  "shows the goals on the Study page, also while Study Sprint is not connected",
  { tags: ["docker"] },
  async () => {
    github = true
    const store = deviceStore(undefined, "study")
    await store.unlock(askDeviceKey)
    await store.save({
      "record:g1": {
        id: "g1",
        version: 1,
        deleted: false,
        fields: {
          type: "goal",
          title: "Tea sprint",
          order: 1,
          archived: false,
        },
      },
    })
    const view = render(page("study"))
    await screen.findByRole("region", { name: "Goals on this device" })
    view.rerender(page("gym"))
    await settled()
    expect(screen.queryByText("Tea sprint")).toBeNull()
    await store.close()
  }
)

it(
  "makes no copy where there is no GitHub sign-in",
  { tags: ["docker"] },
  async () => {
    github = false
    render(page("study"))
    await settled()
    expect(asked).toContain("/access/state")
    expect(await indexedDB.databases()).toEqual([])
  }
)

it("asks for nothing and makes no copy in the desktop app", async () => {
  github = true
  render(page("study"))
  await settled()
  expect(asked.filter((path) => path.startsWith("/access"))).toEqual([])
  expect(await indexedDB.databases()).toEqual([])
})
