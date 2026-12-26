import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export type BarRow = {
  key: string
  label: ReactNode
  /** Under the label: a range, or why the row is not like the others. */
  note?: ReactNode
  value: ReactNode
  /** Null draws no bar at all, since there is nothing to measure. */
  size: number | null
  partial?: boolean
}

/** Labelled horizontal bars from a shared zero, longest first or in time order. */
export function BarRows({
  label,
  rows,
  fill,
}: {
  label: string
  rows: BarRow[]
  fill: string
}) {
  const top = Math.max(...rows.map((row) => row.size ?? 0), 1)
  return (
    <ol aria-label={label} className="grid gap-3">
      {rows.map(({ key, label: name, note, value, size, partial }) => (
        <li key={key} className="grid gap-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 break-words">
              {name}
              {note ? (
                <span className="text-xs text-muted-foreground"> · {note}</span>
              ) : null}
            </span>
            <span className="shrink-0 text-right tabular-nums">{value}</span>
          </div>
          <div aria-hidden className="h-2 rounded-r-sm bg-muted">
            {size !== null ? (
              <div
                className={cn(
                  "h-full min-w-0.5 rounded-r-sm",
                  fill,
                  partial && "opacity-50"
                )}
                style={{ width: `${(size / top) * 100}%` }}
              />
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  )
}
