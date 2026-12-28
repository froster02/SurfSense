import type { Fields } from "../sync/operation"
import { fieldLabel, valueText } from "./field-text"

/** Fields and their values, whole: a cut value could hide what differs. */
export function FieldValues({ fields }: { fields: Fields }) {
  return (
    <dl className="grid gap-1">
      {Object.entries(fields).map(([name, value]) => (
        <div key={name} className="flex flex-wrap gap-x-2">
          <dt className="text-muted-foreground">{fieldLabel(name)}</dt>
          <dd className="min-w-0 break-words whitespace-pre-wrap">
            {valueText(value)}
          </dd>
        </div>
      ))}
    </dl>
  )
}
