import { useMemo, useState } from "react"

import { Select } from "@/components/ui/select"
import { useSpace, type Look } from "@/features/offline/device/use-space"
import {
  readRecords,
  type ShownRecord,
} from "@/features/offline/sync/synced-records"
import { intl } from "@/i18n/intl"

import { Panel } from "../../panel"
import { GoalTopics } from "./goal-topics"
import { goalsOf } from "./goals-of"

const STUDY: Look<{ records: ShownRecord[] }> = {
  space: "study",
  nothing: { records: [] },
  read: async (store) => ({ records: (await readRecords(store)).records }),
}

/**
 * The Study goals this device keeps, one at a time. It only reads: it neither
 * opens the copy nor fetches a record, and shows nothing where there is none.
 */
export function StudyGoals({ active }: { active: boolean }) {
  const { copy, away } = useSpace(STUDY)
  const [chosen, setChosen] = useState("")
  const records = copy?.records
  const goals = useMemo(() => goalsOf(records ?? []), [records])
  const goal = goals.find(({ id }) => id === chosen) ?? goals.at(0)
  if (!goal) return null
  return (
    // Hidden, not unmounted, so the place in the list survives a look elsewhere.
    <div hidden={away || !active}>
      <Panel
        title={intl.formatMessage({
          id: "trackers_study_goals_title",
          defaultMessage: "Goals on this device",
        })}
      >
        <Select
          aria-label={intl.formatMessage({
            id: "trackers_study_goal_label",
            defaultMessage: "Goal",
          })}
          value={goal.id}
          onChange={(event) => setChosen(event.target.value)}
        >
          {goals.map(({ id, title, archived }) => (
            <option key={id} value={id}>
              {archived
                ? intl.formatMessage(
                    {
                      id: "trackers_study_goal_archived_label",
                      defaultMessage: "{title} (archived)",
                    },
                    { title }
                  )
                : title}
            </option>
          ))}
        </Select>
        <GoalTopics key={goal.id} topics={goal.topics} />
        <p className="text-xs text-muted-foreground">
          {intl.formatMessage({
            id: "trackers_study_goals_body",
            defaultMessage:
              "A copy to look at. Study Sprint keeps your progress.",
          })}
        </p>
      </Panel>
    </div>
  )
}
