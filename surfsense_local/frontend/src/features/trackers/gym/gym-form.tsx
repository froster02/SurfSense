import { useId, useState } from "react"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { intl } from "@/i18n/intl"
import { formatDuration } from "../duration"
import { formatDay } from "../india-time"
import type { GymLog } from "./use-gym-log"
import { WORKOUT_TYPES, workoutLabel } from "./workout-type"

const MAX_MINUTES = 1440

/** Logs today's session in two steps: enter it, then confirm what is sent. */
export function GymForm({ log }: { log: GymLog }) {
  const id = useId()
  const [tried, setTried] = useState(false)
  const { draft } = log
  const minutes = Number(log.minutes)
  const valid =
    Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES
  const wrong = tried && !valid
  const message = log.outcome && outcomeText(log.outcome)
  if (!log.open)
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Button
          onClick={() => {
            setTried(false)
            log.start()
          }}
        >
          {intl.formatMessage({
            id: "trackers_gym_log_button",
            defaultMessage: "Log gym session",
          })}
        </Button>
        <p role="status" className="text-sm">
          {message}
        </p>
      </div>
    )
  return (
    <form
      noValidate
      className="grid max-w-sm gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (draft) return void log.save()
        setTried(true)
        if (valid) log.review()
        else document.getElementById(`${id}-minutes`)?.focus()
      }}
    >
      {draft ? (
        <p className="text-sm font-medium">
          {formatDay(draft.day)} · {workoutLabel(draft.type)} ·{" "}
          {formatDuration(draft.minutes)}
        </p>
      ) : (
        <>
          <div
            role="group"
            aria-labelledby={`${id}-type`}
            className="grid gap-2"
          >
            <p id={`${id}-type`} className="text-sm font-medium">
              {intl.formatMessage({
                id: "trackers_gym_type_label",
                defaultMessage: "Type",
              })}
            </p>
            <div className="flex flex-wrap gap-1">
              {WORKOUT_TYPES.map((type) => (
                <Button
                  key={type}
                  type="button"
                  variant={log.type === type ? "default" : "outline"}
                  aria-pressed={log.type === type}
                  onClick={() => log.setType(type)}
                >
                  {workoutLabel(type)}
                </Button>
              ))}
            </div>
          </div>
          <Field data-invalid={wrong || undefined}>
            <FieldLabel htmlFor={`${id}-minutes`}>
              {intl.formatMessage({
                id: "trackers_gym_minutes_label",
                defaultMessage: "Minutes",
              })}
            </FieldLabel>
            <Input
              id={`${id}-minutes`}
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_MINUTES}
              value={log.minutes}
              aria-invalid={wrong || undefined}
              aria-describedby={wrong ? `${id}-error` : undefined}
              onChange={(event) => log.setMinutes(event.target.value)}
            />
            {wrong ? (
              <FieldError id={`${id}-error`}>
                {intl.formatMessage(
                  {
                    id: "trackers_gym_minutes_error",
                    defaultMessage:
                      "Enter whole minutes from 1 to {max, number}.",
                  },
                  { max: MAX_MINUTES }
                )}
              </FieldError>
            ) : null}
          </Field>
          <p className="text-xs text-muted-foreground">
            {intl.formatMessage({
              id: "trackers_gym_today_body",
              defaultMessage: "Saved to Sentry Health under today’s date.",
            })}
          </p>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={log.saving}>
          {draft
            ? log.saving
              ? intl.formatMessage({
                  id: "trackers_gym_saving_status",
                  defaultMessage: "Saving…",
                })
              : intl.formatMessage({
                  id: "trackers_gym_save_button",
                  defaultMessage: "Confirm and save",
                })
            : intl.formatMessage({
                id: "trackers_gym_review_button",
                defaultMessage: "Review",
              })}
        </Button>
        {draft ? (
          <Button
            type="button"
            variant="outline"
            disabled={log.saving}
            onClick={log.edit}
          >
            {intl.formatMessage({
              id: "trackers_gym_edit_button",
              defaultMessage: "Edit",
            })}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          disabled={log.saving}
          onClick={log.close}
        >
          {intl.formatMessage({
            id: "trackers_account_cancel_button",
            defaultMessage: "Cancel",
          })}
        </Button>
      </div>
      {message ? (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      ) : null}
    </form>
  )
}

function outcomeText(outcome: NonNullable<GymLog["outcome"]>): string {
  switch (outcome) {
    case "saved":
      return intl.formatMessage({
        id: "trackers_gym_saved_status",
        defaultMessage: "Session saved",
      })
    case "migration":
      return intl.formatMessage({
        id: "trackers_gym_migration_error",
        defaultMessage: "Install the gym update in Sentry Health first.",
      })
    case "invalid":
      return intl.formatMessage({
        id: "trackers_gym_invalid_error",
        defaultMessage:
          "Not saved: the day changed or Sentry Health was disconnected. Review the session again.",
      })
    case "unconfirmed":
      return intl.formatMessage({
        id: "trackers_gym_save_error",
        defaultMessage:
          "Save not confirmed. You can try again: this session is never added twice.",
      })
  }
}
