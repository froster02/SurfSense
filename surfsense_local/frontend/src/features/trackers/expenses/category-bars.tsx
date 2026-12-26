import { intl } from "@/i18n/intl"
import { BarRows } from "../charts/bar-rows"
import { Amount } from "./amount"
import type { CategoryShare } from "./spending"

/** Categories under the source's own names, largest first. */
export function CategoryBars({
  shares,
  hidden,
}: {
  shares: CategoryShare[]
  hidden: boolean
}) {
  return (
    <BarRows
      label={intl.formatMessage({
        id: "trackers_expenses_categories_title",
        defaultMessage: "By category",
      })}
      fill="bg-tracker-expenses"
      rows={shares.map(({ label, paise, share }) => ({
        key: label,
        label,
        value: (
          <>
            <Amount paise={paise} hidden={hidden} />{" "}
            <span className="text-muted-foreground">
              {/* A small category is never rounded down to nothing. */}
              {paise > 0 && share < 0.01
                ? "<" + intl.formatNumber(0.01, { style: "percent" })
                : intl.formatNumber(share, { style: "percent" })}
            </span>
          </>
        ),
        size: paise,
      }))}
    />
  )
}
