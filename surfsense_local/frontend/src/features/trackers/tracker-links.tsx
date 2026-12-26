import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { openConfirmedLink } from "@/features/external-links/open-confirmed-link"
import { intl } from "@/i18n/intl"
import { requestJson } from "@/lib/api"

type Link = { title: string; url: string }

/** Trackers that offer no data to read, opened in their own app. */
export function TrackerLinks() {
  const [links, setLinks] = useState<Link[]>([])
  useEffect(() => {
    const controller = new AbortController()
    requestJson<{ links?: Link[] }>("/trackers/links", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((body) => setLinks(body.links ?? []))
      .catch(() => {})
    return () => controller.abort()
  }, [])
  if (links.length === 0) return null
  const title = intl.formatMessage({
    id: "trackers_links_title",
    defaultMessage: "Opens in its own app",
  })
  return (
    <section aria-label={title} className="grid gap-2">
      <h3 className="text-xs text-muted-foreground">{title}</h3>
      <div className="flex flex-wrap gap-2">
        {links.map((link) => (
          <Button
            key={link.url}
            variant="outline"
            size="sm"
            onClick={() => openConfirmedLink(link.url)}
          >
            {link.title}
          </Button>
        ))}
      </div>
    </section>
  )
}
