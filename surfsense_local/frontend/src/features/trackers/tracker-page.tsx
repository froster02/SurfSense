import { Today } from "@/features/personal-intelligence/today/today"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { ArrowLeftIcon, RefreshCwIcon } from "@/components/ui/icons"
import { Select } from "@/components/ui/select"
import { intl } from "@/i18n/intl"
import { cn } from "@/lib/utils"
import { ConnectionFooter } from "./connection/connection-footer"
import { SourceProblem } from "./connection/source-problem"
import { statusLabel } from "./connection/source-status"
import { AmountsToggle } from "./expenses/amount"
import { useAmountsHidden } from "./expenses/amounts-visibility"
import { ExpensesPage } from "./expenses/expenses-page"
import { GymPage } from "./gym/gym-page"
import { useGitHubSignIn } from "@/features/access/use-github-sign-in"
import { ExercisePanel } from "@/features/exercises/exercise-panel"
import { useGymLog } from "./gym/use-gym-log"
import { HealthPage } from "./health/health-page"
import { formatClock, formatLongDay, indiaDay } from "./india-time"
import { LeetCodePage } from "./leetcode/leetcode-page"
import { OverviewPage } from "./overview/overview-page"
import { PageSkeleton } from "./page-skeleton"
import { PanelBoundary } from "./panel-boundary"
import { RefreshButton } from "./refresh-button"
import { StaleNotice } from "./stale-notice"
import { StudyGoals } from "./study/goals/study-goals"
import { StudyPage } from "./study/study-page"
import {
  pageShows,
  trackerLook,
  trackerPageTitle,
  trackerPages,
  type TrackerSource,
  type TrackerView,
} from "./tracker-sources"
import { useTrackerLinks } from "./use-tracker-links"
import { useTrackerSource, type TrackerFeed } from "./use-tracker-source"
import { useViewing } from "./use-viewing"

export type TrackerFeeds = { [Id in TrackerSource["id"]]: TrackerFeed<Id> }

/**
 * The trackers in the main column. Every source keeps its state across pages,
 * but reads and polls only while the open page shows it.
 */
