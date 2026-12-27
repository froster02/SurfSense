/** Whether every word of the search is in the text, in any order. */
export function matchesSearch(text: string, query: string): boolean {
  const within = text.toLowerCase()
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => within.includes(word))
}
