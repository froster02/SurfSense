import { Calendar } from "../calendar/calendar"
import { useCalendar } from "../calendar/use-calendar"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { intl } from "@/i18n/intl"
import { newId } from "@/lib/new-id"
import type { Action } from "../today/compose"
import { clock, minutes, type Routine } from "./routine"
import { schedule, type Task } from "./schedule"
import { useManual } from "./manual"

function currentMinute() {
  const now = new Date(Date.now() + 19800000)
  return (
    now.getUTCHours() * 60 +
    now.getUTCMinutes() +
    (now.getUTCSeconds() || now.getUTCMilliseconds() ? 1 : 0)
  )
}

type Props = {
  day: string
  routine: Routine
  actions: Action[]
  labels: Record<Action["kind"], string>
}
export function DailyPlan({ day, routine, actions, labels }: Props) {
  const [start, from] = useState(currentMinute)
  const [title, rename] = useState("")
  const manual = useManual(day)
  const [edits, edit] = useState<Record<string, Partial<Task>>>({})
  const weekday = new Date(day + "T00:00:00Z").getUTCDay() || 7
  const suggested: Task[] = []
  for (const a of actions) {
    if (a.kind === "pace") continue
    suggested.push({
      id: a.kind + "-" + a.refs.join("-"),
      kind: a.kind,
      title: labels[a.kind],
      priority: a.kind === "review" ? 3 : a.kind === "study" ? 2 : 1,
      duration: routine.duration,
    })
  }
  if (routine.windows.some((w) => w.kind === "gym" && w.days.includes(weekday)))
    suggested.push({
      id: "gym",
      kind: "gym",
      title: intl.formatMessage({
        id: "trackers_nav_gym_label",
        defaultMessage: "Gym",
      }),
      priority: 2,
      duration: routine.duration,
    })
  const tasks = [
    ...manual.tasks,
    ...suggested.map((t) => ({ ...t, ...edits[t.id] })),
  ]
  const calendar = useCalendar(day)
  const plan = schedule(routine, weekday, start, tasks, calendar.busy)
  function update(t: Task, patch: Partial<Task>) {
    if (t.kind === "manual")
      manual.change(
        manual.tasks.map((item) =>
          item.id === t.id ? { ...item, ...patch } : item
        )
      )
    else edit({ ...edits, [t.id]: { ...edits[t.id], ...patch } })
  }
  const add = () => {
    if (!title.trim() || manual.tasks.length >= 64) return
    manual.change([
      ...manual.tasks,
      {
        id: "manual-" + newId(),
        kind: "manual",
        title: title.trim(),
        duration: routine.duration,
        priority: 2,
      },
    ])
    rename("")
  }
  const done = intl.formatMessage({
    id: "jobs_contract_done_title",
    defaultMessage: "Done",
  })
  const unscheduled = intl.formatMessage({
    id: "personal_intelligence_plan_remaining_label",
    defaultMessage: "Unscheduled",
  })
  const pinned = intl.formatMessage({
    id: "personal_intelligence_plan_pin_label",
    defaultMessage: "Pinned start",
  })
  const newTask = intl.formatMessage({
    id: "personal_intelligence_plan_task_label",
    defaultMessage: "New task",
  })
  const rows = [
    ...plan.blocks.map(({ task, start, end }) => ({
      task,
      when: clock(start) + " – " + clock(end),
      at: start,
    })),
    ...plan.remaining.map((task) => ({
      task,
      when: unscheduled,
      at: undefined,
    })),
    ...tasks
      .filter((t) => t.done)
      .map((task) => ({ task, when: done, at: undefined })),
  ]
  return (
    <section className="grid gap-4 rounded-xl border p-4 text-sm">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-lg font-medium">
          {intl.formatMessage({
            id: "personal_intelligence_plan_title",
            defaultMessage: "Daily plan",
          })}{" "}
          · IST
        </h2>
        <Button
          variant="outline"
          size="sm"
          onClick={() => from(currentMinute())}
        >
          {intl.formatMessage({
            id: "personal_intelligence_plan_now_button",
            defaultMessage: "Replan from now",
          })}
        </Button>
      </header>
      <Calendar state={calendar} />
      {!calendar.requested && (
        <p className="text-muted-foreground">
          {intl.formatMessage({
            id: "personal_intelligence_plan_notice_body",
            defaultMessage:
              "Routine only. Calendar availability unverified. Only manual tasks are saved.",
          })}
        </p>
      )}
      {actions.some((a) => a.kind === "pace") && <p>{labels.pace}</p>}
      {!manual.ready && (
        <p role="status">
          {manual.status === "error" ? (
            <Button variant="outline" onClick={manual.reload}>
              {intl.formatMessage({
                id: "personal_intelligence_settings_retry_button",
                defaultMessage: "Try again",
              })}
            </Button>
          ) : (
            "…"
          )}
        </p>
      )}
      {manual.ready && (
        <fieldset
          disabled={manual.status === "saving"}
          className="grid min-w-0 gap-3"
        >
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              add()
            }}
          >
            <Input
              aria-label={newTask}
              placeholder={newTask}
              maxLength={120}
              value={title}
              onChange={(e) => rename(e.target.value)}
            />
            <Button
              disabled={!title.trim() || manual.tasks.length >= 64}
              type="submit"
            >
              {intl.formatMessage({
                id: "license_form_add_button",
                defaultMessage: "Add",
              })}
            </Button>
          </form>
          <ol className="divide-y">
            {rows.map(({ task: t, when, at }) => (
              <li key={t.id} className="py-3">
                <details>
                  <summary className="cursor-pointer break-words">
                    <span className="mr-3 inline-block min-w-28 font-medium tabular-nums">
                      {when}
                    </span>
                    {t.title} ·{" "}
                    {intl.formatMessage(
                      {
                        id: "trackers_duration_minutes_label",
                        defaultMessage: "{minutes}m",
                      },
                      { minutes: t.duration }
                    )}
                    {t.pin !== undefined
                      ? " · " + pinned + " " + clock(t.pin)
                      : ""}
                  </summary>
                  <div className="mt-4 grid gap-3 @xl:grid-cols-2">
                    {t.kind === "manual" && (
                      <label>
                        {newTask}
                        <Input
                          value={t.title}
                          maxLength={120}
                          onChange={(e) => update(t, { title: e.target.value })}
                        />
                      </label>
                    )}
                    <label>
                      {intl.formatMessage({
                        id: "trackers_gym_minutes_label",
                        defaultMessage: "Minutes",
                      })}
                      <Input
                        type="number"
                        min={1}
                        max={720}
                        value={t.duration || ""}
                        onChange={(e) =>
                          update(t, {
                            duration: Math.min(
                              720,
                              Math.max(0, Math.trunc(Number(e.target.value)))
                            ),
                          })
                        }
                      />
                    </label>
                    <label>
                      {intl.formatMessage({
                        id: "personal_intelligence_plan_priority_label",
                        defaultMessage: "Priority (3 highest)",
                      })}
                      <Input
                        type="number"
                        min={1}
                        max={3}
                        value={t.priority}
                        onChange={(e) =>
                          update(t, {
                            priority: Math.min(
                              3,
                              Math.max(1, Math.trunc(Number(e.target.value)))
                            ),
                          })
                        }
                      />
                    </label>
                    <label>
                      {intl.formatMessage({
                        id: "personal_intelligence_plan_deadline_label",
                        defaultMessage: "Finish by",
                      })}
                      <Input
                        type="time"
                        value={
                          t.deadline === undefined ? "" : clock(t.deadline)
                        }
                        onChange={(e) =>
                          update(t, {
                            deadline: e.target.value
                              ? minutes(e.target.value) || 1440
                              : undefined,
                          })
                        }
                      />
                    </label>
                    <label>
                      {pinned}
                      <Input
                        type="time"
                        value={t.pin === undefined ? "" : clock(t.pin)}
                        onChange={(e) =>
                          update(t, {
                            pin: e.target.value
                              ? minutes(e.target.value)
                              : undefined,
                          })
                        }
                      />
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      {at !== undefined && t.pin === undefined && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => update(t, { pin: at })}
                        >
                          {pinned} · {clock(at)}
                        </Button>
                      )}
                      <label>
                        <input
                          type="checkbox"
                          checked={!!t.done}
                          onChange={(e) =>
                            update(t, { done: e.target.checked })
                          }
                        />{" "}
                        {done}
                      </label>
                      {t.kind === "manual" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            manual.change(
                              manual.tasks.filter((item) => item.id !== t.id)
                            )
                          }
                        >
                          {intl.formatMessage({
                            id: "office_support_settings_remove_button",
                            defaultMessage: "Remove",
                          })}
                        </Button>
                      )}
                    </div>
                  </div>
                </details>
                {when === unscheduled && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {intl.formatMessage({
                      id: "personal_intelligence_plan_fit_body",
                      defaultMessage:
                        "Check available time, deadline, duration and pinned conflicts.",
                    })}
                  </p>
                )}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              disabled={
                manual.status === "ready" ||
                manual.status === "saved" ||
                manual.tasks.some((t) => !t.title.trim() || !t.duration)
              }
              onClick={() => void manual.save()}
            >
              {intl.formatMessage({
                id: "personal_intelligence_plan_save_button",
                defaultMessage: "Save manual tasks",
              })}
            </Button>
            {manual.status === "saved" && (
              <span role="status">
                {intl.formatMessage({
                  id: "jobs_settings_saved_status",
                  defaultMessage: "Saved",
                })}
              </span>
            )}
            {manual.status === "conflict" && (
              <Button variant="outline" onClick={manual.reload}>
                {intl.formatMessage({
                  id: "personal_intelligence_routine_conflict_button",
                  defaultMessage: "Changed elsewhere. Discard edits and reload",
                })}
              </Button>
            )}
            {manual.status === "error" && (
              <p role="alert">
                {intl.formatMessage({
                  id: "personal_intelligence_plan_error",
                  defaultMessage: "Tasks not saved. Try again.",
                })}
              </p>
            )}
          </div>
        </fieldset>
      )}
    </section>
  )
}
