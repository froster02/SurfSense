import { useId } from "react"

import { Select } from "@/components/ui/select"
import { intl } from "@/i18n/intl"

import { answerText } from "./answer-text"
import type { GoalItem } from "./goals-of"
import type { OnAnswer } from "./item-mark"

export function ItemRating({
  item,
  onAnswer,
}: {
  item: GoalItem
  onAnswer: OnAnswer
}) {
  const id = useId()
  return (
    <div className="grid w-fit gap-1">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {intl.formatMessage({
          id: "trackers_study_rating_label",
          defaultMessage: "How well you know it",
        })}
      </label>
      <Select
        id={id}
        value={String(item.answers.rating ?? "")}
        onChange={(event) =>
          onAnswer(item.id, "rating", Number(event.target.value) || null)
        }
      >
        <option value="">
          {intl.formatMessage({
            id: "trackers_study_rating_none_label",
            defaultMessage: "Not rated",
          })}
        </option>
        {[1, 2, 3].map((rating) => (
          <option key={rating} value={rating}>
            {answerText("rating", rating)}
          </option>
        ))}
      </Select>
    </div>
  )
}
