import { createContext } from "react"

import type { Fields, Json } from "../sync/operation"
import { fieldLabel, recordTitle, valueText } from "./field-text"

/** How the records of one space are named where a change needs a decision. */
export type RecordWords = {
  title: (fields: Fields) => string
  /** Null for a field that says nothing to a person. */
  label: (name: string, record: Fields) => string | null
  value: (value: Json | undefined, name: string, record: Fields) => string
}

export const RecordWordsContext = createContext<RecordWords>({
  title: recordTitle,
  label: fieldLabel,
  value: valueText,
})
