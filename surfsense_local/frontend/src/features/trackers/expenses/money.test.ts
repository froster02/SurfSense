import { expect, it } from "vitest"
import { formatPaise } from "./money"

it.each([
  [1250000, "₹12,500"],
  [125000000, "₹12,50,000"],
  [0, "₹0"],
  [50, "₹0.50"],
  [1054450, "₹10,544.50"],
])("shows %i paise as %s", (paise, text) => {
  expect(formatPaise(paise)).toBe(text)
})
