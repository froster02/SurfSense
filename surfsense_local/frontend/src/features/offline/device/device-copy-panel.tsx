import { useId, useLayoutEffect, useRef, useState } from "react"

import { Button, buttonVariants } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { intl } from "@/i18n/intl"

import { askDeviceKey } from "../device-key"
import { RecordChangedError, type DeviceStore } from "../device-store"
import { resolveConflict } from "../sync/change-record"
import { discardRefused } from "../sync/refused-edit"
import { joinRecovered, sync } from "../sync/sync"
import { CHECK_PAGE } from "./check-page"
import { ConflictReview } from "./conflict-review"
import { problemText, syncedText } from "./outcome-text"
import { RefusedEdit } from "./refused-edit"
import { useDeviceCopy, type DeviceCopy } from "./use-device-copy"

/** This browser's offline copy. A browser that never opened one shows nothing. */
export function DeviceCopyPanel() {
  const { copy, away, act } = useDeviceCopy()
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState("")
  // The last sync found a server that was restored from a backup.
  const [recovered, setRecovered] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const focused = useRef<Element>(null)
  const id = useId()
  // A question replaced from another tab takes the focus with it.
  useLayoutEffect(() => {
    if (!focused.current || focused.current.isConnected) return
    focused.current = null
    heading.current?.focus()
  }, [copy])
  if (!copy || copy.state === "new") return null

  const attempt = async (work: (store: DeviceStore) => Promise<string>) => {
    setBusy(true)
    setSaid("")
    try {
      setSaid(await act(work))
    } catch (error) {
      setSaid(problemText(error))
    }
    setBusy(false)
  }
  /** Before the item goes: the dialog around it would take a focus that fell. */
  const settle = (work: (store: DeviceStore) => Promise<string>) =>
    void attempt(async (store) => {
      const text = await work(store).catch((error: unknown) => {
        // Asked anew, so this question goes too.
        if (error instanceof RecordChangedError) return problemText(error)
        throw error
      })
      heading.current?.focus()
      return text
    })
  const synced = async (how: typeof sync, store: DeviceStore) => {
    const outcome = await how(store, askDeviceKey)
    // Not reached this time says nothing about what was found before.
    if (outcome !== "offline") setRecovered(outcome === "other-history")
    return syncedText(outcome)
  }
  const open = copy.state === "open"

  return (
    <section
      aria-labelledby={id}
      onFocus={(event) => (focused.current = event.target)}
      onBlur={() => (focused.current = null)}
      className="@container flex flex-col gap-1 pointer-coarse:[&_[data-slot=button]]:min-h-10"
    >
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
        {copy.waiting > 0 ? (
          <p>
            {intl.formatMessage(
              {
                id: "offline_waiting_status",
                defaultMessage:
                  "{count, plural, one {# change waits to be sent.} other {# changes wait to be sent.}}",
              },
              { count: copy.waiting }
            )}
          </p>
        ) : null}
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
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {open ? (
          <Button
            type="button"
            variant="outline"
            aria-disabled={busy || undefined}
            onClick={() => {
              if (!busy) void attempt((store) => synced(sync, store))
            }}
          >
            {busy ? <Spinner data-icon="inline-start" /> : null}
            {intl.formatMessage({
              id: "offline_sync_button",
              defaultMessage: "Sync now",
            })}
          </Button>
        ) : null}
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
      </div>
      {/* Always there: a region that appears with its words is not always read out. */}
      <p role="status" className="text-sm text-pretty">
        {said}
      </p>
      {open && recovered ? (
        <div className="grid justify-items-start gap-2">
          <p className="text-sm text-pretty text-muted-foreground">
            {intl.formatMessage({
              id: "offline_recovered_body",
              defaultMessage:
                "You can go on with the restored records. Whatever is newer on this device is then listed here for you to decide.",
            })}
          </p>
          <Button
            type="button"
            variant="outline"
            aria-disabled={busy || undefined}
            onClick={() => {
              if (!busy) settle((store) => synced(joinRecovered, store))
            }}
          >
            {intl.formatMessage({
              id: "offline_recovered_button",
              defaultMessage: "Use restored records",
            })}
          </Button>
        </div>
      ) : null}
      {/* Hidden, not unmounted, so a half-made choice survives a look elsewhere. */}
      <div
        hidden={away}
        className="grid gap-6 pt-4 empty:hidden [&[hidden]]:hidden"
      >
        {copy.conflicts.length > 0 ? (
          <div className="grid gap-3">
            <h4 className="text-sm font-medium">
              {intl.formatMessage(
                {
                  id: "offline_conflicts_title",
                  defaultMessage:
                    "{count, plural, one {# record changed in two places} other {# records changed in two places}}",
                },
                { count: copy.conflicts.length }
              )}
            </h4>
            {copy.conflicts.map((conflict) => (
              <ConflictReview
                // Another value on the server is another question.
                key={`${conflict.operation.id}:${conflict.theirs.version}`}
                conflict={conflict}
                busy={busy}
                onDecide={(decision) =>
                  settle(async (store) =>
                    (await resolveConflict(store, conflict, decision))
                      ? intl.formatMessage({
                          id: "offline_conflict_decided_status",
                          defaultMessage:
                            "Decided. It is sent with the next sync.",
                        })
                      : alreadyDone()
                  )
                }
              />
            ))}
          </div>
        ) : null}
        {copy.refused.length > 0 ? (
          <div className="grid gap-3">
            <h4 className="text-sm font-medium">
              {intl.formatMessage(
                {
                  id: "offline_refused_title",
                  defaultMessage:
                    "{count, plural, one {# change SurfSense did not accept} other {# changes SurfSense did not accept}}",
                },
                { count: copy.refused.length }
              )}
            </h4>
            <p className="text-sm text-pretty text-muted-foreground">
              {intl.formatMessage({
                id: "offline_refused_body",
                defaultMessage:
                  "Sync now tries again. If it keeps failing, copy what you need and discard it.",
              })}
            </p>
            {copy.refused.map((edit) => (
              <RefusedEdit
                key={edit.operation.id}
                edit={edit}
                busy={busy}
                onDiscard={() =>
                  settle(async (store) =>
                    (await discardRefused(store, edit))
                      ? intl.formatMessage({
                          id: "offline_refused_discarded_status",
                          defaultMessage: "Discarded.",
                        })
                      : alreadyDone()
                  )
                }
              />
            ))}
          </div>
        ) : null}
      </div>
    </section>
  )
}

const alreadyDone = () =>
  intl.formatMessage({
    id: "offline_already_decided_status",
    defaultMessage: "This was already settled in another tab.",
  })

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
