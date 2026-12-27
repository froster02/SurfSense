import { requestJson, requestVoid } from "@/lib/api"

export type Sex = "male" | "female"

/** Names come from the catalogue, in English. */
export type Exercise = {
  id: string
  name: string
  muscles: { name: string; share: number }[]
  mistakes: { id: string; label: string; region: string }[]
  equipment: string[]
}

export type Recommended = {
  exercises: Exercise[]
  injury: boolean
  unused: string[]
}

const post = (body: unknown, signal?: AbortSignal): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
  signal,
})

export const askForExercises = (ask: string, signal: AbortSignal) =>
  requestJson<Recommended>("/exercises/recommendations", post({ ask }, signal))

/** Downloads what is missing to show it, after asking the person once. */
export const prepareClip = (id: string, sex: Sex, signal: AbortSignal) =>
  requestVoid(`/exercises/${id}/clip`, post({ sex }, signal))

export const FILES = "/exercises/files"
/** Where the 3D files come from, as the backend's clips.py has it. */
export const FILES_HOST = "raw.githubusercontent.com"