export function TrackerPage({
  view,
  active,
  headerStart,
  onSelect,
  onBack,
  onPrivacy,
  onDue,
}: {
  view: TrackerView
  active: boolean
  /** Room for what the dashboard pins over the page's first line. */
  headerStart?: ReactNode
  onSelect: (view: TrackerView) => void
  onBack: () => void
  /** The due reviews already loaded for a page, for the sidebar. Null is unknown. */
  onPrivacy?: () => void
  onDue?: (due: number | null) => void
}) {
  const [revision, refreshAll] = useState(0)
  const viewing = useViewing(active)
  const reads = (id: TrackerSource["id"]) => pageShows(view, id)
  const feeds: TrackerFeeds = {
    study: useTrackerSource("study", reads("study"), viewing, revision),
    leetcode: useTrackerSource(
      "leetcode",
      reads("leetcode"),
      viewing,
      revision
    ),
    health: useTrackerSource("health", reads("health"), viewing, revision),
    expenses: useTrackerSource(
      "expenses",
      reads("expenses"),
      viewing,
      revision
    ),
  }
  const links = useTrackerLinks(active)
  const keepsCopy = useGitHubSignIn()
  const [hidden, toggleHidden] = useAmountsHidden()
  // Not secret, unlike the key typed beside it, so it outlives a visit elsewhere.
  const [projects, setProjects] = useState<Record<string, string>>({})
  const log = useGymLog(feeds.health)

  const due = feeds.leetcode.reading?.values.due ?? null
  useEffect(() => onDue?.(due), [due, onDue])

  const top = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // A button that opens another page unmounts with its own, taking focus along.
  const open = (next: TrackerView) => {
    onSelect(next)
    heading.current?.focus({ preventScroll: true })
    if (top.current) top.current.scrollTop = 0
  }
  // So does everything read, once a look at the trackers ends.
  useEffect(() => {
    if (viewing && document.activeElement === document.body)
      heading.current?.focus({ preventScroll: true })
  }, [viewing])

  const overview = view === "overview"
  const title = trackerPageTitle(view)
  const today = lastChecked(feeds)
  const id =
    view === "overview" || view === "today"
      ? null
      : view === "gym"
        ? "health"
        : view
  const feed = id && feeds[id]
  const page = (() => {
    switch (view) {
      case "today":
        return viewing ? (
          <Today
            key={viewing}
            hidden={hidden}
            refresh={revision}
            onOpen={open}
          />
        ) : (
          <></>
        )
      case "overview":
        return (
          today && (
            <OverviewPage
              feeds={feeds}
              today={today}
              hidden={hidden}
              links={links.filter((link) => !link.source)}
              onOpen={open}
            />
          )
        )
      case "study":
        return (
          mayShow(feeds.study) && (
            <StudyPage
              key={feeds.study.account}
              reading={feeds.study.reading}
              appUrl={links.find((link) => link.source === "study")?.url}
            />
          )
        )
      case "leetcode":
        return (
          mayShow(feeds.leetcode) && (
            <LeetCodePage
              key={feeds.leetcode.account}
              reading={feeds.leetcode.reading}
            />
          )
        )
      case "health":
        return (
          feeds.health.reading && (
            <HealthPage
              reading={feeds.health.reading}
              onOpenGym={() => open("gym")}
            />
          )
        )
      case "gym":
        return (
          feeds.health.reading && (
            <GymPage reading={feeds.health.reading} log={log} />
          )
        )
      case "expenses":
        return (
          feeds.expenses.reading && (
            <ExpensesPage reading={feeds.expenses.reading} hidden={hidden} />
          )
        )
    }
  })()
  return (
    <div
      ref={top}
      hidden={!active}
      // The columns around it make room by this: see dashboard-shell.tsx.
      data-trackers-open={active || undefined}
      className="@container flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto pointer-coarse:[&_[data-slot=input]]:min-h-10 pointer-coarse:[&_button]:min-h-10 pointer-coarse:[&_button]:min-w-10 pointer-coarse:[&_select]:min-h-10 [&[hidden]]:hidden"
    >
      <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] gap-4 p-4 @2xl:p-6">
        <div className="flex flex-wrap items-center gap-2">
          {headerStart}
          <Button variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeftIcon data-icon="inline-start" />
            {intl.formatMessage({
              id: "trackers_page_back_button",
              defaultMessage: "Back to chat",
            })}
          </Button>
          {/* Stands in for the sidebar, which a small window hides. */}
          <div className="@4xl:hidden">
            <Select
              aria-label={intl.formatMessage({
                id: "trackers_page_switch_aria",
                defaultMessage: "Tracker page",
              })}
              value={view}
              onChange={(event) =>
                onSelect(
                  trackerPages.find((page) => page === event.target.value) ??
                    view
                )
              }
            >
              {trackerPages.map((page) => (
                <option key={page} value={page}>
                  {trackerPageTitle(page)}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <PageHeader
          view={view}
          title={
            <h1
              ref={heading}
              tabIndex={-1}
              className="font-heading text-xl font-medium outline-none"
            >
              {title}
            </h1>
          }
          status={
            overview ? (
              <OverviewStatus feeds={feeds} today={today} />
            ) : feed ? (
              <PageStatus feed={feed} />
            ) : null
          }
        >
          {view === "today" && onPrivacy && (
            <Button size="sm" variant="ghost" onClick={onPrivacy}>
              {intl.formatMessage({
                id: "personal_intelligence_settings_title",
                defaultMessage: "Personal intelligence",
              })}
            </Button>
          )}
          {overview || view === "today" || view === "expenses" ? (
            <AmountsToggle hidden={hidden} onToggle={toggleHidden} />
          ) : null}
          {feed ? (
            <RefreshButton feed={feed} title={title} />
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => refreshAll((n) => n + 1)}
            >
              <RefreshCwIcon data-icon="inline-start" />
              {intl.formatMessage({
                id: "trackers_dialog_refresh_button",
                defaultMessage: "Refresh all",
              })}
            </Button>
          )}
        </PageHeader>
        {/* Keyed by page, so each starts clean and a defect stays on its own. */}
        <PanelBoundary key={view}>
          {page ||
            // Unmounted behind the chat, so a typed key never waits there.
            (feed && feed.status !== "loading" ? (
              active && (
                <SourceProblem
                  feed={feed}
                  view={view}
                  project={projects[feed.id] ?? ""}
                  onProject={(project) =>
                    setProjects((now) => ({ ...now, [feed.id]: project }))
                  }
                />
              )
            ) : (
              <PageSkeleton />
            ))}
        </PanelBoundary>
        {/* Needs no tracker: it works while Health is away or not connected. */}
        {view === "gym" ? (
          <PanelBoundary>
            <ExercisePanel active={active} />
          </PanelBoundary>
        ) : null}
        {/* Beside the live page, which stays until this one can replace it. */}
        {view === "study" && keepsCopy ? (
          <PanelBoundary>
            <StudyGoals active={active} />
          </PanelBoundary>
        ) : null}
        {feed && (feed.reading || feed.status !== "loading") ? (
          <ConnectionFooter
            feed={feed}
            appUrl={links.find((link) => link.source === feed.id)?.url}
          />
        ) : null}
      </div>
    </div>
  )
}

/** Pages with filters stay through a check, so the filters do too. */
function mayShow(feed: TrackerFeed): boolean {
  return feed.reading !== null || feed.status === "loading"
}

/** The India day by the latest answer of any source; null before the first. */
function lastChecked(feeds: TrackerFeeds): string | null {
  const at = Object.values(feeds).flatMap((feed) =>
    feed.reading && feed.status === "live"
      ? [Date.parse(feed.reading.updated)]
      : (feed.checkedAt ?? [])
  )
  return at.length > 0 ? indiaDay(Math.max(...at)) : null
}

function PageHeader({
  view,
  title,
  status,
  children,
}: {
  view: TrackerView
  title: ReactNode
  status: ReactNode
  children: ReactNode
}) {
  const look = trackerLook[view]
  return (
    <header className="flex flex-wrap items-end gap-x-4 gap-y-2">
      <div className="grid min-w-0 gap-0.5">
        <div className="flex items-center gap-2">
          <look.icon className={cn("size-5 shrink-0", look.ink)} />
          {title}
        </div>
        {status}
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        {children}
      </div>
    </header>
  )
}

function PageStatus({ feed }: { feed: TrackerFeed }) {
  if (feed.reading && feed.status !== "live") return <StaleNotice feed={feed} />
  // A source with nothing to show says so in the page itself.
  if (!feed.reading) return null
  return (
    <p role="status" className="text-xs text-muted-foreground">
      {statusLabel("live")} {formatClock(feed.reading.updated)}
    </p>
  )
}

function OverviewStatus({
  feeds,
  today,
}: {
  feeds: TrackerFeeds
  today: string | null
}) {
  const all = Object.values(feeds)
  const live = all.filter((feed) => feed.status === "live")
  // The oldest, so the line never promises more than every panel keeps.
  const oldest = live
    .flatMap((feed) => (feed.reading ? [feed.reading.updated] : []))
    .toSorted((a, b) => Date.parse(a) - Date.parse(b))
    .at(0)
  if (!today) return null
  return (
    <p className="text-xs text-muted-foreground">
      <span className="font-medium text-foreground">
        {formatLongDay(today)}
      </span>
      {oldest ? (
        <>
          {" · "}
          {intl.formatMessage(
            {
              id: "trackers_overview_sync_status",
              defaultMessage: "{live} of {all} updated {time}",
            },
            { live: live.length, all: all.length, time: formatClock(oldest) }
          )}
        </>
      ) : null}
    </p>
  )
}
