import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"

import {
  statusHelp,
  statusLabel,
} from "@/features/trackers/connection/source-status"
import { useAmountsHidden } from "@/features/trackers/expenses/amounts-visibility"
import {
  formatClock,
  formatDay,
  indiaDay,
} from "@/features/trackers/india-time"
import type { TrackerSource } from "@/features/trackers/tracker-sources"
import type { FeedStatus } from "@/features/trackers/use-tracker-source"
import { intl } from "@/i18n/intl"
import { ApiError } from "@/lib/api"
import { cn } from "@/lib/utils"

import { readFacts, settingsQuery, type Fact, type FactsReply } from "./api"
import { factLabel } from "./fact-label"
import { FactValue } from "./fact-value"

const RECHECK_MS = 10_000

type Read =
  | { status: Exclude<FeedStatus, "live"> }
  | { status: "live"; reply: FactsReply; from: Provenance }
type Provenance = NonNullable<FactsReply["provenance"]>

function readOf(reply: FactsReply, revision: string): Read {
  const from = reply.provenance
  if (reply.status === "live")
    return from?.policy_revision === revision
      ? { status: "live", reply, from }
      : { status: "unavailable" }
  return {
    status:
      reply.status === "expired" || reply.status === "disconnected"
        ? reply.status
        : "unavailable",
  }
}

function failureOf(error: unknown): Read {
  if (!(error instanceof ApiError)) return { status: "unreachable" }
  return {
    status: error.code === "egress_disabled" ? "consent" : "unavailable",
  }
}

/**
 * One tracker's facts, read once when this mounts. They live in this component
 * and nowhere else, so taking it away is what clears them.
 */
export function SourceFacts({
  source,
  revision,
}: {
  source: TrackerSource
  /** The permission the owner sees; facts read under any other are not shown. */
  revision: string
}) {
  const [read, setRead] = useState<Read>({ status: "loading" })
  const [hidden] = useAmountsHidden()
  // Another window may end the permission meanwhile. This asks SurfSense only.
  useQuery({ ...settingsQuery, refetchInterval: RECHECK_MS })
  useEffect(() => {
    const request = new AbortController()
    const settle = (next: Read) => {
      if (!request.signal.aborted) setRead(next)
    }
    readFacts(source.id, request.signal)
      .then((reply) => readOf(reply, revision))
      .then(settle, (error) => settle(failureOf(error)))
    return () => request.abort()
  }, [source.id, revision])

  return (
    <section
      aria-label={intl.formatMessage(
        {
          id: "personal_intelligence_facts_section_aria",
          defaultMessage: "Facts from {title}",
        },
        { title: source.title }
      )}
      className="mt-3 grid gap-3 rounded-lg bg-muted/50 p-3 text-sm select-text"
    >
      {read.status === "live" ? (
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {read.reply.facts.map((fact) => (
            <div
              key={fact.ref}
              className={cn(
                "min-w-0",
                fact.value !== null &&
                  typeof fact.value === "object" &&
                  "sm:col-span-2"
              )}
            >
              <dt className="text-xs text-muted-foreground">
                {factLabel(fact.metric)}
              </dt>
              <dd className="font-medium break-words tabular-nums">
                <FactValue fact={fact} hidden={hidden} />
              </dd>
              <Period fact={fact} today={indiaDay(read.from.fetched_at)} />
            </div>
          ))}
        </dl>
      ) : null}
      <p role="status" className="text-xs text-muted-foreground">
        {read.status === "live"
          ? `${statusLabel("live")} ${formatClock(read.from.fetched_at)}`
          : read.status === "loading"
            ? statusLabel("loading")
            : statusHelp(read.status, source.title)}
      </p>
      {read.status === "live" && read.from.imported_at ? (
        <p className="text-xs text-muted-foreground">
          {intl.formatMessage(
            {
              id: "personal_intelligence_facts_import_status",
              defaultMessage:
                "{title} last imported new data on {date} at {time}.",
            },
            {
              title: source.title,
              date: formatDay(indiaDay(read.from.imported_at)),
              time: formatClock(read.from.imported_at),
            }
          )}
        </p>
      ) : null}
    </section>
  )
}

/** The days a fact is about, unless that is simply today. */
function Period({ fact, today }: { fact: Fact; today: string }) {
  if (fact.start === today) return null
  return (
    <dd className="text-xs text-muted-foreground">
      {fact.start === fact.end
        ? formatDay(fact.start)
        : intl.formatDateTimeRange(
            Date.parse(fact.start),
            Date.parse(fact.end),
            {
              day: "numeric",
              month: "short",
              timeZone: "UTC",
            }
          )}
    </dd>
  )
}
