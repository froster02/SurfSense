import type { Routine } from "./routine"

export type Task = {
  id: string
  title: string
  kind: "manual" | "review" | "study" | "gym" | "expenses"
  priority: number
  duration: number
  pin?: number
  deadline?: number
  done?: boolean
}
export type Block = { task: Task; start: number; end: number }
const order = (a: Task, b: Task) =>
  (a.deadline ?? 1440) - (b.deadline ?? 1440) ||
  b.priority - a.priority ||
  (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

// Minute masks union overlapping windows. Endpoints are exclusive.
export function schedule(
  routine: Routine,
  weekday: number,
  now: number,
  tasks: Task[],
  calendar?: [number, number][] | null
) {
  // A requested check without full coverage cannot establish any free slots.
  if (calendar === null)
    return { blocks: [] as Block[], remaining: tasks.filter((t) => !t.done) }
  const masks = {
    active: new Uint8Array(1440),
    protected: new Uint8Array(1440),
    focus: new Uint8Array(1440),
    gym: new Uint8Array(1440),
  }
  for (const w of routine.windows)
    if (w.days.includes(weekday)) masks[w.kind].fill(1, w.start, w.end)
  for (const [start, end] of calendar ?? []) masks.protected.fill(1, start, end)
  const { buffer } = routine
  const busy = new Uint8Array(1440)
  const blocks: Block[] = []
  const remaining: Task[] = []
  const pending = tasks.filter((t) => !t.done).sort(order)
  const pins = pending.filter((t) => t.pin !== undefined)
  const reserve = (start: number, end: number) =>
    busy.fill(1, Math.max(0, start - buffer), end + buffer)
  function legal(t: Task, start: number) {
    const end = start + t.duration
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(t.duration) ||
      t.duration <= 0 ||
      start < now ||
      end > Math.min(t.deadline ?? 1440, 1440)
    )
      return false
    for (let i = start; i < end; i++)
      if (
        !masks.active[i] ||
        masks.protected[i] ||
        busy[i] ||
        (t.kind === "gym" && !masks.gym[i])
      )
        return false
    return true
  }
  // Conflicting pins stay visible for the owner to resolve. Keep their time reserved.
  for (const task of pins) {
    const start = task.pin!,
      end = start + task.duration
    const clash = pins.some(
      (t) =>
        t !== task &&
        t.pin! < end + buffer &&
        start < t.pin! + t.duration + buffer
    )
    if (!clash && legal(task, start)) blocks.push({ task, start, end })
    else remaining.push(task)
  }
  for (const t of pins) reserve(t.pin!, t.pin! + t.duration)
  for (const task of pending) {
    if (task.pin !== undefined) continue
    let start = -1
    for (
      let i = now;
      i + task.duration <= Math.min(task.deadline ?? 1440, 1440);
      i++
    ) {
      if (!legal(task, i)) continue
      if (start < 0) start = i
      if (task.kind !== "study" && task.kind !== "review") break
      if (!masks.focus.subarray(i, i + task.duration).includes(0)) {
        start = i
        break
      }
    }
    if (start < 0) {
      remaining.push(task)
      continue
    }
    const end = start + task.duration
    blocks.push({ task, start, end })
    reserve(start, end)
  }
  return { blocks: blocks.sort((a, b) => a.start - b.start), remaining }
}
