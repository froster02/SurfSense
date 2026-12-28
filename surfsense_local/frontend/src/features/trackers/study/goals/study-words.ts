import { fieldLabel, valueText } from "@/features/offline/device/field-text"
import type { RecordWords } from "@/features/offline/device/record-words"
import type { ShownRecord } from "@/features/offline/sync/synced-records"
import { intl } from "@/i18n/intl"

import { answerText } from "./answer-text"

function answerLabel(kind: unknown): string {
  switch (kind) {
    case "status":
      return intl.formatMessage({
        id: "trackers_study_status_label",
        defaultMessage: "Learning status",
      })
    case "rating":
      return intl.formatMessage({
        id: "trackers_study_rating_label",
        defaultMessage: "How well you know it",
      })
    case "done":
    case "closed":
      return fieldLabel("done")
    default:
      return intl.formatMessage({
        id: "trackers_study_answer_label",
        defaultMessage: "Answer",
      })
  }
}

/** Names an answer by its item, since the answer itself holds only a number. */
export function studyWords(records: ShownRecord[]): RecordWords {
  const titles = new Map(records.map(({ id, fields }) => [id, fields.title]))
  return {
    title: ({ item, title }) => valueText(title ?? titles.get(String(item))),
    label: (name, { kind }) => {
      if (["type", "item", "kind"].includes(name)) return null
      return name === "value" ? answerLabel(kind) : fieldLabel(name)
    },
    value: (value, name, { kind }) => {
      if (name !== "value") return valueText(value)
      // A tick may be kept as the time it was made.
      if (kind === "done" || kind === "closed") return valueText(Boolean(value))
      return answerText(String(kind), value ?? null) ?? valueText(value)
    },
  }
}
