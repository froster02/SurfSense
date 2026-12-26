import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { intl } from "@/i18n/intl"
import { requestJson } from "@/lib/api"

export function GymForm({ onSaved }: { onSaved: () => void }) {
  const [draft, set] = useState<{
    day: string
    id: string
    minutes: number
    type: string
  }>()
  const [type, choose] = useState("Strength")
  const [open, edit] = useState(false)
  const [busy, wait] = useState(false)
  const [message, say] = useState("")
  async function save() {
    if (!draft || busy) return
    wait(true)
    try {
      const result = await requestJson<{ status: string }>(
        "/trackers/health/gym",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...draft, confirmed: true }),
        }
      )
      if (result.status === "migration") {
        say(
          intl.formatMessage({
            id: "trackers_gym_migration_error",
            defaultMessage: "Install the gym update in Sentry Health first.",
          })
        )
        return
      }
      if (result.status !== "saved") throw Error()
      set(undefined)
      edit(false)
      say(
        intl.formatMessage({
          id: "trackers_gym_saved_status",
          defaultMessage: "Session saved",
        })
      )
      onSaved()
    } catch {
      say(
        intl.formatMessage({
          id: "trackers_gym_save_error",
          defaultMessage: "Save unconfirmed. Refresh before retrying.",
        })
      )
    } finally {
      wait(false)
    }
  }
  const types = {
    Strength: intl.formatMessage({
      id: "trackers_gym_strength_label",
      defaultMessage: "Strength",
    }),
    Cardio: intl.formatMessage({
      id: "trackers_gym_cardio_label",
      defaultMessage: "Cardio",
    }),
    Mobility: intl.formatMessage({
      id: "trackers_gym_mobility_label",
      defaultMessage: "Mobility",
    }),
    Mixed: intl.formatMessage({
      id: "trackers_gym_mixed_label",
      defaultMessage: "Mixed",
    }),
  }
  return (
    <div className="grid gap-2">
      {!open ? (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            edit(true)
            say("")
          }}
        >
          {intl.formatMessage({
            id: "trackers_gym_log_button",
            defaultMessage: "Log gym session",
          })}
        </Button>
      ) : (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (draft) {
              void save()
              return
            }
            const fields = new FormData(e.currentTarget)
            set({
              id: crypto.randomUUID(),
              day: new Date(Date.now() + 19800000).toISOString().slice(0, 10),
              type,
              minutes: Number(fields.get("minutes")),
            })
          }}
        >
          {draft ? (
            <p>
              {draft.day} · {types[draft.type as keyof typeof types]} ·{" "}
              {draft.minutes} min
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-1">
                {Object.entries(types).map(([key, label]) => (
                  <Button
                    key={key}
                    type="button"
                    size="sm"
                    variant={type === key ? "default" : "outline"}
                    aria-pressed={type === key}
                    onClick={() => choose(key)}
                  >
                    {label}
                  </Button>
                ))}
              </div>

              <label>
                {intl.formatMessage({
                  id: "trackers_gym_minutes_label",
                  defaultMessage: "Minutes",
                })}
                <Input
                  type="number"
                  name="minutes"
                  min={1}
                  max={1440}
                  required
                />
              </label>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={busy}>
              {draft
                ? intl.formatMessage({
                    id: "trackers_gym_save_button",
                    defaultMessage: "Confirm and save",
                  })
                : intl.formatMessage({
                    id: "trackers_gym_review_button",
                    defaultMessage: "Review",
                  })}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => {
                edit(false)
                set(undefined)
                say("")
              }}
            >
              {intl.formatMessage({
                id: "trackers_account_cancel_button",
                defaultMessage: "Cancel",
              })}
            </Button>
          </div>
        </form>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  )
}
