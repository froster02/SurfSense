import { Button } from "@/components/ui/button"
import { ExternalLinkIcon } from "@/components/ui/icons"
import { openConfirmedLink } from "@/features/external-links/open-confirmed-link"
import { intl } from "@/i18n/intl"
import type { TrackerLink } from "./use-tracker-links"

export function OpenTrackerButton({
  title,
  url,
}: {
  title: string
  url: string
}) {
  return (
    <Button variant="outline" size="sm" onClick={() => openConfirmedLink(url)}>
      {intl.formatMessage(
        { id: "trackers_links_open_button", defaultMessage: "Open {title}" },
        { title }
      )}
      <ExternalLinkIcon data-icon="inline-end" />
    </Button>
  )
}

/** Trackers that offer no data to read, opened in their own app. */
export function TrackerLinks({ links }: { links: TrackerLink[] }) {
  if (links.length === 0) return null
  const title = intl.formatMessage({
    id: "trackers_links_title",
    defaultMessage: "Opens in its own app",
  })
  return (
    <section aria-label={title} className="grid gap-2">
      <h2 className="text-xs text-muted-foreground">{title}</h2>
      <div className="flex flex-wrap gap-2">
        {links.map((link) => (
          <OpenTrackerButton key={link.url} {...link} />
        ))}
      </div>
    </section>
  )
}
