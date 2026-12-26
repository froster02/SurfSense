import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { intl } from "@/i18n/intl"

import { AccessScreen } from "./access-screen"

/** Stands in for the app while nobody can say whether this browser may see it. */
export function LockedScreen({
  onRetry,
  onSignIn,
}: {
  onRetry: () => Promise<void>
  /** Absent where there may be no password to sign in with. */
  onSignIn?: () => void
}) {
  // Counts the tries, so that each failure is announced as a new one.
  const [tries, setTries] = useState(0)
  const [busy, setBusy] = useState(false)
  const retry = async () => {
    setBusy(true)
    await onRetry()
    setBusy(false)
    setTries((n) => n + 1)
  }
  return (
    <AccessScreen
      key={tries}
      alert
      title={intl.formatMessage({
        id: "access_locked_title",
        defaultMessage: "We couldn’t verify your session",
      })}
      body={intl.formatMessage({
        id: "access_locked_body",
        defaultMessage:
          "Your private workspace is locked until the connection is restored.",
      })}
      onSubmit={(event) => {
        event.preventDefault()
        void retry()
      }}
    >
      <div className="grid gap-2">
        <Button type="submit" autoFocus disabled={busy}>
          {busy ? <Spinner data-icon="inline-start" /> : null}
          {intl.formatMessage({
            id: "access_locked_retry_button",
            defaultMessage: "Retry",
          })}
        </Button>
        {onSignIn ? (
          <Button variant="outline" disabled={busy} onClick={onSignIn}>
            {intl.formatMessage({
              id: "access_sign_in_button",
              defaultMessage: "Sign in",
            })}
          </Button>
        ) : null}
      </div>
    </AccessScreen>
  )
}
