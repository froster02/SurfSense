import { Button } from "@/components/ui/button"
import { Select } from "@/components/ui/select"
import { intl } from "@/i18n/intl"
import { FilterBar } from "../filter-bar"
import type { StudyTopic } from "../tracker-readings"
import { difficultyLabel, mustDoLabel } from "./difficulty"
import { NO_FILTERS, type StudyFilters } from "./study-plan"

export function StudyFilterBar({
  topics,
  filters,
  filtering,
  count,
  onChange,
}: {
  topics: StudyTopic[]
  filters: StudyFilters
  filtering: boolean
  /** The questions that match. */
  count: number
  onChange: (filters: StudyFilters) => void
}) {
  const set = (change: Partial<StudyFilters>) =>
    onChange({ ...filters, ...change })
  const difficulties = [
    ...new Set(topics.flatMap((t) => t.items.map((item) => item.difficulty))),
  ]
  return (
    <FilterBar
      label={intl.formatMessage({
        id: "trackers_study_search_label",
        defaultMessage: "Search questions",
      })}
      query={filters.query}
      onQuery={(query) => set({ query })}
      filtering={filtering}
      onClear={() => onChange(NO_FILTERS)}
      status={intl.formatMessage(
        {
          id: "trackers_study_matches_status",
          defaultMessage:
            "{count, plural, one {# question} other {# questions}}",
        },
        { count }
      )}
      className="@lg:grid-cols-2 @4xl:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]"
    >
      <Select
        aria-label={intl.formatMessage({
          id: "trackers_study_topic_label",
          defaultMessage: "Topic",
        })}
        value={filters.topic}
        onChange={(event) => set({ topic: event.target.value })}
      >
        <option value="">
          {intl.formatMessage({
            id: "trackers_study_topics_all_label",
            defaultMessage: "All topics",
          })}
        </option>
        {topics.map((topic) => (
          <option key={topic.name}>{topic.name}</option>
        ))}
      </Select>
      <Select
        aria-label={intl.formatMessage({
          id: "trackers_study_difficulty_label",
          defaultMessage: "Difficulty",
        })}
        value={filters.difficulty}
        onChange={(event) => set({ difficulty: event.target.value })}
      >
        <option value="">
          {intl.formatMessage({
            id: "trackers_study_difficulties_all_label",
            defaultMessage: "Any difficulty",
          })}
        </option>
        {difficulties.map((difficulty) => (
          <option key={difficulty} value={difficulty}>
            {difficultyLabel(difficulty)}
          </option>
        ))}
      </Select>
      <Select
        aria-label={intl.formatMessage({
          id: "trackers_study_state_label",
          defaultMessage: "Status",
        })}
        value={filters.state}
        onChange={(event) =>
          set({ state: event.target.value as StudyFilters["state"] })
        }
      >
        <option value="all">
          {intl.formatMessage({
            id: "trackers_study_states_all_label",
            defaultMessage: "Any status",
          })}
        </option>
        <option value="pending">
          {intl.formatMessage({
            id: "trackers_study_item_pending_label",
            defaultMessage: "Pending",
          })}
        </option>
        <option value="completed">
          {intl.formatMessage({
            id: "trackers_study_item_done_label",
            defaultMessage: "Completed",
          })}
        </option>
      </Select>
      <Button
        variant={filters.mustDo ? "default" : "outline"}
        className="justify-self-start"
        aria-pressed={filters.mustDo}
        onClick={() => set({ mustDo: !filters.mustDo })}
      >
        {mustDoLabel()}
      </Button>
    </FilterBar>
  )
}
