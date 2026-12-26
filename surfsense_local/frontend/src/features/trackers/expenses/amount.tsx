import { Button } from "@/components/ui/button"
import { ViewIcon, ViewOffIcon } from "@/components/ui/icons"
import { intl } from "@/i18n/intl"
import { amountText } from "./amount-text"
import { formatPaise } from "./money"

/** Every rupee on screen goes through here, so hiding leaves none behind. */
export function Amount({ paise, hidden }: { paise: number; hidden: boolean }) {
  if (!hidden) return formatPaise(paise)
  return (
    <span>
      <span aria-hidden>₹••••</span>
      <span className="sr-only">{amountText(paise, hidden)}</span>
    </span>
  )
}

export function AmountsToggle({
  hidden,
  onToggle,
}: {
  hidden: boolean
  onToggle: () => void
}) {
  const Icon = hidden ? ViewIcon : ViewOffIcon
  return (
    <Button variant="outline" size="sm" onClick={onToggle}>
      <Icon data-icon="inline-start" />
      {hidden
        ? intl.formatMessage({
            id: "trackers_expenses_show_button",
            defaultMessage: "Show amounts",
          })
        : intl.formatMessage({
            id: "trackers_expenses_hide_button",
            defaultMessage: "Hide amounts",
          })}
    </Button>
  )
}
