import { useId, useRef } from "react"

import { buttonVariants } from "@/components/ui/button"
import { intl } from "@/i18n/intl"

import { CHECK_PAGE } from "./check-page"
import { CopySync } from "./copy-sync"
import { waitingText } from "./outcome-text"
import { useDeviceCopy, type DeviceCopy } from "./use-device-copy"

/** This browser's offline copy. A browser that never opened one shows nothing. */
export function DeviceCopyPanel() {
  const { copy, away, act } = useDeviceCopy()
  const heading = useRef<HTMLHeadingElement>(null)
  const id = useId()
  if (!copy || copy.state === "new") return null

  return (
    <section aria-labelledby={id} className="flex flex-col gap-1">
      <h3
        id={id}
        ref={heading}
        tabIndex={-1}
        className="text-sm font-medium outline-none"
      >
        {intl.formatMessage({
          id: "offline_panel_title",
          defaultMessage: "Offline copy on this device",
        })}
      </h3>
      <div className="grid gap-1 text-sm text-pretty text-muted-foreground">
        <p>{readiness(copy)}</p>
        {copy.waiting > 0 ? <p>{waitingText(copy.waiting)}</p> : null}
        {copy.full ? (
          <p>
            {intl.formatMessage({
              id: "offline_storage_low_body",
              defaultMessage:
                "Storage on this device is running out. Sync before you make more changes.",
            })}
          </p>
        ) : null}
      </div>
      <div className="mt-2">
        <CopySync copy={copy} away={away} act={act} heading={heading}>
          <a
            href={CHECK_PAGE}
            data-slot="button"
            className={buttonVariants({ variant: "ghost" })}
          >
            {intl.formatMessage({
              id: "offline_check_link",
              defaultMessage: "Open the offline page",
            })}
          </a>
        </CopySync>
      </div>
    </section>
  )
}

/** Never "ready" before every record was read back from this device. */
function readiness({ state, ready, expiresAt }: DeviceCopy): string {
  if (state !== "open")
    return intl.formatMessage({
      id: "offline_locked_body",
      defaultMessage:
        "Locked. Open the offline page and sign in to use it again.",
    })
  if (!ready)
    return intl.formatMessage({
      id: "offline_not_ready_body",
      defaultMessage:
        "Not ready for use offline. Finish the download on the offline page.",
    })
  return intl.formatMessage(
    {
      id: "offline_ready_body",
      defaultMessage: "Ready for use offline until {date}.",
    },
    // Formatted here: a message's own skeleton loses the hour once compiled.
    {
      date: intl.formatDate(expiresAt, {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    }
  )
}
