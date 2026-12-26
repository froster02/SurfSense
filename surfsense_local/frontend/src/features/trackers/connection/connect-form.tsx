import { useId, useState } from "react"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { intl } from "@/i18n/intl"
import type { TrackerFeed } from "../use-tracker-source"
import { statusLabel } from "./source-status"

/**
 * Leaving the page unmounts this form, so the key is never kept. The project
 * reference is no secret: its owner keeps it, and it is filled in on return.
 */
export function ConnectForm({
  feed,
  project,
  onProject,
}: {
  feed: TrackerFeed
  project: string
  onProject: (project: string) => void
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const connect = intl.formatMessage({
    id: "trackers_account_connect_button",
    defaultMessage: "Connect",
  })
  if (!open)
    return (
      <Button disabled={feed.writing} onClick={() => setOpen(true)}>
        {feed.status === "expired"
          ? intl.formatMessage({
              id: "trackers_account_reconnect_button",
              defaultMessage: "Reconnect",
            })
          : connect}
      </Button>
    )
  const invalid = feed.status === "invalid"
  const error = `${id}-error`
  const leetcode = feed.id === "leetcode"
  return (
    <form
      className="grid w-full max-w-sm gap-3 text-left"
      onSubmit={(event) => {
        event.preventDefault()
        const key = String(new FormData(event.currentTarget).get("key"))
        feed.connect(leetcode ? { key } : { project, key })
      }}
    >
      {leetcode ? null : (
        <Field>
          <FieldLabel htmlFor={`${id}-project`}>
            {intl.formatMessage({
              id: "trackers_account_project_label",
              defaultMessage: "Supabase project reference",
            })}
          </FieldLabel>
          <Input
            id={`${id}-project`}
            name="project"
            required
            pattern="[a-z0-9]{20}"
            autoComplete="off"
            spellCheck={false}
            autoFocus
            value={project}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? error : undefined}
            onChange={(event) => onProject(event.target.value)}
          />
        </Field>
      )}
      <Field>
        <FieldLabel htmlFor={`${id}-key`}>
          {leetcode
            ? intl.formatMessage({
                id: "trackers_account_key_label",
                defaultMessage: "LeetcodeAgain API key",
              })
            : intl.formatMessage({
                id: "trackers_account_public_label",
                defaultMessage: "Publishable or anon key",
              })}
        </FieldLabel>
        <Input
          id={`${id}-key`}
          name="key"
          type="password"
          required
          autoComplete="off"
          autoFocus={leetcode}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? error : undefined}
        />
      </Field>
      {invalid ? (
        <p id={error} role="alert" className="text-sm text-destructive">
          {statusLabel("invalid")}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={feed.writing}>
          {connect}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          {intl.formatMessage({
            id: "trackers_account_cancel_button",
            defaultMessage: "Cancel",
          })}
        </Button>
      </div>
    </form>
  )
}
