import { useState } from "react"

import { Button } from "@/components/ui/button"
import { lockDevice } from "@/features/offline/leave-device"
import { intl } from "@/i18n/intl"

import { signOutEverywhere } from "./api"

/** For a lost device, where no password change can end its session (ADR 0099). */
export function SignOutEverywhere() {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const leave = async () => {
    setBusy(true)
    setFailed(false)
    try {
      await signOutEverywhere()
      await lockDevice().catch(() => undefined)
      window.location.reload()
    } catch {
      setBusy(false)
      setFailed(true)
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-sm font-medium">
        {intl.formatMessage({
          id: "access_settings_everywhere_title",
          defaultMessage: "Sign out everywhere",
        })}
      </h3>
      <p className="text-sm text-pretty text-muted-foreground">
        {intl.formatMessage({
          id: "access_settings_everywhere_body",
          defaultMessage:
            "End every session, this one too. Use it if you lose a device.",
        })}
      </p>
      <Button
        type="button"
        variant="outline"
        className="mt-2 w-fit"
        disabled={busy}
        onClick={() => void leave()}
      >
        {intl.formatMessage({
          id: "access_settings_everywhere_button",
          defaultMessage: "Sign out everywhere",
        })}
      </Button>
      {failed ? (
        <p role="alert" className="text-sm text-destructive">
          {intl.formatMessage({
            id: "access_settings_everywhere_error",
            defaultMessage: "SurfSense couldn’t end the sessions. Try again.",
          })}
        </p>
      ) : null}
    </div>
  )
}
