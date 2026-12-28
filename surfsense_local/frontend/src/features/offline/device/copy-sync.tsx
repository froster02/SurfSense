import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { intl } from "@/i18n/intl"

import { askDeviceKey } from "../device-key"
import {
  RecordChangedError,
  type DeviceStatus,
  type DeviceStore,
} from "../device-store"
import { resolveConflict } from "../sync/change-record"
import { discardRefused } from "../sync/refused-edit"
import { joinRecovered, sync } from "../sync/sync"
import type { Conflict, Waiting } from "../sync/synced-records"
import { ConflictReview } from "./conflict-review"
import { problemText, syncedText } from "./outcome-text"
import { RefusedEdit } from "./refused-edit"

/** Sync now, what came of it, and every change that waits for the person's word. */
export function CopySync({
  copy,
  away,
  act,
  heading,
  children,
}: {
  copy: DeviceStatus & { conflicts: Conflict[]; refused: Waiting[] }
  away: boolean
  act: <T>(work: (store: DeviceStore) => Promise<T>) => Promise<T>
  /** Takes the focus when the question that had it is settled. */
  heading: RefObject<HTMLElement | null>
  /** Beside the button. */
  children?: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState("")
  // The last sync found a server that was restored from a backup.
  const [recovered, setRecovered] = useState(false)
  const focused = useRef<Element>(null)
  // A question replaced from another tab takes the focus with it.
  useLayoutEffect(() => {
    if (!focused.current || focused.current.isConnected) return
    focused.current = null
    heading.current?.focus()
  }, [copy, heading])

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
    <div
      onFocus={(event) => (focused.current = event.target)}
      onBlur={() => (focused.current = null)}
      className="@container flex flex-col gap-1 pointer-coarse:[&_[data-slot=button]]:min-h-10"
    >
      <div className="flex flex-wrap items-center gap-2">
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
        {children}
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
    </div>
  )
}

const alreadyDone = () =>
  intl.formatMessage({
    id: "offline_already_decided_status",
    defaultMessage: "This was already settled in another tab.",
  })
