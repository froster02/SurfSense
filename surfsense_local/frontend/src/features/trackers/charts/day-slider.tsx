import { useState, type KeyboardEvent, type PointerEvent } from "react"
import { cn } from "@/lib/utils"
import { formatDate } from "../india-time"

export type SliderDay = {
  /** The ISO day. */ key: string
  value: number | null
  text: string
}

/**
 * A month of days as thin columns. One day is picked at a time, by pointer or
 * arrow keys, and named in the line above, so nothing depends on hovering.
 */
export function DaySlider({
  label,
  days,
  start,
  fill,
}: {
  label: string
  days: SliderDay[]
  /** The day picked at first. */
  start: number
  fill: string
}) {
  const [picked, setPicked] = useState<number | null>(null)
  const last = days.length - 1
  const at = Math.min(picked ?? start, last)
  const top = Math.max(...days.map((day) => day.value ?? 0), 1)
  const point = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (box.width === 0) return
    const index = Math.floor(
      ((event.clientX - box.left) / box.width) * days.length
    )
    setPicked(Math.max(0, Math.min(last, index)))
  }
  const press = (event: KeyboardEvent) => {
    const to = {
      ArrowLeft: at - 1,
      ArrowDown: at - 1,
      ArrowRight: at + 1,
      ArrowUp: at + 1,
      Home: 0,
      End: last,
    }[event.key]
    if (to === undefined) return
    event.preventDefault()
    setPicked(Math.max(0, Math.min(last, to)))
  }
  return (
    <div className="grid gap-2">
      <p aria-hidden className="text-sm font-medium tabular-nums">
        {days[at].text}
      </p>
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={1}
        aria-valuemax={days.length}
        aria-valuenow={at + 1}
        aria-valuetext={days[at].text}
        onKeyDown={press}
        onPointerDown={point}
        onPointerMove={point}
        className="flex h-36 cursor-crosshair touch-pan-y items-end rounded-sm border-b outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {days.map(({ key, value }, index) => (
          <div
            key={key}
            className={cn(
              "flex h-full min-w-0 flex-1 items-end justify-center rounded-t-sm px-px",
              index === at && "bg-muted"
            )}
          >
            {value !== null ? (
              <div
                className={cn(
                  "min-h-0.5 w-full max-w-5 rounded-t-sm",
                  fill,
                  index !== at && "opacity-60"
                )}
                style={{ height: `${(value / top) * 100}%` }}
              />
            ) : null}
          </div>
        ))}
      </div>
      <p
        aria-hidden
        className="flex justify-between text-xs text-muted-foreground"
      >
        <span>{formatDate(days[0].key)}</span>
        {last > 0 ? <span>{formatDate(days[last].key)}</span> : null}
      </p>
    </div>
  )
}
