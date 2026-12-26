import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { intl } from "@/i18n/intl"
import type { StudyTopic } from "../tracker-readings"
import { difficultyLabel, mustDoLabel } from "./difficulty"
import { NO_FILTERS, type StudyFilters } from "./study-plan"

export function StudyFilterBar({
  topics,
  filters,
  filtering,
  onChange,
}: {
  topics: StudyTopic[]
  filters: StudyFilters
  filtering: boolean
  onChange: (filters: StudyFilters) => void
}) {
  const set = (change: Partial<StudyFilters>) =>
    onChange({ ...filters, ...change })
  const difficulties = [
    ...new Set(topics.flatMap((t) => t.items.map((item) => item.difficulty))),
  ]
  const search = intl.formatMessage({
    id: "trackers_study_search_label",
    defaultMessage: "Search questions",
  })
  return (
    <div
      role="search"
      className="grid gap-2 @lg:grid-cols-2 @4xl:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]"
    >
      <Input
        type="search"
        aria-label={search}
        placeholder={search}
        value={filters.query}
        onChange={(event) => set({ query: event.target.value })}
      />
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
      <div className="flex gap-1">
        <Button
          variant={filters.mustDo ? "default" : "outline"}
          aria-pressed={filters.mustDo}
          onClick={() => set({ mustDo: !filters.mustDo })}
        >
          {mustDoLabel()}
        </Button>
        {filtering ? (
          <Button variant="ghost" onClick={() => onChange(NO_FILTERS)}>
            {intl.formatMessage({
              id: "trackers_filter_clear_button",
              defaultMessage: "Clear filters",
            })}
          </Button>
        ) : null}
      </div>
    </div>
  )
}
