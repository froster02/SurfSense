import { useEffect, useState, useRef, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import {
  Cards01Icon,
  ChartHistogramIcon,
  NotebookTextIcon,
  ClockIcon,
  RefreshCwIcon,
} from "@/components/ui/icons"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { intl } from "@/i18n/intl"
import { requestJson } from "@/lib/api"
import { openConfirmedLink } from "@/features/external-links/open-confirmed-link"
import { GymForm } from "./gym-form"
import { OpenTrackerButton, TrackerLinks } from "./tracker-links"
import { useTrackerLinks } from "./use-tracker-links"

const sources = [
  { id: "study", title: "Study Sprint", icon: NotebookTextIcon },
  { id: "leetcode", title: "LeetcodeAgain", icon: ChartHistogramIcon },
  { id: "health", title: "Sentry Health", icon: ClockIcon },
  { id: "expenses", title: "Expense Filer", icon: Cards01Icon },
] as const
type Source = (typeof sources)[number]
type Result =
  | { status: "live"; updated: string; values: Record<string, number | null> }
  | { status: "pending"; url: string; callback: string }
  | {
      status: "disconnected" | "expired" | "unavailable" | "invalid" | "loading"
    }
type Method = "GET" | "POST" | "DELETE"
const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
})

function measures(id: Source["id"]) {
  switch (id) {
    case "study":
      return [
        [
          "completed",
          intl.formatMessage({
            id: "trackers_study_completed_label",
            defaultMessage: "Dossier items completed",
          }),
        ],
      ]
    case "leetcode":
      return [
        [
          "due",
          intl.formatMessage({
            id: "trackers_reviews_due_label",
            defaultMessage: "Due today or overdue",
          }),
        ],
        [
          "mastered",
          intl.formatMessage({
            id: "trackers_reviews_mastered_label",
            defaultMessage: "Mastered",
          }),
        ],
        [
          "reviews",
          intl.formatMessage({
            id: "trackers_reviews_total_label",
            defaultMessage: "Tracked",
          }),
        ],
      ]
    case "health":
      return [
        [
          "steps",
          intl.formatMessage({
            id: "trackers_health_steps_label",
            defaultMessage: "Steps today",
          }),
        ],
        [
          "minutes",
          intl.formatMessage({
            id: "trackers_health_duration_label",
            defaultMessage: "Gym minutes this week",
          }),
        ],
        [
          "sessions",
          intl.formatMessage({
            id: "trackers_health_sessions_label",
            defaultMessage: "Sessions",
          }),
        ],
      ]
    case "expenses":
      return [
        [
          "spent",
          intl.formatMessage({
            id: "trackers_expenses_month_label",
            defaultMessage: "Spent this month",
          }),
        ],
        [
          "purchases",
          intl.formatMessage({
            id: "trackers_expenses_count_label",
            defaultMessage: "Counted debits",
          }),
        ],
      ]
  }
}

