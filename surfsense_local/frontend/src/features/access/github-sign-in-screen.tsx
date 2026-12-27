import { useEffect, useState, type SubmitEvent } from "react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { intl } from "@/i18n/intl"

import { AccessScreen } from "./access-screen"
import { startGitHubSignIn } from "./api"

function failed(): string {
  return intl.formatMessage({
    id: "access_github_failed_error",
    defaultMessage: "GitHub sign-in didn’t finish. Try again.",
  })
}

/** Why the access service sent the browser back without a session. */
function returned(): string | null {
  const outcome = new URLSearchParams(window.location.search).get("sign-in")
  if (outcome === "refused") {
    return intl.formatMessage({
      id: "access_github_refused_error",
      defaultMessage:
        "That GitHub account can’t open SurfSense. Choose the owner’s account.",
    })
  }
  return outcome === "failed" ? failed() : null
}

/** The sign-in where the server's setup names one GitHub account (ADR 0099). */
export function GitHubSignInScreen() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(returned)

  // Said once: a reload or a bookmark should not say it again.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (!url.searchParams.has("sign-in")) return
    url.searchParams.delete("sign-in")
    window.history.replaceState(window.history.state, "", url)
  }, [])

  // Safari and Firefox bring the page back as it was left, still waiting.
  useEffect(() => {
    const shown = (event: PageTransitionEvent) => {
      if (event.persisted) setBusy(false)
    }
    window.addEventListener("pageshow", shown)
    return () => window.removeEventListener("pageshow", shown)
  }, [])

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      window.location.assign(await startGitHubSignIn())
    } catch {
      setBusy(false)
      setError(failed())
    }
  }

  return (
    <AccessScreen
      title={intl.formatMessage({
        id: "access_sign_in_title",
        defaultMessage: "Sign in to SurfSense",
      })}
      body={intl.formatMessage({
        id: "access_github_body",
        defaultMessage: "Only the owner’s GitHub account can open SurfSense.",
      })}
      onSubmit={(event) => void submit(event)}
    >
      <div className="grid gap-3">
        <Button type="submit" autoFocus disabled={busy}>
          {busy ? <Spinner data-icon="inline-start" /> : null}
          {intl.formatMessage({
            id: "access_github_button",
            defaultMessage: "Continue with GitHub",
          })}
        </Button>
        {error ? (
          <p
            role="alert"
            className="text-center text-sm text-pretty text-destructive"
          >
            {error}
          </p>
        ) : null}
      </div>
    </AccessScreen>
  )
}
