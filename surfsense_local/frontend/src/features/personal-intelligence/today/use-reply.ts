import { useEffect, useState } from "react"
import { readFacts, type FactsReply, type SourceSetting } from "../api"
import type { Id } from "./compose"

// Keep the result only for this component, this permission and this request.
export function useReply(
  id: Id,
  grant: SourceSetting,
  selected: boolean,
  refresh: number
) {
  const [attempt, retry] = useState(0)
  const key =
    selected &&
    grant.allowed &&
    grant.network &&
    grant.connection &&
    grant.revision
      ? JSON.stringify([id, grant.connection, grant.revision, refresh, attempt])
      : null
  const [last, setLast] = useState<{ key: string; reply: FactsReply } | null>(
    null
  )
  if (last && last.key !== key) setLast(null)
  useEffect(() => {
    if (!key) return
    const request = new AbortController()
    const settle = (reply: FactsReply) => {
      if (!request.signal.aborted) setLast({ key, reply })
    }
    readFacts(id, request.signal).then(settle, () =>
      settle({ status: "unavailable", facts: [], provenance: null })
    )
    return () => request.abort()
  }, [id, key])
  return {
    reply: last?.key === key ? last?.reply : undefined,
    retry: () => retry((n) => n + 1),
  }
}
