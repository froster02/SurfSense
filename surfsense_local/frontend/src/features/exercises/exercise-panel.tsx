import { useEffect, useId, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { intl } from "@/i18n/intl"
import { Panel } from "@/features/trackers/panel"
import { askForExercises, type Exercise, type Recommended } from "./api"
import { ExerciseView } from "./exercise-view"

/** Exercises for what the person types. Nothing typed is kept. */
export function ExercisePanel({ active }: { active: boolean }) {
  const id = useId()
  const [ask, setAsk] = useState("")
  const [found, setFound] = useState<Recommended | "failed" | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const asking = useRef<AbortController>(undefined)
  useEffect(() => () => asking.current?.abort(), [])

  const suggest = async () => {
    asking.current?.abort()
    const { signal } = (asking.current = new AbortController())
    try {
      const answer = await askForExercises(ask.trim(), signal)
      if (signal.aborted) return
      setFound(answer)
      setOpen(null)
    } catch {
      if (!signal.aborted) setFound("failed")
    }
  }

  return (
    <Panel
      title={intl.formatMessage({
        id: "exercises_panel_title",
        defaultMessage: "Exercises",
      })}
    >
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (ask.trim()) void suggest()
        }}
      >
        <Field>
          <FieldLabel htmlFor={id}>
            {intl.formatMessage({
              id: "exercises_ask_label",
              defaultMessage: "What do you want to train?",
            })}
          </FieldLabel>
          <div className="flex flex-wrap gap-2">
            <Input
              id={id}
              value={ask}
              maxLength={300}
              autoComplete="off"
              className="min-w-0 flex-1 basis-60"
              aria-describedby={`${id}-hint`}
              placeholder={intl.formatMessage({
                id: "exercises_ask_placeholder",
                defaultMessage: "5 chest exercises with dumbbells",
              })}
              onChange={(event) => setAsk(event.target.value)}
            />
            <Button type="submit" disabled={!ask.trim()}>
              {intl.formatMessage({
                id: "exercises_ask_button",
                defaultMessage: "Suggest exercises",
              })}
            </Button>
          </div>
          <FieldDescription id={`${id}-hint`}>
            {intl.formatMessage({
              id: "exercises_ask_body",
              defaultMessage:
                "In English: a muscle or a movement, your equipment, and how many.",
            })}
          </FieldDescription>
        </Field>
      </form>
      <div role="status" className="grid gap-1 text-sm empty:hidden">
        {found && <Outcome found={found} />}
      </div>
      {found && found !== "failed" && found.exercises.length > 0 ? (
        <ul
          aria-label={intl.formatMessage({
            id: "exercises_results_aria",
            defaultMessage: "Suggested exercises",
          })}
          className="divide-y"
        >
          {found.exercises.map((exercise) => (
            <ExerciseRow
              key={exercise.id}
              exercise={exercise}
              // One 3D view at a time: browsers allow only a few.
              open={active && open === exercise.id}
              onToggle={() =>
                setOpen((now) => (now === exercise.id ? null : exercise.id))
              }
            />
          ))}
        </ul>
      ) : null}
      <p className="text-xs text-muted-foreground">
        {intl.formatMessage({
          id: "exercises_source_body",
          defaultMessage:
            "Exercises and 3D figures by cihataykas, MIT License. How hard a muscle works is an estimate. This is not medical advice.",
        })}
      </p>
    </Panel>
  )
}

function Outcome({ found }: { found: Recommended | "failed" }) {
  if (found === "failed")
    return (
      <p>
        {intl.formatMessage({
          id: "exercises_ask_error",
          defaultMessage: "The suggestions could not be loaded. Try again.",
        })}
      </p>
    )
  if (found.injury)
    return (
      <p>
        {intl.formatMessage({
          id: "exercises_injury_body",
          defaultMessage:
            "This list cannot judge pain or an injury. Ask a doctor or a physiotherapist which movements are safe for you.",
        })}
      </p>
    )
  const count = found.exercises.length
  return (
    <>
      <p>
        {count > 0
          ? intl.formatMessage(
              {
                id: "exercises_results_status",
                defaultMessage:
                  "{count, plural, one {# exercise} other {# exercises}}",
              },
              { count }
            )
          : intl.formatMessage({
              id: "exercises_results_empty",
              defaultMessage:
                "No exercise fits. Name a muscle, a movement or other equipment.",
            })}
      </p>
      {found.unused.length > 0 ? (
        <p className="text-muted-foreground">
          {intl.formatMessage(
            {
              id: "exercises_unused_body",
              defaultMessage: "Not understood: {words}",
            },
            { words: intl.formatList(found.unused, { type: "unit" }) }
          )}
        </p>
      ) : null}
    </>
  )
}

function ExerciseRow({
  exercise,
  open,
  onToggle,
}: {
  exercise: Exercise
  open: boolean
  onToggle: () => void
}) {
  const id = useId()
  return (
    <li className="grid gap-3 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-52" lang="en">
          <h3 id={id} className="text-sm font-medium">
            {exercise.name}
          </h3>
          <p className="text-sm text-muted-foreground">
            {exercise.muscles.map((muscle) => muscle.name).join(", ")}
          </p>
          {exercise.equipment.length > 0 ? (
            <p className="text-sm text-muted-foreground first-letter:uppercase">
              {exercise.equipment.join(", ")}
            </p>
          ) : null}
        </div>
        <Button
          variant="outline"
          size="sm"
          aria-expanded={open}
          aria-describedby={id}
          onClick={onToggle}
        >
          {open
            ? intl.formatMessage({
                id: "exercises_view_close_button",
                defaultMessage: "Close 3D",
              })
            : intl.formatMessage({
                id: "exercises_view_open_button",
                defaultMessage: "Show in 3D",
              })}
        </Button>
      </div>
      {open ? <ExerciseView exercise={exercise} /> : null}
    </li>
  )
}
