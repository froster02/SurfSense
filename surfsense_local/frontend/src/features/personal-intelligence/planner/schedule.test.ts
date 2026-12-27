import { it, expect } from "vitest"
import { schedule, type Task } from "./schedule"
import type { Routine } from "./routine"

const routine: Routine = {
  revision: "v",
  sleep: null,
  duration: 30,
  buffer: 5,
  windows: [
    { kind: "active", days: [1], start: 540, end: 780 },
    { kind: "protected", days: [1], start: 600, end: 630 },
    { kind: "protected", days: [1], start: 620, end: 650 },
    { kind: "focus", days: [1], start: 660, end: 720 },
    { kind: "gym", days: [1], start: 720, end: 780 },
  ],
}
const task = (id: string, extra: Partial<Task> = {}): Task => ({
  id,
  title: id,
  duration: 30,
  priority: 1,
  kind: "manual",
  ...extra,
})
const plan = (tasks: Task[]) => schedule(routine, 1, 539, tasks)
it("reserves pins, honours deadlines and prefers focus and gym windows", () => {
  const tasks = [
    task("exercise", { kind: "gym" }),
    task("study", { kind: "study" }),
    task("urgent", { deadline: 580 }),
    task("pin", { pin: 695 }),
  ]
  const result = plan(tasks)
  expect(result.blocks.map((b) => [b.task.id, b.start])).toEqual([
    ["urgent", 540],
    ["study", 660],
    ["pin", 695],
    ["exercise", 730],
  ])
  expect(plan([...tasks].reverse())).toEqual(result)
})
it("never moves conflicting pins or hides unfinished tasks", () => {
  const result = plan([
    task("a", { pin: 550 }),
    task("b", { pin: 565 }),
    task("c", { pin: 630 }),
    task("d", { duration: 300 }),
  ])
  expect(result.blocks).toEqual([])
  expect(result.remaining.map((t) => t.id).sort()).toEqual(["a", "b", "c", "d"])
})
it("never schedules before now or outside a selected weekday", () => {
  expect(schedule(routine, 1, 570, [task("a")]).blocks[0].start).toBe(570)
  expect(schedule(routine, 2, 0, [task("a")]).remaining).toHaveLength(1)
})
it("orders deadlines then priorities and never shortens work silently", () => {
  const result = plan([
    task("low"),
    task("high", { priority: 3 }),
    task("deadline", { deadline: 590 }),
    task("long", { duration: 120 }),
  ])
  expect(result.blocks.map((b) => b.task.id)).toEqual([
    "deadline",
    "high",
    "low",
  ])
  expect(result.remaining[0].id).toBe("long")
})
it("leaves gym out if the selected day has no training time", () => {
  expect(
    schedule({ ...routine, windows: routine.windows.slice(0, 2) }, 1, 0, [
      task("x", { kind: "gym" }),
    ]).remaining
  ).toHaveLength(1)
})

it("preserves every unfinished task, windows, pins and buffers across 250 mixed days", () => {
  let seed = 314159
  function pick(n: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed % n
  }
  for (let day = 0; day < 250; day++) {
    const tasks = Array.from({ length: 12 }, (_, id) =>
      task(String(id), {
        kind: pick(4) === 0 ? "gym" : "manual",
        priority: 1 + pick(3),
        duration: 1 + pick(55),
        deadline: pick(3) === 0 ? 570 + pick(210) : undefined,
        pin: pick(3) === 0 ? 540 + pick(240) : undefined,
        done: pick(8) === 0,
      })
    )
    const now = 510 + pick(120)
    const { blocks, remaining } = schedule(routine, 1, now, tasks)
    expect(
      [...blocks.map((b) => b.task.id), ...remaining.map((t) => t.id)].sort()
    ).toEqual(
      tasks
        .filter((t) => !t.done)
        .map((t) => t.id)
        .sort()
    )
    for (const [i, b] of blocks.entries()) {
      expect(b.start).toBeGreaterThanOrEqual(
        Math.max(now, 540, i ? blocks[i - 1].end + routine.buffer : 0)
      )
      expect(b.end).toBeLessThanOrEqual(Math.min(780, b.task.deadline ?? 1440))
      expect(b.end - b.start).toBe(b.task.duration)
      expect(b.end <= 600 || b.start >= 650).toBe(true)
      if (b.task.kind === "gym") expect(b.start).toBeGreaterThanOrEqual(720)
      if (b.task.pin !== undefined) expect(b.start).toBe(b.task.pin)
    }
  }
})
