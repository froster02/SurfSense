import { useQuery } from "@tanstack/react-query"
import { useId } from "react"

import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { SettingsSection } from "@/features/settings/settings-section"
import { trackerSources } from "@/features/trackers/tracker-sources"
import { useViewing } from "@/features/trackers/use-viewing"
import { intl } from "@/i18n/intl"

import { setEnabled, settingsQuery, type Settings } from "./api"
import { SaveError } from "./save-error"
import { SourcePermission } from "./source-permission"
import { useSettingChange } from "./use-setting-change"

/** What SurfSense may work out from the trackers. The backend enforces it. */
export function IntelligenceSettings() {
  const settings = useQuery(settingsQuery)
  return (
    <SettingsSection
      title={intl.formatMessage({
        id: "personal_intelligence_settings_title",
        defaultMessage: "Personal intelligence",
      })}
      description={intl.formatMessage({
        id: "personal_intelligence_settings_body",
        defaultMessage:
          "Let SurfSense work out facts from your trackers, such as what is due or how long you slept.",
      })}
    >
      {settings.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : settings.isError ? (
        // Also when a later check fails: unknown permissions count as none.
        <div className="grid justify-items-start gap-3">
          <p role="alert" className="text-sm text-destructive">
            {intl.formatMessage({
              id: "personal_intelligence_settings_load_error",
              defaultMessage:
                "Could not load these settings, so no facts are shown.",
            })}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void settings.refetch()}
          >
            {intl.formatMessage({
              id: "personal_intelligence_settings_retry_button",
              defaultMessage: "Try again",
            })}
          </Button>
        </div>
      ) : (
        <Choices settings={settings.data} />
      )}
    </SettingsSection>
  )
}

function Choices({ settings }: { settings: Settings }) {
  const id = useId()
  const look = useViewing(true)
  const change = useSettingChange(setEnabled)
  const enabled = change.isPending ? change.variables : settings.enabled
  return (
    <div className="grid gap-8">
      <section>
        <div className="flex items-start justify-between gap-6">
          <div className="grid min-w-0 gap-1">
            <h3 id={id} className="text-sm font-medium">
              {intl.formatMessage({
                id: "personal_intelligence_enable_title",
                defaultMessage: "Use personal intelligence",
              })}
            </h3>
            <p
              id={id + "body"}
              className="text-sm text-pretty text-muted-foreground"
            >
              {intl.formatMessage({
                id: "personal_intelligence_enable_body",
                defaultMessage:
                  "While this is off, no facts are worked out. Your tracker pages work either way.",
              })}
            </p>
          </div>
          <Switch
            className="mt-0.5"
            aria-labelledby={id}
            aria-describedby={id + "body"}
            checked={enabled}
            onCheckedChange={(on) => {
              if (!change.isPending) change.mutate(on)
            }}
          />
        </div>
        {change.isError ? <SaveError /> : null}
      </section>
      <section aria-labelledby={id + "sources"}>
        <h3 id={id + "sources"} className="text-sm font-medium">
          {intl.formatMessage({
            id: "personal_intelligence_sources_title",
            defaultMessage: "Trackers it may use",
          })}
        </h3>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">
          {intl.formatMessage({
            id: "personal_intelligence_sources_body",
            defaultMessage:
              "Each permission is for the account connected now. If you connect another one, you decide again.",
          })}
        </p>
        <ul className="mt-2 divide-y">
          {trackerSources.map((source) => (
            <SourcePermission
              key={source.id}
              source={source}
              setting={settings.sources[source.id]}
              enabled={enabled && settings.enabled}
              look={look}
            />
          ))}
        </ul>
      </section>
      <section aria-labelledby={id + "local"} className="grid gap-1">
        <h3 id={id + "local"} className="text-sm font-medium">
          {intl.formatMessage({
            id: "personal_intelligence_local_title",
            defaultMessage: "What happens to the facts",
          })}
        </h3>
        <p className="text-sm text-pretty text-muted-foreground">
          {intl.formatMessage({
            id: "personal_intelligence_local_body",
            defaultMessage:
              "SurfSense works them out itself when you ask to see them, and keeps no copy. They are not sent to chat, to an AI model or to any other service.",
          })}
        </p>
        <p className="text-sm text-pretty text-muted-foreground">
          {intl.formatMessage({
            id: "personal_intelligence_stop_body",
            defaultMessage:
              "To stop, turn off one tracker or the whole feature. Its facts leave the screen at once, and nothing changes in the tracker itself.",
          })}
        </p>
      </section>
    </div>
  )
}
