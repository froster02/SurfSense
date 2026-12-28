import { DailyPlan } from "../planner/daily-plan"
import { RoutineEditor } from "../planner/routine-editor"
import { useRoutine } from "../planner/routine"
import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { intl } from "@/i18n/intl"
import {
  formatClock,
  formatLongDay,
  indiaDay,
} from "@/features/trackers/india-time"
import {
  trackerSources,
  trackerPageTitle,
  trackerLook,
  type TrackerView,
} from "@/features/trackers/tracker-sources"
import { statusLabel } from "@/features/trackers/connection/source-status"
import { settingsQuery, type Settings } from "../api"
import { factLabel } from "../fact-label"
import { FactValue } from "../fact-value"
import { useReply } from "./use-reply"
import {
  composeToday,
  eligible,
  type Id,
  type Input as Snapshot,
} from "./compose"

type Props = {
  hidden: boolean
  refresh: number
  onOpen: (view: TrackerView) => void
}
const retryLabel = () =>
  intl.formatMessage({
    id: "personal_intelligence_settings_retry_button",
    defaultMessage: "Try again",
  })

export function Today(props: Props) {
  const check = useQuery({
    ...settingsQuery,
    refetchInterval: 10000,
    retry: false,
  })
  if (check.isError)
    return (
      <div role="alert">
        {intl.formatMessage({
          id: "personal_intelligence_settings_load_error",
          defaultMessage:
            "Could not load these settings, so no facts are shown.",
        })}{" "}
        <Button variant="outline" onClick={() => void check.refetch()}>
          {retryLabel()}
        </Button>
      </div>
    )
  if (!check.data || !check.isFetchedAfterMount)
    return <p role="status">{statusLabel("loading")}</p>
  if (!check.data.enabled)
    return (
      <p className="rounded-xl border p-5">
        {intl.formatMessage({
          id: "personal_intelligence_today_enable_body",
          defaultMessage:
            "Open Settings › Personal intelligence to enable Today and choose trackers.",
        })}
      </p>
    )
  return <Briefing {...props} settings={check.data} />
}

