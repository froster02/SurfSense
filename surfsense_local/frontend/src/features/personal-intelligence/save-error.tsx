import { intl } from "@/i18n/intl"

export function SaveError() {
  return (
    <p role="alert" className="mt-2 text-sm text-destructive">
      {intl.formatMessage({
        id: "personal_intelligence_settings_save_error",
        defaultMessage:
          "This change was not saved. Check the switch and try again.",
      })}
    </p>
  )
}