function TrackerCard({
  source,
  revision,
  hidden,
  appUrl,
}: {
  source: Source
  revision: number
  hidden: boolean
  appUrl?: string
}) {
  const { id, title, icon: Icon } = source
  const [result, set] = useState<Result>({ status: "loading" })
  const [editing, edit] = useState(false)
  const [busy, loading] = useState(false)
  const request = useRef<AbortController | null>(null)
  const run = useCallback(
    async (method: Method = "GET", body?: FormData) => {
      if (request.current) return
      const controller = new AbortController()
      request.current = controller
      loading(true)
      try {
        const response = await requestJson<Result>("/trackers/" + id, {
          method,
          cache: "no-store",
          signal: controller.signal,
          ...(body
            ? {
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(Object.fromEntries(body)),
              }
            : {}),
        })
        if (controller.signal.aborted) return
        set(response)
        if (method !== "GET" && response.status !== "invalid") edit(false)
      } catch {
        if (!controller.signal.aborted) set({ status: "unavailable" })
      } finally {
        if (request.current === controller) {
          request.current = null
          loading(false)
        }
      }
    },
    [id]
  )
  useEffect(() => {
    const first = window.setTimeout(() => void run(), 0)
    return () => {
      clearTimeout(first)
      request.current?.abort()
      request.current = null
    }
  }, [run, revision])
  useEffect(() => {
    if (editing || result.status === "pending") return
    const refresh = () => {
      if (!document.hidden) void run()
    }
    const timer = window.setInterval(refresh, 60000)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [editing, result.status, run])
  const label = {
    loading: intl.formatMessage({
      id: "trackers_sync_loading_status",
      defaultMessage: "Checking…",
    }),
    disconnected: intl.formatMessage({
      id: "trackers_sync_disconnected_status",
      defaultMessage: "Not connected",
    }),
    unavailable: intl.formatMessage({
      id: "trackers_sync_unavailable_error",
      defaultMessage: "Sync failed",
    }),
    expired: intl.formatMessage({
      id: "trackers_sync_expired_error",
      defaultMessage: "Sign in again",
    }),
    invalid: intl.formatMessage({
      id: "trackers_sync_invalid_error",
      defaultMessage: "Check connection details",
    }),
    pending: intl.formatMessage({
      id: "trackers_sync_pending_status",
      defaultMessage: "Waiting for sign-in",
    }),
    live: intl.formatMessage({
      id: "trackers_sync_live_status",
      defaultMessage: "Updated",
    }),
  }[result.status]
  const connect = intl.formatMessage({
    id: "trackers_account_connect_button",
    defaultMessage: "Connect",
  })
  const refresh = intl.formatMessage({
    id: "trackers_sync_refresh_button",
    defaultMessage: "Refresh",
  })
  return (
    <section
      aria-label={title}
      hidden={hidden}
      className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4 text-card-foreground [&[hidden]]:hidden"
    >
      <div className="flex items-center gap-2">
        <Icon className="size-4 text-muted-foreground" />
        <h3 className="font-medium">{title}</h3>
        <Button
          className="ml-auto"
          variant="ghost"
          size="icon-sm"
          aria-label={refresh + " " + title}
          disabled={busy}
          onClick={() => void run()}
        >
          <RefreshCwIcon
            className={busy ? "animate-spin motion-reduce:animate-none" : ""}
          />
        </Button>
      </div>
      <dl className="grid gap-1">
        {measures(id).map(([key, name], index) => {
          const value = result.status === "live" ? result.values[key] : null
          return (
            <div
              className="flex items-baseline justify-between gap-2"
              key={key}
            >
              <dt className="text-xs text-muted-foreground">{name}</dt>
              <dd
                className={
                  index === 0
                    ? "text-xl font-semibold tabular-nums"
                    : "tabular-nums"
                }
              >
                {value == null
                  ? "—"
                  : key === "spent"
                    ? currency.format(value / 100)
                    : intl.formatNumber(value)}
              </dd>
            </div>
          )
        })}
      </dl>
      <p role="status" className="mt-auto text-xs text-muted-foreground">
        {label}
        {result.status === "live" &&
          " · " +
            intl.formatTime(new Date(result.updated), {
              timeZone: "Asia/Kolkata",
              hour: "2-digit",
              minute: "2-digit",
            }) +
            " IST"}
      </p>
      {editing ? (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            void run("POST", new FormData(e.currentTarget))
          }}
        >
          {id !== "leetcode" && (
            <label className="grid gap-1 text-xs">
              {intl.formatMessage({
                id: "trackers_account_project_label",
                defaultMessage: "Supabase project reference",
              })}
              <Input
                name="project"
                required
                pattern="[a-z0-9]{20}"
                autoComplete="off"
              />
            </label>
          )}
          <label className="grid gap-1 text-xs">
            {id === "leetcode"
              ? intl.formatMessage({
                  id: "trackers_account_key_label",
                  defaultMessage: "LeetcodeAgain API key",
                })
              : intl.formatMessage({
                  id: "trackers_account_public_label",
                  defaultMessage: "Publishable or anon key",
                })}
            <Input name="key" type="password" required autoComplete="off" />
          </label>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={busy}>
              {connect}
            </Button>
            <Button
              size="sm"
              type="button"
              variant="ghost"
              onClick={() => edit(false)}
            >
              {intl.formatMessage({
                id: "trackers_account_cancel_button",
                defaultMessage: "Cancel",
              })}
            </Button>
          </div>
        </form>
      ) : result.status === "pending" ? (
        <div className="grid gap-2 text-xs">
          <p>
            {intl.formatMessage({
              id: "trackers_account_redirect_body",
              defaultMessage:
                "Allow this redirect in Supabase. Sign in, then refresh this card.",
            })}
          </p>
          <code className="break-all">{result.callback}</code>
          <span className="break-all">{new URL(result.url).hostname}</span>
          <Button size="sm" onClick={() => openConfirmedLink(result.url)}>
            {intl.formatMessage({
              id: "trackers_account_github_link",
              defaultMessage: "Sign in with GitHub",
            })}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(result.url)
              } catch {
                window.prompt(new URL(result.url).hostname, result.url)
              }
            }}
          >
            {intl.formatMessage({
              id: "trackers_account_copy_button",
              defaultMessage: "Copy sign-in link",
            })}
          </Button>
        </div>
      ) : (
        result.status !== "loading" &&
        result.status !== "live" && (
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => edit(true)}
          >
            {connect}
          </Button>
        )
      )}
      {result.status === "live" && id === "health" && (
        <GymForm refresh={() => void run()} />
      )}
      {appUrl && <OpenTrackerButton title={title} url={appUrl} />}
      {!editing &&
        result.status !== "disconnected" &&
        result.status !== "loading" && (
          <Button
            disabled={busy}
            variant="ghost"
            size="sm"
            className="self-start text-muted-foreground"
            onClick={() => void run("DELETE")}
          >
            {intl.formatMessage({
              id: "trackers_account_disconnect_button",
              defaultMessage: "Disconnect",
            })}
          </Button>
        )}
    </section>
  )
}

