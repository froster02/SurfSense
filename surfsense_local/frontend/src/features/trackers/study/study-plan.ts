import type { StudyItem, StudyTopic } from "../tracker-readings"

export type StudyFilters = {
  query: string
  /** A topic's name, or "" for all of them. */
  topic: string
  difficulty: string
  state: "all" | "pending" | "completed"
  mustDo: boolean
}

export const NO_FILTERS: StudyFilters = {
  query: "",
  topic: "",
  difficulty: "",
  state: "all",
  mustDo: false,
}

/** How the owner left the topic list. */
export type TopicView = {
  filters: StudyFilters
  /**
   * Topics opened or closed since the filters last changed. The rest are
   * closed, or open while a filter is on so that its matches are in view.
   */
  chosen: Record<string, boolean>
}
export const ALL_TOPICS: TopicView = { filters: NO_FILTERS, chosen: {} }

export type NextQuestion = { topic: string; item: StudyItem }

/**
 * The pending questions in the order to take them: must-do ones, then the rest
 * of topics already started, then everything else. Source order within each.
 */
export function nextUp(topics: StudyTopic[]): NextQuestion[] {
  const rank = (topic: StudyTopic, item: StudyItem) =>
    item.mustDo ? 0 : topic.completed > 0 ? 1 : 2
  return topics
    .flatMap((topic) =>
      topic.items
        .filter((item) => !item.completed)
        .map((item) => ({ topic: topic.name, item, rank: rank(topic, item) }))
    )
    .sort((a, b) => a.rank - b.rank)
    .map(({ topic, item }) => ({ topic, item }))
}

export function mustDoLeft(topics: StudyTopic[]): number {
  return topics
    .flatMap((topic) => topic.items)
    .filter((item) => item.mustDo && !item.completed).length
}

/** The topics' matching questions; a topic with none is left out. */
export function filterTopics(
  topics: StudyTopic[],
  { query, topic: name, difficulty, state, mustDo }: StudyFilters
): StudyTopic[] {
  const wanted = query.trim().toLowerCase()
  return topics
    .filter((topic) => !name || topic.name === name)
    .map((topic) => ({
      ...topic,
      items: topic.items.filter(
        (item) =>
          item.title.toLowerCase().includes(wanted) &&
          (!difficulty || item.difficulty === difficulty) &&
          (state === "all" || item.completed === (state === "completed")) &&
          (!mustDo || item.mustDo)
      ),
    }))
    .filter((topic) => topic.items.length > 0)
}
