import { useRef, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { intl } from "@/i18n/intl"
import { cn } from "@/lib/utils"

/** Search, filters and their result count, the same on every tracker list. */
export function FilterBar({
  label,
  query,
  onQuery,
  filtering,
  onClear,
  status,
  className,
  children,
}: {
  /** What the search looks through. */
  label: string
  query: string
  onQuery: (query: string) => void
  /** Whether anything differs from how the list starts. */
  filtering: boolean
  onClear: () => void
  /** How many rows are left, which a screen reader hears after each change. */
  status: string
  /** The columns, by how many filters there are. */
  className?: string
  children: ReactNode
}) {
  const search = useRef<HTMLInputElement>(null)
  return (
    <div className="grid gap-2">
      <div role="search" className={cn("grid gap-2", className)}>
        <Input
          ref={search}
          type="search"
          autoComplete="off"
          aria-label={label}
          placeholder={label}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
        />
        {children}
      </div>
      <div className="flex min-h-8 flex-wrap items-center gap-2 pointer-coarse:min-h-10">
        <p role="status" className="text-xs text-muted-foreground">
          {status}
        </p>
        {filtering ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onClear()
              // The button goes away with the filters and would take the focus.
              search.current?.focus()
            }}
          >
            {intl.formatMessage({
              id: "trackers_filter_clear_button",
              defaultMessage: "Clear filters",
            })}
          </Button>
        ) : null}
      </div>
    </div>
  )
}
