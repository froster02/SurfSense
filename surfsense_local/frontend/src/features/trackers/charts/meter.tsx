import { cn } from "@/lib/utils"

/** How much of a known total is done. Needs a total above zero. */
export function Meter({
  label,
  value,
  total,
  text,
  fill,
  className,
}: {
  label: string
  value: number
  total: number
  /** What a screen reader says for the value, such as "8 of 50". */
  text: string
  /** The bar's background class. */
  fill: string
  className?: string
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={value}
      aria-valuetext={text}
      className={cn(
        "h-2 w-full overflow-hidden rounded-full bg-muted",
        className
      )}
    >
      <div
        className={cn("h-full rounded-full", fill)}
        style={{ width: `${Math.min(100, (value / total) * 100)}%` }}
      />
    </div>
  )
}
