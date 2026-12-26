import { expect, it } from "vitest"
import { formatDuration } from "./duration"

it.each([
  [0, "0m"],
  [59.4, "59m"],
  [60, "1h"],
  [119.6, "2h"],
  [431.5, "7h 12m"],
])("shows %d minutes as %s", (minutes, text) => {
  expect(formatDuration(minutes)).toBe(text)
})
