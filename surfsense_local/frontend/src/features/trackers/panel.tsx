import { useId, type ReactNode } from "react"
import { cn } from "@/lib/utils"
import { trackerLook, type TrackerView } from "./tracker-sources"

/** One titled block of a tracker page. Panels never nest. */
export function Panel({
  title,
  mark,
  actions,
  className,
  children,
}: {
  title: string
  /** Shows a tracker's icon, where panels of several trackers meet. */
  mark?: TrackerView
  actions?: ReactNode
  className?: string
  children: ReactNode
}) {
  const id = useId()
  const look = mark && trackerLook[mark]
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4 text-card-foreground @2xl:p-5",
        className
      )}
    >
      <div className="flex min-h-7 flex-wrap items-center gap-x-2 gap-y-1">
        {look ? (
          <look.icon className={cn("size-4 shrink-0", look.ink)} />
        ) : null}
        <h2 id={id} className="font-heading text-sm font-medium">
          {title}
        </h2>
        {actions ? (
          <div className="ml-auto flex flex-wrap items-center gap-1">
            {actions}
          </div>
        ) : null}
      </div>
      {children}
    </section>
  )
}