export function TrackersDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [revision, refresh] = useState(0)
  const [picked, pick] = useState("all")
  const links = useTrackerLinks(open)
  const others = links.filter((link) => !link.source)
  const all = intl.formatMessage({
    id: "trackers_tabs_all_label",
    defaultMessage: "All",
  })
  const tabs = [
    { id: "all", title: all },
    ...sources,
    ...others.map((link) => ({ id: link.url, title: link.title })),
  ]
  // A link can leave the owner's file while its tab is picked.
  const active = tabs.find((tab) => tab.id === picked) ?? tabs[0]
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[5dvh] max-h-[90dvh] translate-y-0 gap-5 overflow-y-auto p-5 sm:max-w-3xl sm:p-6">
        <DialogHeader className="pr-6">
          <DialogTitle className="text-xl">
            {intl.formatMessage({
              id: "trackers_dialog_title",
              defaultMessage: "Trackers",
            })}
          </DialogTitle>
          <DialogDescription>
            {intl.formatMessage({
              id: "trackers_dialog_sync_body",
              defaultMessage:
                "Refreshes every minute while visible. Private summaries stay out of chat.",
            })}
          </DialogDescription>
        </DialogHeader>
        <Tabs value={active.id} onValueChange={(id) => pick(String(id))}>
          <TabsList variant="pill" className="flex-wrap justify-start">
            {tabs.map((tab) => (
              <TabsTrigger key={tab.id} value={tab.id}>
                {tab.title}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {/* One panel: cards hide instead of unmounting, so drafts and values survive a switch. */}
        <div role="tabpanel" aria-label={active.title} className="grid gap-5">
          <div
            className={
              active.id === "all"
                ? "grid items-stretch gap-3 sm:grid-cols-2"
                : "grid"
            }
          >
            {open &&
              sources.map((source) => (
                <TrackerCard
                  source={source}
                  revision={revision}
                  hidden={active.id !== "all" && active.id !== source.id}
                  appUrl={links.find((link) => link.source === source.id)?.url}
                  key={source.id}
                />
              ))}
          </div>
          <TrackerLinks
            links={others.filter(
              (link) => active.id === "all" || active.id === link.url
            )}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            {intl.formatMessage({
              id: "trackers_dialog_time_body",
              defaultMessage: "India time · Week starts Monday",
            })}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refresh((n) => n + 1)}
          >
            <RefreshCwIcon data-icon="inline-start" />
            {intl.formatMessage({
              id: "trackers_dialog_refresh_button",
              defaultMessage: "Refresh all",
            })}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
