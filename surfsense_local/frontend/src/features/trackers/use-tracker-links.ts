import { useEffect, useState } from "react"
import { requestJson } from "@/lib/api"

/** `source` names the live card whose app this is. */
export type TrackerLink = { title: string; url: string; source?: string }

export function useTrackerLinks(open: boolean) {
  const [links, setLinks] = useState<TrackerLink[]>([])
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    requestJson<{ links?: TrackerLink[] }>("/trackers/links", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((body) => setLinks(body.links ?? []))
      .catch(() => {})
    return () => controller.abort()
  }, [open])
  return links
}
