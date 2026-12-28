import type { Space } from "../device-database"
import { SignedOutError } from "../device-key"
import type { Sealed } from "../sealing"
import type { ServerRecord } from "./operation"

const TIMEOUT_MS = 10_000

export type Changes = {
  owner: number
  history: string
  records: ServerRecord[]
  after: number
  more: boolean
}
export type Decided = {
  id: string
  outcome: "applied" | "conflict"
  record: ServerRecord
}

/** The server does not take this operation, now or later. */
export class RefusedOperationError extends Error {}
/** The store is not the one this device has been reading. */
export class OtherHistoryError extends Error {}

const base64 = (bytes: Uint8Array) => {
  let text = ""
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text)
}

async function answerOf(
  space: Space,
  path: string,
  init?: RequestInit
): Promise<unknown> {
  const response = await fetch(`/api/sync/${space}/${path}`, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (response.ok) return response.json()
  // 401 is the sign-in's, 403 this server's own: not this owner, or not this device.
  if (response.status === 401 || response.status === 403)
    throw new SignedOutError()
  if (response.status === 412) throw new OtherHistoryError()
  if ([409, 413, 422].includes(response.status))
    throw new RefusedOperationError()
  throw new Error(`sync: ${response.status}`)
}

const isRecord = (value: unknown): value is ServerRecord => {
  const record = value as ServerRecord | null
  return (
    typeof record?.id === "string" &&
    Number.isSafeInteger(record.version) &&
    typeof record.deleted === "boolean" &&
    typeof record.fields === "object" &&
    record.fields !== null
  )
}

export async function askChanges(
  space: Space,
  after: number,
  history: string | null
): Promise<Changes> {
  const query = new URLSearchParams({ after: String(after) })
  if (history) query.set("history", history)
  const given = (await answerOf(space, `records?${query}`)) as Changes | null
  // Anything in front of SurfSense may answer 200 with a page of its own.
  if (
    typeof given?.history !== "string" ||
    !Number.isSafeInteger(given.after) ||
    typeof given.more !== "boolean" ||
    !Array.isArray(given.records) ||
    !given.records.every(isRecord)
  )
    throw new Error("sync: not in the agreed form")
  return given
}

/** Sends the bytes the device keeps, which only its own key can have made. */
export async function sendOperation(
  space: Space,
  who: { owner: number; device: string },
  { id, sealed }: { id: string; sealed: Sealed },
  history: string
): Promise<Decided> {
  const given = (await answerOf(space, "operations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...who,
      id,
      iv: base64(sealed.iv),
      data: base64(new Uint8Array(sealed.data)),
      history,
    }),
  })) as Decided | null
  // Only an answer about this very operation may end it.
  if (
    given?.id !== id ||
    !["applied", "conflict"].includes(given.outcome) ||
    !isRecord(given.record)
  )
    throw new Error("sync: not in the agreed form")
  return given
}
