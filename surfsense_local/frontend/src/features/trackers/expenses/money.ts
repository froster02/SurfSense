// Indian digit grouping whatever the interface's language: the rupee amounts
// must match the ones in Expense Filer.
const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  trailingZeroDisplay: "stripIfInteger",
})

/** Formats integer paise. Amounts stay in paise until this call. */
export function formatPaise(paise: number): string {
  return rupees.format(Math.round(paise) / 100)
}
