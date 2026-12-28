import { useId, useState } from "react"

import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { statusLabel } from "@/features/trackers/connection/source-status"
import { PanelBoundary } from "@/features/trackers/panel-boundary"
import {
  trackerLook,
  type TrackerSource,
} from "@/features/trackers/tracker-sources"
import { intl } from "@/i18n/intl"
import { cn } from "@/lib/utils"

import { setAllowed, type SourceSetting } from "./api"
import { SaveError } from "./save-error"
import { SourceFacts } from "./source-facts"
import { useSettingChange } from "./use-setting-change"

function usedCategories(id: TrackerSource["id"]): string {
  switch (id) {
    case "study":
      return intl.formatMessage({
        id: "personal_intelligence_study_uses_body",
        defaultMessage: "Progress by topic and your next question.",
      })
    case "leetcode":
      return intl.formatMessage({
        id: "personal_intelligence_reviews_uses_body",
        defaultMessage:
          "Problems due for review, their titles, and how many you have mastered.",
      })
    case "health":
      return intl.formatMessage({
        id: "personal_intelligence_health_uses_body",
        defaultMessage:
          "Health and Gym: sleep, steps and this week’s workouts.",
      })
    case "expenses":
      return intl.formatMessage({
        id: "personal_intelligence_expenses_uses_body",
        defaultMessage: "Monthly totals and categories, never who you paid.",
      })
  }
}

/** One tracker's permission, and its facts while the owner looks at them. */
export function SourcePermission({
  source,
  setting,
  enabled,
  look,
}: {
  source: TrackerSource
  setting: SourceSetting
  /** Whether the whole feature is on. */
  enabled: boolean
  /** The unbroken look at this page, or null while it is out of view. */
  look: string | null
}) {
  const { connection, revision } = setting
  const change = useSettingChange((on) => setAllowed(source.id, on, connection))
  const allowed = change.isPending ? change.variables : setting.allowed
  const usable =
    enabled && allowed && setting.allowed && setting.network && revision
  const permit = usable && look ? `${look} ${revision}` : null
  // Facts are shown for the permit they were asked under and never come back by
  // themselves, so forget the question as soon as that permit ends.
  const [askedFor, setAskedFor] = useState<string | null>(null)
  if (askedFor !== null && askedFor !== permit) setAskedFor(null)
  const showing = permit !== null && askedFor === permit

  const id = useId()
  const { icon: Icon, ink } = trackerLook[source.id]
  return (
    <li aria-labelledby={id} className="py-4">
      <div className="flex items-start gap-3">
        <Icon className={cn("mt-0.5 size-4 shrink-0", ink)} />
        <div className="min-w-0 flex-1">
          <h4 id={id} className="text-sm font-medium">
            {source.title}
          </h4>
          <p
            id={id + "uses"}
            className="text-sm text-pretty text-muted-foreground"
          >
            {usedCategories(source.id)}
          </p>
          {connection === null || !setting.network ? (
            <p className="mt-1 text-xs font-medium">
              {statusLabel(connection === null ? "disconnected" : "consent")}
            </p>
          ) : null}
        </div>
        <Switch
          className="mt-0.5"
          aria-label={intl.formatMessage(
            {
              id: "personal_intelligence_source_allow_aria",
              defaultMessage: "Use {title}",
            },
            { title: source.title }
          )}
          aria-describedby={id + "uses"}
          checked={allowed}
          disabled={connection === null}
          onCheckedChange={(on) => {
            if (!change.isPending) change.mutate(on)
          }}
        />
      </div>
      {change.isError ? <SaveError /> : null}
      {usable ? (
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          aria-label={
            showing
              ? intl.formatMessage(
                  {
                    id: "personal_intelligence_facts_clear_aria",
                    defaultMessage: "Clear facts from {title}",
                  },
                  { title: source.title }
                )
              : intl.formatMessage(
                  {
                    id: "personal_intelligence_facts_show_aria",
                    defaultMessage: "Show facts from {title}",
                  },
                  { title: source.title }
                )
          }
          onClick={() => setAskedFor(showing ? null : permit)}
        >
          {showing
            ? intl.formatMessage({
                id: "personal_intelligence_facts_clear_button",
                defaultMessage: "Clear facts",
              })
            : intl.formatMessage({
                id: "personal_intelligence_facts_show_button",
                defaultMessage: "Show facts",
              })}
        </Button>
      ) : null}
      {showing && revision ? (
        <PanelBoundary key={permit}>
          <SourceFacts source={source} revision={revision} />
        </PanelBoundary>
      ) : null}
    </li>
  )
}
