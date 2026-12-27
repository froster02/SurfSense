import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { intl } from "@/i18n/intl"
import { FILES, FILES_HOST, prepareClip, type Exercise, type Sex } from "./api"
import type { ExercisePlayer } from "./player"

const SEXES: Sex[] = ["male", "female"]

/** One exercise as a figure that moves and can be turned. */
export function ExerciseView({ exercise }: { exercise: Exercise }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const player = useRef<ExercisePlayer>(undefined)
  const [sex, setSex] = useState<Sex>("male")
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading")
  const [playing, setPlaying] = useState(true)
  const [mistake, setMistake] = useState<string | null>(null)

  useEffect(() => {
    const closed = new AbortController()
    let made: ExercisePlayer | undefined
    const show = async () => {
      await prepareClip(exercise.id, sex, closed.signal)
      // Its 3D library is large, and most visits never open one.
      const { ExercisePlayer } = await import("./player")
      if (closed.signal.aborted || !canvas.current) return
      made = new ExercisePlayer(canvas.current, { data: FILES })
      const shares = exercise.muscles.map((muscle) => muscle.share)
      if (!(await made.load(exercise.id, sex, shares))) return
      player.current = made
      setState("ready")
    }
    show().catch(() => {
      if (!closed.signal.aborted) setState("failed")
    })
    return () => {
      closed.abort()
      player.current = undefined
      made?.dispose()
    }
  }, [exercise, sex, attempt])

  const again = (change: () => void) => {
    setState("loading")
    setPlaying(true)
    setMistake(null)
    change()
  }
  const ready = state === "ready"

  return (
    <div className="grid gap-3">
      <div className="relative h-80 overflow-hidden rounded-lg border bg-muted/40">
        <canvas
          // A canvas keeps the 3D context of the player that was disposed.
          key={`${sex}-${attempt}`}
          ref={canvas}
          role="img"
          aria-label={intl.formatMessage(
            {
              id: "exercises_view_aria",
              defaultMessage: "{name} in 3D. Drag to turn it.",
            },
            { name: exercise.name }
          )}
          className="size-full touch-pan-y"
        />
        {ready ? null : (
          <div
            role="status"
            className="absolute inset-0 grid place-content-center justify-items-center gap-3 p-4 text-center text-sm"
          >
            {state === "loading" ? (
              intl.formatMessage({
                id: "exercises_view_loading_status",
                defaultMessage: "Loading the 3D view…",
              })
            ) : (
              <>
                <p>
                  {intl.formatMessage(
                    {
                      id: "exercises_view_error",
                      defaultMessage:
                        "The 3D view could not be loaded. The first time, it needs a connection to {host}.",
                    },
                    { host: FILES_HOST }
                  )}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => again(() => setAttempt((n) => n + 1))}
                >
                  {intl.formatMessage({
                    id: "exercises_view_retry_button",
                    defaultMessage: "Try again",
                  })}
                </Button>
              </>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={!ready}
          onClick={() => {
            if (playing) player.current?.pause()
            else player.current?.play()
            setPlaying(!playing)
          }}
        >
          {playing
            ? intl.formatMessage({
                id: "exercises_view_pause_button",
                defaultMessage: "Pause",
              })
            : intl.formatMessage({
                id: "exercises_view_play_button",
                defaultMessage: "Play",
              })}
        </Button>
        {SEXES.map((one) => (
          <Button
            key={one}
            size="sm"
            variant={sex === one ? "secondary" : "ghost"}
            aria-pressed={sex === one}
            onClick={() => sex !== one && again(() => setSex(one))}
          >
            {one === "male"
              ? intl.formatMessage({
                  id: "exercises_view_male_button",
                  defaultMessage: "Male figure",
                })
              : intl.formatMessage({
                  id: "exercises_view_female_button",
                  defaultMessage: "Female figure",
                })}
          </Button>
        ))}
      </div>
      {exercise.mistakes.length > 0 ? (
        <div
          role="group"
          aria-label={intl.formatMessage({
            id: "exercises_view_mistakes_aria",
            defaultMessage: "Common mistakes",
          })}
          className="flex flex-wrap items-center gap-2 text-sm"
        >
          <span aria-hidden>
            {intl.formatMessage({
              id: "exercises_view_mistakes_label",
              defaultMessage: "Common mistakes:",
            })}
          </span>
          {exercise.mistakes.map((one) => (
            <Button
              key={one.id}
              lang="en"
              size="sm"
              variant={mistake === one.id ? "secondary" : "outline"}
              aria-pressed={mistake === one.id}
              disabled={!ready}
              onClick={() => {
                const next = mistake === one.id ? null : one
                player.current?.compare(next)
                setMistake(next?.id ?? null)
              }}
            >
              {one.label}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
