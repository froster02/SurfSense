import { Button } from "@/components/ui/button"
import { intl } from "@/i18n/intl"
import { cn } from "@/lib/utils"
import { sourceTitle, trackerLook, type TrackerView } from "../tracker-sources"
import type { TrackerFeed } from "../use-tracker-source"
import { ConnectForm } from "./connect-form"
import { SignInSteps } from "./sign-in-steps"
import { statusHelp, statusLabel } from "./source-status"

/** Fills a tracker's page when its source has nothing that may be shown. */
export function SourceProblem({
  feed,
  view,
  project,
  onProject,
}: {
  feed: TrackerFeed
  view: TrackerView
  project: string
  onProject: (project: string) => void
}) {
  const look = trackerLook[view]
  const connects =
    feed.status === "disconnected" ||
    feed.status === "expired" ||
    feed.status === "invalid"
  return (
    <section className="flex flex-col items-center gap-4 rounded-xl border bg-card px-4 py-10 text-center text-card-foreground">
      <look.icon className={cn("size-6", look.ink)} />
      <div role="status" className="grid max-w-md gap-1.5">
        <h2 className="font-heading font-medium">{statusLabel(feed.status)}</h2>
        <p className="text-sm text-muted-foreground">
          {statusHelp(feed.status, sourceTitle(feed.id))}
        </p>
      </div>
      {feed.signIn ? (
        <SignInSteps feed={feed} signIn={feed.signIn} />
      ) : connects ? (
        <ConnectForm feed={feed} project={project} onProject={onProject} />
      ) : feed.status === "consent" ? (
        <Button disabled={feed.busy} onClick={feed.allow}>
          {intl.formatMessage({
            id: "trackers_account_allow_button",
            defaultMessage: "Review access",
          })}
        </Button>
      ) : (
        <Button
          disabled={feed.busy}
          focusableWhenDisabled
          className="data-disabled:bg-primary/50"
          onClick={feed.refresh}
        >
          {intl.formatMessage({
            id: "trackers_sync_retry_button",
            defaultMessage: "Try again",
          })}
        </Button>
      )}
    </section>
  )
}
