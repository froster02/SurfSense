import { cn } from "@/lib/utils"
import { formatDay, formatWeekday } from "../india-time"

export type DayColumn = {
  day: string
  /** Null leaves a gap; zero draws a baseline mark. */
  value: number | null
  /** The value in words, or why there is none. */
  text: string
  /** Shown over the column in place of `text` when that is long. */
  short?: string
  /** Still growing, as today's count is. */
  partial?: boolean
}

/**
 * A few days as columns, each with its value written on it, so the chart is a
 * plain list to a screen reader and hides nothing behind a pointer.
 */
export function DayColumns({
  label,
  columns,
  fill,
  className,
}: {
  label: string
  columns: DayColumn[]
  fill: string
  className?: string
}) {
  const top = Math.max(...columns.map((column) => column.value ?? 0), 1)
  return (
    <ol
      aria-label={label}
      className={cn("grid h-44 auto-cols-fr grid-flow-col gap-1", className)}
    >
      {columns.map(({ day, value, text, short, partial }) => (
        <li key={day} className="flex min-w-0 flex-col items-center gap-1">
          <span className="sr-only">
            {formatDay(day)}: {text}
          </span>
          <div
            aria-hidden
            className="flex min-h-0 w-full flex-1 flex-col items-center justify-end gap-1 border-b"
          >
            <span className="text-center text-[11px] leading-tight text-muted-foreground tabular-nums @2xl:text-xs">
              {short ?? text}
            </span>
            {value !== null ? (
              <div
                className={cn(
                  "min-h-0.5 w-full max-w-9 rounded-t-sm",
                  fill,
                  partial && "opacity-50"
                )}
                // The labels need about 28 px above the tallest column.
                style={{ height: `${(value / top) * 78}%` }}
              />
            ) : null}
          </div>
          <span
            aria-hidden
            className="max-w-full truncate text-xs text-muted-foreground"
          >
            {formatWeekday(day)}
          </span>
        </li>
      ))}
    </ol>
  )
}
