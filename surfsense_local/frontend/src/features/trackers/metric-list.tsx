import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export type Metric = {
  label: string
  value: ReactNode
  /** What the number is over, or which day it is for. */
  note?: ReactNode
}

/** Labelled numbers in a row; the first is the page's headline when `lead`. */
export function MetricList({
  metrics,
  lead = false,
  className,
}: {
  metrics: Metric[]
  lead?: boolean
  className?: string
}) {
  return (
    <dl
      className={cn(
        "grid grid-cols-2 gap-x-6 gap-y-4 @2xl:flex @2xl:flex-wrap @2xl:gap-x-10",
        className
      )}
    >
      {metrics.map(({ label, value, note }, index) => (
        <div
          key={label}
          className={cn(
            "flex min-w-0 flex-col gap-0.5",
            lead && index === 0 && "col-span-2"
          )}
        >
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd
            className={cn(
              "font-semibold break-words tabular-nums",
              lead && index === 0
                ? "text-3xl leading-tight tracking-tight"
                : "text-lg leading-snug"
            )}
          >
            {value}
          </dd>
          {note ? (
            <dd className="text-xs text-muted-foreground">{note}</dd>
          ) : null}
        </div>
      ))}
    </dl>
  )
}

/** A number the source did not give. Never a zero. */
export function Unknown({ label }: { label: string }) {
  return (
    <span className="text-muted-foreground">
      <span aria-hidden>—</span>
      <span className="sr-only">{label}</span>
    </span>
  )
}
