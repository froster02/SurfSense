import { intl } from "@/i18n/intl"

import { StorageFullError } from "../device-database"
import { SignedOutError } from "../device-key"
import { DeviceLockedError, RecordChangedError } from "../device-store"
import { EditTooLongError } from "../sync/change-record"
import type { Synced } from "../sync/sync"

const full = () =>
  intl.formatMessage({
    id: "offline_full_error",
    defaultMessage:
      "This device has too little storage. Your earlier changes are safe.",
  })

const signedOut = () =>
  intl.formatMessage({
    id: "offline_signed_out_error",
    defaultMessage: "Your session ended, so the offline copy is locked.",
  })

export const waitingText = (count: number) =>
  intl.formatMessage(
    {
      id: "offline_waiting_status",
      defaultMessage:
        "{count, plural, one {# change waits to be sent.} other {# changes wait to be sent.}}",
    },
    { count }
  )

export function syncedText(outcome: Synced): string {
  switch (outcome) {
    case "done":
      return intl.formatMessage({
        id: "offline_sync_done_status",
        defaultMessage: "Synced. Nothing is waiting.",
      })
    case "undecided":
      return intl.formatMessage({
        id: "offline_sync_undecided_status",
        defaultMessage: "Synced, except for the changes listed here.",
      })
    case "signed-out":
      return signedOut()
    case "mismatch":
      return intl.formatMessage({
        id: "offline_sync_mismatch_error",
        defaultMessage:
          "This copy belongs to another account or installation, so it is locked.",
      })
    case "other-history":
      return intl.formatMessage({
        id: "offline_sync_other_history_error",
        defaultMessage:
          "SurfSense was restored from a backup and no longer matches this copy. Nothing was mixed, and your changes are still here.",
      })
    case "full":
      return full()
    case "offline":
      return intl.formatMessage({
        id: "offline_sync_offline_error",
        defaultMessage:
          "SurfSense can’t be reached. Your changes are still here.",
      })
  }
}

export function problemText(error: unknown): string {
  if (error instanceof StorageFullError) return full()
  if (error instanceof SignedOutError || error instanceof DeviceLockedError)
    return signedOut()
  if (error instanceof RecordChangedError)
    return intl.formatMessage({
      id: "offline_conflict_changed_status",
      defaultMessage:
        "This record changed again, so nothing was decided. Choose again.",
    })
  if (error instanceof EditTooLongError)
    return intl.formatMessage({
      id: "offline_too_long_error",
      defaultMessage: "This text is too long to sync, so nothing was changed.",
    })
  return intl.formatMessage({
    id: "offline_failed_error",
    defaultMessage: "That didn’t work. Try again.",
  })
}
