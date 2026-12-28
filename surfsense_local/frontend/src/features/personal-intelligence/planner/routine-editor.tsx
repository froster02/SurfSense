import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { intl } from "@/i18n/intl"
import { ApiError, requestJson } from "@/lib/api"
import {
  clock,
  minutes,
  path,
  type Routine,
  type WindowRule,
  type useRoutine,
} from "./routine"

const example: Routine = {
  revision: null,
  buffer: 5,
  duration: 30,
  sleep: null,
  windows: [{ kind: "active", days: [1, 2, 3, 4, 5], start: 540, end: 1080 }],
}
const kinds = {
  active: intl.formatMessage({
    id: "personal_intelligence_routine_active_label",
    defaultMessage: "Available",
  }),
  protected: intl.formatMessage({
    id: "personal_intelligence_routine_protected_label",
    defaultMessage: "Protected",
  }),
  focus: intl.formatMessage({
    id: "personal_intelligence_routine_focus_label",
    defaultMessage: "Focus",
  }),
  gym: intl.formatMessage({
    id: "trackers_nav_gym_label",
    defaultMessage: "Gym",
  }),
}
const week = [1, 2, 3, 4, 5, 6, 7]
export function RoutineEditor({
  state,
}: {
  state: ReturnType<typeof useRoutine>
}) {
  const { saved, failed, reload } = state
  return (
    <details className="rounded-xl border p-4 text-sm">
      <summary className="cursor-pointer font-medium">
        {intl.formatMessage({
          id: "personal_intelligence_routine_title",
          defaultMessage: "Weekly routine",
        })}{" "}
        · IST
      </summary>
      {failed ? (
        <Button variant="outline" onClick={reload}>
          {intl.formatMessage({
            id: "personal_intelligence_settings_retry_button",
            defaultMessage: "Try again",
          })}
        </Button>
      ) : saved === undefined ? (
        <p role="status">…</p>
      ) : (
        <Editor initial={saved ?? example} state={state} />
      )}
    </details>
  )
}
function Editor({
  initial,
  state,
}: {
  initial: Routine
  state: ReturnType<typeof useRoutine>
}) {
  const [draft, set] = useState(initial)
  const [status, mark] = useState<
    "idle" | "saving" | "saved" | "conflict" | "error"
  >("idle")
  function change(next: Partial<Routine>) {
    set({ ...draft, ...next })
    mark("idle")
  }
  async function save() {
    mark("saving")
    try {
      const result = await requestJson<Routine>(path, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      })
      state.setSaved(result)
      set(result)
      mark("saved")
    } catch (error) {
      mark(
        error instanceof ApiError && error.status === 409 ? "conflict" : "error"
      )
    }
  }
  const invalid =
    !draft.windows.some((w) => w.kind === "active") ||
    draft.windows.some((w) => !w.days.length || !(w.end > w.start))
  return (
    <form
      className="mt-4 grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!invalid) void save()
      }}
    >
      <fieldset disabled={status === "saving"} className="grid min-w-0 gap-4">
        {draft.windows.map((w, index) => {
          const update = (patch: Partial<WindowRule>) =>
            change({
              windows: draft.windows.map((other, i) =>
                index === i ? { ...w, ...patch } : other
              ),
            })
          return (
            <div key={index} className="grid gap-3 border-b pb-3">
              <div className="flex flex-wrap items-center gap-3">
                <Select
                  aria-label={intl.formatMessage({
                    id: "personal_intelligence_routine_window_label",
                    defaultMessage: "Time window",
                  })}
                  value={w.kind}
                  onChange={(e) =>
                    update({ kind: e.target.value as WindowRule["kind"] })
                  }
                >
                  {Object.entries(kinds).map(([id, title]) => (
                    <option key={id} value={id}>
                      {title}
                    </option>
                  ))}
                </Select>
                <Input
                  className="w-32"
                  type="time"
                  required
                  aria-label={intl.formatMessage({
                    id: "personal_intelligence_routine_start_label",
                    defaultMessage: "Start",
                  })}
                  value={Number.isFinite(w.start) ? clock(w.start) : ""}
                  onChange={(e) => update({ start: minutes(e.target.value) })}
                />
                <Input
                  className="w-32"
                  type="time"
                  required
                  aria-label={intl.formatMessage({
                    id: "personal_intelligence_routine_end_label",
                    defaultMessage: "End",
                  })}
                  value={Number.isFinite(w.end) ? clock(w.end) : ""}
                  onChange={(e) =>
                    update({
                      end:
                        e.target.value === "00:00"
                          ? 1440
                          : minutes(e.target.value),
                    })
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    change({
                      windows: draft.windows.filter((_, i) => i !== index),
                    })
                  }
                >
                  {intl.formatMessage({
                    id: "office_support_settings_remove_button",
                    defaultMessage: "Remove",
                  })}
                </Button>
              </div>
              <div className="flex flex-wrap gap-3">
                {week.map((day) => (
                  <label className="flex items-center gap-1" key={day}>
                    <input
                      type="checkbox"
                      checked={w.days.includes(day)}
                      onChange={(e) =>
                        update({
                          days: e.target.checked
                            ? [...w.days, day]
                            : w.days.filter((d) => d !== day),
                        })
                      }
                    />
                    {intl.formatDate(Date.UTC(2024, 0, day), {
                      weekday: "short",
                      timeZone: "UTC",
                    })}
                  </label>
                ))}
              </div>
            </div>
          )
        })}
        <Button
          type="button"
          className="justify-self-start"
          variant="outline"
          disabled={draft.windows.length >= 64}
          onClick={() =>
            change({
              windows: [
                ...draft.windows,
                { kind: "protected", days: week, start: 720, end: 780 },
              ],
            })
          }
        >
          {intl.formatMessage({
            id: "personal_intelligence_routine_add_button",
            defaultMessage: "Add time window",
          })}
        </Button>
        <div className="grid gap-3 @xl:grid-cols-3">
          {(["duration", "buffer", "sleep"] as const).map((field) => (
            <label key={field} className="grid content-end gap-1">
              {field === "duration"
                ? intl.formatMessage({
                    id: "personal_intelligence_routine_duration_label",
                    defaultMessage: "Block length (min)",
                  })
                : field === "buffer"
                  ? intl.formatMessage({
                      id: "personal_intelligence_routine_buffer_label",
                      defaultMessage: "Buffer (min)",
                    })
                  : intl.formatMessage({
                      id: "personal_intelligence_today_target_label",
                      defaultMessage: "Sleep target (minutes, optional)",
                    })}
              <Input
                type="number"
                min={field === "buffer" ? 0 : 1}
                max={{ buffer: 120, duration: 720, sleep: 1440 }[field]}
                required={field !== "sleep"}
                value={draft[field] ?? ""}
                onChange={(e) =>
                  change({
                    [field]:
                      e.target.value === "" ? null : Number(e.target.value),
                  })
                }
              />
            </label>
          ))}
        </div>
        {invalid && (
          <p role="alert">
            {intl.formatMessage({
              id: "personal_intelligence_routine_invalid_error",
              defaultMessage:
                "Set available hours. Each window needs days and an end after its start.",
            })}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={invalid}>
            {intl.formatMessage({
              id: "jobs_settings_save_button",
              defaultMessage: "Save",
            })}
          </Button>
          {status === "saved" && (
            <span role="status">
              {intl.formatMessage({
                id: "jobs_settings_saved_status",
                defaultMessage: "Saved",
              })}
            </span>
          )}
          {status === "conflict" && (
            <Button type="button" variant="outline" onClick={state.reload}>
              {intl.formatMessage({
                id: "personal_intelligence_routine_conflict_button",
                defaultMessage: "Changed elsewhere. Discard edits and reload",
              })}
            </Button>
          )}
          {status === "error" && (
            <p role="alert">
              {intl.formatMessage({
                id: "personal_intelligence_routine_save_error",
                defaultMessage: "Routine not saved. Try again.",
              })}
            </p>
          )}
        </div>
      </fieldset>
    </form>
  )
}
