import { Skeleton } from "@/components/ui/skeleton"
import { statusLabel } from "./connection/source-status"

/** Two panels over one wide one, as every tracker page is laid out. */
export function PageSkeleton() {
  return (
    <div role="status" className="grid gap-4">
      <span className="sr-only">{statusLabel("loading")}</span>
      <div className="grid gap-4 @4xl:grid-cols-2">
        <Skeleton className="h-52 rounded-xl" />
        <Skeleton className="h-52 rounded-xl" />
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  )
}
