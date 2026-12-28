// Puts the sources side by side. It proposes and never decides: a page's time
// covers the whole page, so it cannot say which edit of a question came last.

const done = (kind, value) => (kind === "done" ? "done" : JSON.stringify(value))

/**
 * `sources`: [{ label, kind: "browser" | "cloud", synced, records: Map(id → { kind, value }) }]
 * for one page, only those that hold the page. Returns one row per record.
 *
 * same      every source agrees
 * add       missing only where the source never had the chance to hear of it
 * confirm   missing from a source that had synced, so it may have been cleared
 * conflict  two sources hold different values
 */
export function compare(sources) {
  const ids = new Set(sources.flatMap(({ records }) => [...records.keys()]))
  return [...ids].map((id) => {
    const holders = sources.filter(({ records }) => records.has(id))
    const missing = sources.filter(({ records }) => !records.has(id))
    const { kind } = holders[0].records.get(id)
    const values = holders.map(({ label, records }) => ({
      source: label,
      value: records.get(id).value,
    }))
    const distinct = new Set(values.map(({ value }) => done(kind, value)))
    let outcome = "same"
    if (distinct.size > 1) outcome = "conflict"
    else if (missing.length) {
      // Two browsers only hear of each other through the cloud.
      const heard = (source) =>
        source.kind === "browser" ? source.synced : holders.some(({ synced }) => synced)
      outcome = missing.some(heard) ? "confirm" : "add"
    }
    return { id, kind, outcome, values, missing: missing.map(({ label }) => label) }
  })
}
