import { expect, test, vi } from "vitest"

import { newId } from "./new-id"

test("makes a new UUID each time, also without the browser's own", () => {
  vi.stubGlobal("crypto", {
    getRandomValues: crypto.getRandomValues.bind(crypto),
  })
  const ids = Array.from({ length: 200 }, newId)
  vi.unstubAllGlobals()
  for (const id of ids)
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    )
  expect(new Set(ids).size).toBe(ids.length)
})
