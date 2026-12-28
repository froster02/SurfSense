import { useId, useMemo, useRef, useState } from "react"

import { Select } from "@/components/ui/select"
import { CopySync } from "@/features/offline/device/copy-sync"
import {
  problemText,
  waitingText,
} from "@/features/offline/device/outcome-text"
import { RecordWordsContext } from "@/features/offline/device/record-words"
import { useSpace, type Look } from "@/features/offline/device/use-space"
import {
  readRecords,
  type Conflict,
  type ShownRecord,
  type Waiting,
} from "@/features/offline/sync/synced-records"
import { intl } from "@/i18n/intl"

import { Panel } from "../../panel"
import { answerItem } from "./answer-item"
import { GoalTopics } from "./goal-topics"
import { goalsOf } from "./goals-of"
import type { OnAnswer } from "./item-mark"
import { studyWords } from "./study-words"

const STUDY: Look<{
  records: ShownRecord[]
  conflicts: Conflict[]
  refused: Waiting[]
}> = {
  space: "study",
  nothing: { records: [], conflicts: [], refused: [] },
  read: readRecords,
}

/**
 * The Study goals this device keeps, one at a time. An answer is kept
 * here and sent by a sync. It never opens a copy, and shows nothing without one.
 */
export function StudyGoals({ active }: { active: boolean }) {
  const { copy, away, act } = useSpace(STUDY)
  const [problem, setProblem] = useState("")
  const heading = useRef<HTMLHeadingElement>(null)
  const id = useId()
  const [chosen, setChosen] = useState("")
  const records = copy?.records
  const goals = useMemo(() => goalsOf(records ?? []), [records])
  const words = useMemo(() => studyWords(records ?? []), [records])
  const goal = goals.find(({ id }) => id === chosen) ?? goals.at(0)
  if (!copy || !goal) return null
  const answer: OnAnswer = (item, kind, value) =>
    void act((store) =>
      answerItem(store, copy.records, item, kind, value)
    ).then(
      () => setProblem(""),
      (error: unknown) => setProblem(problemText(error))
    )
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
        <p role="alert" className="text-sm text-destructive empty:hidden">
          {problem}
        </p>
        <GoalTopics key={goal.id} topics={goal.topics} onAnswer={answer} />
        <p className="text-xs text-muted-foreground">
          {intl.formatMessage({
            id: "trackers_study_goals_body",
            defaultMessage:
              "What you mark here is saved in SurfSense, not in Study Sprint.",
          })}
        </p>
        <section aria-labelledby={id} className="grid gap-2">
          <h3
            id={id}
            ref={heading}
            tabIndex={-1}
            className="text-sm font-medium outline-none"
          >
            {intl.formatMessage({
              id: "trackers_study_changes_title",
              defaultMessage: "Changes on this device",
            })}
          </h3>
          {copy.waiting > 0 ? (
            <p className="text-sm text-muted-foreground">
              {waitingText(copy.waiting)}
            </p>
          ) : null}
          <RecordWordsContext value={words}>
            <CopySync copy={copy} away={away} act={act} heading={heading} />
          </RecordWordsContext>
        </section>
      </Panel>
    </div>
  )
}
