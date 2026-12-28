import { intl } from "@/i18n/intl"
import type { Fields, Json } from "../sync/operation"

/** A field's name in words. A record type that syncs adds its own here. */
export function fieldLabel(name: string): string {
  if (name === "text")
    return intl.formatMessage({
      id: "offline_field_text_label",
      defaultMessage: "Text",
    })
  if (name === "done")
    return intl.formatMessage({
      id: "offline_field_done_label",
      defaultMessage: "Done",
    })
  return name
}

export function valueText(value: Json | undefined): string {
  if (value === undefined || value === null || value === "")
    return intl.formatMessage({
      id: "offline_value_empty_label",
      defaultMessage: "Empty",
    })
  if (value === true)
    return intl.formatMessage({
      id: "offline_value_yes_label",
      defaultMessage: "Yes",
    })
  if (value === false)
    return intl.formatMessage({
      id: "offline_value_no_label",
      defaultMessage: "No",
    })
  if (typeof value === "number") return intl.formatNumber(value)
  return typeof value === "string" ? value : JSON.stringify(value)
}

export const deletedText = () =>
  intl.formatMessage({
    id: "offline_value_deleted_label",
    defaultMessage: "Deleted",
  })

/** What to call a record: its text, or what it is when that is empty. */
export function recordTitle(...from: (Fields | undefined)[]): string {
  const named = from.find((fields) => fields?.text)?.text
  return named
    ? valueText(named)
    : intl.formatMessage({
        id: "offline_record_untitled_label",
        defaultMessage: "Untitled record",
      })
}
