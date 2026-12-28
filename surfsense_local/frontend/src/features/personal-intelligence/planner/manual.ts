import { useState, useEffect } from "react"
import { requestJson, ApiError } from "@/lib/api"
import type { Task } from "./schedule"

type List = { revision: string | null; day: string; tasks: Task[] }
const path = "/trackers/intelligence/tasks"

export function useManual(day: string) {
  const [list, set] = useState<List>()
  const [status, mark] = useState<
    "loading" | "ready" | "dirty" | "saving" | "saved" | "error" | "conflict"
  >("loading")
  const [version, load] = useState(0)
  useEffect(() => {
    const request = new AbortController()
    requestJson<List>(path, { cache: "no-store", signal: request.signal }).then(
      (data) => {
        if (request.signal.aborted) return
        if (data.day !== day) {
          mark("error")
          return
        }
        set({
          ...data,
          tasks: data.tasks.map((t) => ({
            ...t,
            deadline: t.deadline ?? undefined,
            pin: t.pin ?? undefined,
          })),
        })
        mark("ready")
      },
      () => {
        if (!request.signal.aborted) mark("error")
      }
    )
    return () => request.abort()
  }, [day, version])
  function change(tasks: Task[]) {
    if (!list) return
    set({ ...list, tasks })
    mark("dirty")
  }
  async function save() {
    if (!list || list.day !== day) return
    mark("saving")
    try {
      const result = await requestJson<List>(path, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(list),
      })
      set({ ...list, revision: result.revision })
      mark("saved")
    } catch (error) {
      mark(
        error instanceof ApiError && error.status === 409 ? "conflict" : "error"
      )
    }
  }
  return {
    tasks: list?.tasks ?? [],
    ready: !!list,
    status,
    change,
    save,
    reload: () => {
      set(undefined)
      mark("loading")
      load((n) => n + 1)
    },
  }
}
