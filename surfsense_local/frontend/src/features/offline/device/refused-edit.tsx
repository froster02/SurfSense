import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { intl } from "@/i18n/intl"

import type { Waiting } from "../sync/synced-records"
import { deletedText, recordTitle } from "./field-text"
import { FieldValues } from "./field-values"

/** An edit the server did not take, whole, so it can be copied before it goes. */
export function RefusedEdit({
  edit: { operation, local },
  busy,
  onDiscard,
}: {
  edit: Waiting
  busy: boolean
  onDiscard: () => void
}) {
  const title = recordTitle(operation.set, local.seen)
  return (
    <div className="grid gap-3 rounded-lg border p-4 text-sm">
      {operation.kind === "delete" ? (
        <p className="break-words">
          {title}: {deletedText()}
        </p>
      ) : (
        <FieldValues fields={operation.set} />
      )}
      <AlertDialog>
        <AlertDialogTrigger
          render={
            <Button
              type="button"
              variant="outline"
              className="w-fit"
              aria-label={intl.formatMessage(
                {
                  id: "offline_refused_discard_aria",
                  defaultMessage: "Discard this change: {title}",
                },
                { title }
              )}
            >
              {intl.formatMessage({
                id: "offline_refused_discard_button",
                defaultMessage: "Discard this change",
              })}
            </Button>
          }
        />
        {/* Drawn outside the panel, so it names nothing private. */}
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {intl.formatMessage({
                id: "offline_refused_dialog_title",
                defaultMessage: "Discard this change?",
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {intl.formatMessage({
                id: "offline_refused_dialog_body",
                defaultMessage:
                  "It was never saved in SurfSense and can’t be brought back.",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {intl.formatMessage({
                id: "offline_refused_dialog_cancel_button",
                defaultMessage: "Cancel",
              })}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={busy}
              onClick={onDiscard}
            >
              {intl.formatMessage({
                id: "offline_refused_dialog_confirm_button",
                defaultMessage: "Discard",
              })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
