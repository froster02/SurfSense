import { expect, it } from "vitest"
import { matchesSearch } from "./search-match"

it.each([
  ["Two Sum", "", true],
  ["Two Sum", "   ", true],
  ["Two Sum", " SUM  two ", true],
  ["Two Sum", "two sums", false],
])("finds %j by %j: %s", (text, query, found) => {
  expect(matchesSearch(text, query)).toBe(found)
})
