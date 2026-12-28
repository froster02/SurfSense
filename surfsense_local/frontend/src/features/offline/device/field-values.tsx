import { use } from "react"

import type { Fields } from "../sync/operation"
import { RecordWordsContext } from "./record-words"

/** Fields and their values, whole: a cut value could hide what differs. */
export function FieldValues({
  fields,
  of = {},
}: {
  fields: Fields
  /** The rest of the record, when `fields` are not all of it. */
  of?: Fields
}) {
  const words = use(RecordWordsContext)
  const record = { ...of, ...fields }
  const named = Object.entries(fields).flatMap(([name, value]) => {
    const label = words.label(name, record)
    return label === null ? [] : [{ name, label, value }]
  })
  return (
    <dl className="grid gap-1">
      {named.map(({ name, label, value }) => (
        <div key={name} className="flex flex-wrap gap-x-2">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 break-words whitespace-pre-wrap">
            {words.value(value, name, record)}
          </dd>
        </div>
      ))}
    </dl>
  )
}
