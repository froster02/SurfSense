import { useEffect, useState, useRef, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { RefreshCwIcon } from "@/components/ui/icons"
import { intl } from "@/i18n/intl"
import { requestJson } from "@/lib/api"
import { openConfirmedLink } from "@/features/external-links/open-confirmed-link"
import { GymForm } from "./gym-form"
import { GymWeek, type GymEntry } from "./gym-week"
import { OpenTrackerButton } from "./tracker-links"
import {
  trackerMeasures,
  type TrackerSource,
  type TrackerView,
} from "./tracker-sources"

// The API nests the week's workouts in `values` beside the numbers.
type Result =
  | {
      status: "live"
      updated: string
      values: Record<string, number | null | GymEntry[]>
    }
  | { status: "pending"; url: string; callback: string }
  | {
      status: "disconnected" | "expired" | "unavailable" | "invalid" | "loading"
    }
type Method = "GET" | "POST" | "DELETE"
const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
})
// The poll interval: a page reopened within it shows the read it already has.
const FRESH_MS = 60000

/**
 * Reads only while `active`: a card on a page the owner is not viewing makes no
 * request and no timer, and reads again when its page opens.
 */
export function TrackerCard({
  source,
  revision,
  active,
  hidden,
  page,
  detail = "summary",
  appUrl,
}: {
  source: TrackerSource
  revision: number
  active: boolean
  // Out of the page's scope: stays mounted so a draft survives navigation.
  hidden: boolean
  // The page being shown, so a form is cleared when any page change happens.
  page: TrackerView
  // "gym" shows this week's workouts and the logging form on the Gym page.
  detail?: "summary" | "gym"
  appUrl?: string
}) {
  const { id, title, icon: Icon } = source
  const [result, set] = useState<Result>({ status: "loading" })
  // A connection form closes when the card's scope changes (another page, or
  // chat), so its credential input unmounts and nothing is kept.
  const scope = active ? page : null
  const [editingPage, editOn] = useState<TrackerView | null>(null)
  const [lastScope, setLastScope] = useState(scope)
  if (lastScope !== scope) {
    setLastScope(scope)
    editOn(null)
  }
  const editing = editingPage !== null
  const edit = (on: boolean) => editOn(on ? page : null)
  const [busy, loading] = useState(false)
  const request = useRef<{
    controller: AbortController
    method: Method
  } | null>(null)
  const seen = useRef(revision)
  const readAt = useRef<{ at: number; revision: number } | null>(null)
  const [saves, countSave] = useState(0)
  const run = useCallback(
    async (method: Method = "GET", body?: FormData) => {
      if (request.current) return
      const controller = new AbortController()
      request.current = { controller, method }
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
        readAt.current = { at: Date.now(), revision: seen.current }
        if (method !== "GET" && response.status !== "invalid") editOn(null)
      } catch {
        if (!controller.signal.aborted) set({ status: "unavailable" })
      } finally {
        if (request.current?.controller === controller) request.current = null
        loading(request.current !== null)
      }
    },
    [id]
  )
  useEffect(() => {
    seen.current = revision
  }, [revision])
  useEffect(() => {
    if (!active) return
    const last = readAt.current
    const fresh =
      last && last.revision === revision && Date.now() - last.at < FRESH_MS
    const first = fresh ? undefined : window.setTimeout(() => void run(), 0)
    // Also after a reused read: a later refresh still has to be cancelled.
    return () => {
      clearTimeout(first)
      // Only reads are cancelled. A save or disconnect already sent still
      // settles, so its result is kept and the server is not left out of sync.
      if (request.current?.method === "GET") {
        request.current.controller.abort()
        request.current = null
      }
    }
  }, [run, revision, active, saves])
  // A saved workout outdates every earlier read. The effect above drops one in
  // flight and reads again, now if the card is showing, else when it next is.
  const workoutSaved = () => {
    readAt.current = null
    countSave((n) => n + 1)
  }
  useEffect(() => {
    if (!active || editing || result.status === "pending") return
    const refresh = () => {
      if (!document.hidden) void run()
    }
    const timer = window.setInterval(refresh, FRESH_MS)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [active, editing, result.status, run])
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
  const gym =
    result.status === "live" && Array.isArray(result.values.gym)
      ? result.values.gym
      : []
  const measures = trackerMeasures(id).filter(
    ([key]) => detail !== "gym" || key !== "steps"
  )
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
        {measures.map(([key, name], index) => {
          const raw = result.status === "live" ? result.values[key] : null
          const value = typeof raw === "number" ? raw : null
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
      {/* Kept mounted off the Gym page, so a workout draft survives navigation. */}
      {result.status === "live" && id === "health" && (
        <div
          hidden={detail !== "gym"}
          className="grid gap-4 [&[hidden]]:hidden"
        >
          <GymWeek entries={gym} />
          <GymForm onSaved={workoutSaved} />
        </div>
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
