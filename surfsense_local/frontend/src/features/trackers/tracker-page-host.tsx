import { useState } from "react"
import { TrackerPage } from "./tracker-page"
import type { TrackerView } from "./tracker-sources"

/** For tests: the page as the dashboard holds it, so its own links work. */
export function Trackers({ start }: { start: TrackerView }) {
  const [view, setView] = useState(start)
  return <TrackerPage view={view} active onSelect={setView} onBack={() => {}} />
}