function Briefing({
  settings,
  refresh,
  hidden,
  onOpen,
}: Props & { settings: Settings }) {
  const [choice, setChoice] = useState<Record<Id, boolean>>({
    study: true,
    leetcode: true,
    health: true,
    expenses: false,
  })
  const routine = useRoutine()
  const [override, setTarget] = useState<string>()
  const target = override ?? String(routine.saved?.sleep ?? "")
  const sources = settings.sources
  const chosen = (id: Id) => choice[id] && (id !== "expenses" || !hidden)
  const reads = {
    study: useReply("study", sources.study, chosen("study"), refresh),
    leetcode: useReply(
      "leetcode",
      sources.leetcode,
      chosen("leetcode"),
      refresh
    ),
    health: useReply("health", sources.health, chosen("health"), refresh),
    expenses: useReply(
      "expenses",
      sources.expenses,
      chosen("expenses"),
      refresh
    ),
  }
  const now = new Date().toISOString()
  const day = indiaDay(now)
  const selected = trackerSources.map((s) => s.id).filter(chosen)
  const input: Snapshot = {
    day,
    now,
    locked: false,
    settings,
    selected,
    maskMoney: hidden,
    sleepTargetMinutes: Number(target) || null,
    replies: {
      study: reads.study.reply,
      leetcode: reads.leetcode.reply,
      health: reads.health.reply,
      expenses: reads.expenses.reply,
    },
  }
  const { actions, context } = composeToday(input)
  const evidence = selected.flatMap((id) => {
    const reply = eligible(input, id)
    return (
      reply?.facts.map((f) => ({
        f,
        id,
        time: reply.provenance!.fetched_at,
      })) ?? []
    )
  })
  const show = (ref: string) => {
    const item = evidence.find((e) => e.f.ref === ref)
    if (!item) return null
    const { f, id, time } = item
    const fact =
      f.metric === "reviews_queue" && Array.isArray(f.value)
        ? { ...f, value: f.value.slice(0, 3) }
        : f
    return (
      <div key={ref} className="grid gap-1">
        <dt className="text-xs text-muted-foreground">{factLabel(f.metric)}</dt>
        <dd className="font-medium tabular-nums">
          <FactValue fact={fact} hidden={hidden} />
        </dd>
        <dd className="text-xs text-muted-foreground">
          {trackerPageTitle(id)} ·{" "}
          {f.start === f.end ? f.end : f.start + " – " + f.end} ·{" "}
          {formatClock(time)}
        </dd>
      </div>
    )
  }
  const labels = {
    review: intl.formatMessage({
      id: "personal_intelligence_today_review_title",
      defaultMessage: "Start with due reviews",
    }),
    study: intl.formatMessage({
      id: "personal_intelligence_today_study_title",
      defaultMessage: "Continue your next question",
    }),
    pace: intl.formatMessage({
      id: "personal_intelligence_today_pace_title",
      defaultMessage:
        "Sleep was below your target. Consider a shorter first session.",
    }),
    expenses: intl.formatMessage({
      id: "personal_intelligence_today_expenses_title",
      defaultMessage: "Review this month’s spending",
    }),
  }
  const destination = {
    review: "leetcode",
    study: "study",
    pace: "health",
    expenses: "expenses",
  } as const
  const sleepLabel = intl.formatMessage({
    id: "personal_intelligence_today_target_label",
    defaultMessage: "Sleep target (minutes, optional)",
  })
  return (
    <div className="grid gap-5">
      <p className="text-sm text-muted-foreground">
        {formatLongDay(day)} · IST
      </p>
      <RoutineEditor state={routine} />
      <div className="flex flex-wrap gap-2">
        {trackerSources.map(({ id, title }) => {
          const s = sources[id],
            read = reads[id],
            masked = id === "expenses" && hidden
          const live = eligible(input, id)
          const available = !!(
            s.allowed &&
            s.connection &&
            s.network &&
            !masked
          )
          const failed = available && chosen(id) && read.reply && !live
          const status = !s.connection
            ? statusLabel("disconnected")
            : !s.network
              ? statusLabel("consent")
              : !s.allowed
                ? intl.formatMessage({
                    id: "personal_intelligence_today_permission_status",
                    defaultMessage: "Allow in Settings",
                  })
                : !chosen(id)
                  ? null
                  : live
                    ? formatClock(live.provenance!.fetched_at)
                    : statusLabel(
                        !read.reply
                          ? "loading"
                          : read.reply.status === "expired"
                            ? "expired"
                            : read.reply.status === "disconnected"
                              ? "disconnected"
                              : "unavailable"
                      )
          return (
            <div
              className="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs"
              key={id}
            >
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={available && chosen(id)}
                  disabled={!available}
                  onChange={() => setChoice({ ...choice, [id]: !choice[id] })}
                />
                {title}
              </label>
              {status && (
                <span className="text-muted-foreground">{status}</span>
              )}
              {failed && (
                <Button size="sm" variant="ghost" onClick={read.retry}>
                  {retryLabel()}
                </Button>
              )}
            </div>
          )
        })}
      </div>
      {selected.includes("health") && sources.health.allowed && (
        <label className="flex flex-wrap items-center gap-3 text-sm">
          {sleepLabel}
          <Input
            className="w-24"
            type="number"
            min={1}
            max={1440}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          />
        </label>
      )}
      {routine.saved?.revision ? (
        <DailyPlan
          key={day}
          day={day}
          actions={actions}
          routine={routine.saved}
          labels={labels}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          {intl.formatMessage({
            id: "personal_intelligence_plan_setup_body",
            defaultMessage: "Save a weekly routine to preview your daily plan.",
          })}
        </p>
      )}
      <div className="grid gap-3">
        {actions.map(({ kind, refs }, i) => {
          const dest = destination[kind]
          const { icon: Icon, ink } = trackerLook[dest]
          return (
            <article
              key={refs.join("-")}
              className={
                "rounded-xl border p-5 " + (i === 0 ? "bg-muted/40" : "")
              }
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-3 font-medium">
                  <Icon className={"size-5 shrink-0 " + ink} />
                  {labels[kind]}
                </h2>
                <Button
                  variant={i === 0 ? "default" : "outline"}
                  size="sm"
                  onClick={() => onOpen(dest)}
                >
                  {trackerPageTitle(dest)}
                </Button>
              </div>
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-muted-foreground">
                  {intl.formatMessage({
                    id: "personal_intelligence_today_why_label",
                    defaultMessage: "Why?",
                  })}
                </summary>
                {kind === "pace" && (
                  <p className="mt-3">
                    {sleepLabel} · {target}
                  </p>
                )}
                <dl className="mt-3 grid gap-4 @xl:grid-cols-2">
                  {refs.map(show)}
                </dl>
              </details>
            </article>
          )
        })}
      </div>
      {!actions.length && (
        <p role="status">
          {selected.some(
            (id) =>
              sources[id].allowed && sources[id].network && !reads[id].reply
          )
            ? statusLabel("loading")
            : intl.formatMessage({
                id: "personal_intelligence_today_empty",
                defaultMessage: "No next action from the available facts.",
              })}
        </p>
      )}
      {eligible(input, "health") && (
        <section className="grid gap-3 rounded-xl border p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-medium">{trackerPageTitle("health")}</h2>
            <Button variant="outline" size="sm" onClick={() => onOpen("gym")}>
              {trackerPageTitle("gym")}
            </Button>
          </div>
          {!context.some((ref) =>
            evidence.some(
              ({ f }) => f.ref === ref && f.metric === "sleep_last_night"
            )
          ) && (
            <p className="text-sm text-muted-foreground">
              {intl.formatMessage({
                id: "personal_intelligence_today_missing_status",
                defaultMessage: "No confirmed sleep duration for last night.",
              })}
            </p>
          )}
          <dl className="grid gap-4 text-sm @xl:grid-cols-3">
            {context.map(show)}
          </dl>
        </section>
      )}
    </div>
  )
}
