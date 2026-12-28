// The preview in words: counts that are safe to show, details that are not.

const cell = (value) =>
  (typeof value === "string" ? value : JSON.stringify(value))
    .replace(/\|/g, "\\|")
    .replace(/\s*\n\s*/g, " ⏎ ")

const table = (heads, rows) =>
  [heads, heads.map(() => "---"), ...rows].map((row) => `| ${row.join(" | ")} |`).join("\n")

const outcome = (rows, name) => rows.filter((row) => row.outcome === name)

const perHolder = (holders, name) =>
  holders.flatMap((holder) => holder[name].map((entry) => ({ source: holder.label, ...entry })))

function differences(title, rows, note) {
  if (!rows.length) return []
  return [
    `### ${title}`,
    note,
    table(
      ["Item", "Kind", "Saved as", "Missing in"],
      rows.map(({ title: item, kind, values, missing }) => [
        cell(item),
        kind,
        values.map(({ source, value }) => `${source}: ${cell(value)}`).join("; "),
        missing.join(", ") || "none",
      ])
    ),
  ]
}

function section({ page, file, rows, holders, notCaptured, broken }) {
  const ambiguous = perHolder(holders, "ambiguous")
  const unmatched = perHolder(holders, "unmatched")
  const unreadable = perHolder(holders, "unreadable")
  const parts = [`## ${page} (${file})`]
  if (broken.length) parts.push(`**Not readable in:** ${broken.join(", ")}. Its text is still in the capture.`)
  if (notCaptured.length) parts.push(`Nothing saved in: ${notCaptured.join(", ")}.`)
  if (holders.length) {
    parts.push(
      table(
        ["Source", "Saved values", "Records", "Page last saved"],
        holders.map(({ label, saved, counts, updatedAt }) => [
          label,
          saved,
          Object.entries(counts).map(([kind, count]) => `${count} ${kind}`).join(", ") || "none",
          updatedAt ?? "not recorded",
        ])
      )
    )
  }
  parts.push(
    ...differences("Conflicts", outcome(rows, "conflict"), "Choose one value for each."),
    ...differences(
      "To confirm",
      outcome(rows, "confirm"),
      "Missing from a source that had synced this page. It was either cleared there or never arrived."
    ),
    ...differences("To add", outcome(rows, "add"), "Missing only where the page had never synced.")
  )
  if (ambiguous.length) {
    parts.push(
      "### More than one meaning",
      "The question saved under this key changed, or the key was saved twice. Choose which one was answered.",
      table(
        ["Source", "Key", "Saved as", "Could be"],
        ambiguous.map(({ source, key, value, alsoSaved, meanings }) => [
          source,
          cell(key),
          cell(value) + (alsoSaved === undefined ? "" : ` and ${cell(alsoSaved)}`),
          meanings.map(({ title, lastSeen }) => `${cell(title)} (${lastSeen.slice(0, 8)})`).join("; "),
        ])
      )
    )
  }
  const lost = [...unmatched, ...unreadable]
  if (lost.length) {
    parts.push(
      "### Not understood",
      "No revision of the page has this key, or the value has another form. Kept as saved.",
      table(
        ["Source", "Key", "Saved as"],
        lost.map(({ source, key, value }) => [source, cell(key), cell(value)])
      )
    )
  }
  return parts.join("\n\n")
}

export function report({ revision, sources, pages }) {
  const counts = Object.fromEntries(
    pages.map(({ page, rows, holders, broken }) => [
      page,
      {
        same: outcome(rows, "same").length,
        add: outcome(rows, "add").length,
        confirm: outcome(rows, "confirm").length,
        conflict: outcome(rows, "conflict").length,
        ambiguous: perHolder(holders, "ambiguous").length,
        "not understood":
          perHolder(holders, "unmatched").length +
          perHolder(holders, "unreadable").length +
          broken.length,
      },
    ])
  )
  const markdown = [
    "# Study migration preview",
    "**Private.** It holds your notes and answers. Nothing was changed anywhere.",
    `Source revision ${revision}. Compared: ${sources.map(({ label, kind }) => `${label} (${kind})`).join(", ")}. The separate store of the Mac app is not included.`,
    "The pages record no time for a single answer, except when a task of the interview sprint (vd) was ticked. The time of a page covers the whole page and does not show which answer came last.",
    ...pages.map(section),
    "",
  ].join("\n\n")
  return { counts, markdown }
}
