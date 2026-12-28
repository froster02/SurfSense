import { use, useId, useRef, useState, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { intl } from "@/i18n/intl"

import type { Side } from "../sync/change-record"
import type { Conflict } from "../sync/synced-records"
import { deletedText, fieldLabel } from "./field-text"
import { FieldValues } from "./field-values"
import { RecordWordsContext, type RecordWords } from "./record-words"

export type Decision = Side | Record<string, Side>

type Question = {
  name: string
  label: string
  mine: ReactNode
  theirs: ReactNode
}

// Not a field: the choice between a record and its deletion.
const WHOLE = ""

function questionsOf(
  { operation, seen, theirs, fields }: Conflict,
  words: RecordWords
) {
  const mine = { ...seen, ...operation.set }
  if (fields)
    return fields.map((name): Question => ({
      name,
      label: words.label(name, mine) ?? fieldLabel(name),
      mine: words.value(operation.set[name], name, mine),
      theirs: words.value(theirs.fields[name], name, mine),
    }))
  return [
    {
      name: WHOLE,
      label: intl.formatMessage({
        id: "offline_conflict_record_label",
        defaultMessage: "Record",
      }),
      mine:
        operation.kind === "delete" ? (
          deletedText()
        ) : (
          <FieldValues fields={mine} />
        ),
      theirs: theirs.deleted ? (
        deletedText()
      ) : (
        <FieldValues fields={theirs.fields} />
      ),
    },
  ]
}

/** One record two devices changed: both values side by side, nothing picked for the person. */
export function ConflictReview({
  conflict,
  busy,
  onDecide,
}: {
  conflict: Conflict
  busy: boolean
  onDecide: (decision: Decision) => void
}) {
  const [sides, setSides] = useState<Record<string, Side>>({})
  const [missing, setMissing] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const id = useId()
  const words = use(RecordWordsContext)
  const questions = questionsOf(conflict, words)
  const open = questions.filter(({ name }) => !sides[name])

  const decide = () => {
    setMissing(open.length > 0)
    if (open.length > 0)
      form.current
        ?.querySelector<HTMLElement>("[data-undecided] [role=radio]")
        ?.focus()
    else onDecide(conflict.fields ? sides : sides[WHOLE])
  }

  return (
    <form
      ref={form}
      aria-labelledby={`${id}-title`}
      className="grid gap-4 rounded-lg border p-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!busy) decide()
      }}
    >
      <h5
        id={`${id}-title`}
        className="line-clamp-2 text-sm font-medium break-words"
      >
        {words.title({
          ...conflict.operation.set,
          ...conflict.seen,
          ...conflict.theirs.fields,
        })}
      </h5>
      {questions.map(({ name, label, mine, theirs }, at) => {
        const named = `${id}-${at}-label`
        const undecided = missing && !sides[name]
        return (
          <div
            key={name}
            data-undecided={sides[name] ? undefined : ""}
            className="grid gap-2"
          >
            <p id={named} className="text-sm text-muted-foreground">
              {label}
            </p>
            <RadioGroup
              value={sides[name] ?? ""}
              onValueChange={(side) =>
                setSides((now) => ({ ...now, [name]: side as Side }))
              }
              aria-labelledby={named}
              aria-describedby={undecided ? `${id}-missing` : undefined}
              aria-invalid={undecided || undefined}
              className="@lg:grid-cols-2"
            >
              <SideOption
                id={`${id}-${at}-mine`}
                side="mine"
                label={intl.formatMessage({
                  id: "offline_conflict_mine_label",
                  defaultMessage: "This device",
                })}
                value={mine}
              />
              <SideOption
                id={`${id}-${at}-theirs`}
                side="theirs"
                label={intl.formatMessage({
                  id: "offline_conflict_theirs_label",
                  defaultMessage: "SurfSense",
                })}
                value={theirs}
              />
            </RadioGroup>
          </div>
        )
      })}
      {missing && open.length > 0 ? (
        <p
          id={`${id}-missing`}
          role="alert"
          className="text-sm text-destructive"
        >
          {intl.formatMessage({
            id: "offline_conflict_missing_error",
            defaultMessage: "Choose which value to keep.",
          })}
        </p>
      ) : null}
      <Button type="submit" className="w-fit" aria-disabled={busy || undefined}>
        {intl.formatMessage({
          id: "offline_conflict_save_button",
          defaultMessage: "Keep selected",
        })}
      </Button>
    </form>
  )
}

function SideOption({
  id,
  side,
  label,
  value,
}: {
  id: string
  side: Side
  label: string
  value: ReactNode
}) {
  return (
    <label
      htmlFor={id}
      className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-sm has-data-checked:border-primary"
    >
      <RadioGroupItem id={id} value={side} className="mt-0.5" />
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="font-medium">{label}</span>
        <span className="min-w-0 break-words whitespace-pre-wrap">{value}</span>
      </span>
    </label>
  )
}
