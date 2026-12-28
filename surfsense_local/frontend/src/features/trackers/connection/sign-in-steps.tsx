import { Button } from "@/components/ui/button"
import { CopyIcon, ExternalLinkIcon } from "@/components/ui/icons"
import { openConfirmedLink } from "@/features/external-links/open-confirmed-link"
import { intl } from "@/i18n/intl"
import type { SignIn } from "../tracker-readings"
import type { TrackerFeed } from "../use-tracker-source"

/** The owner finishes signing in with the source in their own browser. */
export function SignInSteps({
  feed,
  signIn: { url, callback },
}: {
  feed: TrackerFeed
  signIn: SignIn
}) {
  const host = new URL(url).hostname
  return (
    <div className="grid w-full max-w-md gap-3 text-left text-sm">
      <p>
        {intl.formatMessage({
          id: "trackers_account_redirect_body",
          defaultMessage:
            "Allow this redirect address in Supabase, sign in, then come back and check the sign-in.",
        })}
      </p>
      <code className="rounded-md bg-muted px-2 py-1.5 text-xs break-all">
        {callback}
      </code>
      <p className="text-xs break-all text-muted-foreground">{host}</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => openConfirmedLink(url)}>
          {intl.formatMessage({
            id: "trackers_account_github_link",
            defaultMessage: "Sign in with GitHub",
          })}
          <ExternalLinkIcon data-icon="inline-end" />
        </Button>
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url)
            } catch {
              window.prompt(host, url)
            }
          }}
        >
          <CopyIcon data-icon="inline-start" />
          {intl.formatMessage({
            id: "trackers_account_copy_button",
            defaultMessage: "Copy sign-in link",
          })}
        </Button>
        <Button
          variant="outline"
          disabled={feed.busy}
          focusableWhenDisabled
          className="data-disabled:text-foreground/50"
          onClick={feed.refresh}
        >
          {intl.formatMessage({
            id: "trackers_account_check_button",
            defaultMessage: "Check sign-in",
          })}
        </Button>
      </div>
    </div>
  )
}
