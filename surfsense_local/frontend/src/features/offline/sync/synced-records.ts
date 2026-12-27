import type { DeviceStore } from "../device-store"
import type { Fields, LocalNote, Operation, ServerRecord } from "./operation"
import { same } from "./operation"

export const RECORD = "record:"

export type ShownRecord = {
  id: string
  version: number
  fields: Fields
  /** Has changes the server does not know yet. */
  waiting: boolean
}

export type Conflict = {
  operation: Operation
  seen: Fields
  theirs: ServerRecord
  /** The fields to decide, or null when one side deleted the record. */
  fields: string[] | null
}

export type Waiting = { operation: Operation; local: LocalNote }

export async function waitingOperations(
  store: DeviceStore
): Promise<Waiting[]> {
  return (await store.edits()).map(({ value, local }) => ({
    operation: value as Operation,
    local: local as LocalNote,
  }))
}

const absent = (id: string): ServerRecord => ({
  id,
  version: 0,
  deleted: true,
  fields: {},
})

export function conflictOf(
  { operation, local }: Waiting,
  theirs: ServerRecord
): Conflict {
  const { was, set } = operation
  const differing = Object.keys(set).filter(
    (name) => !same(theirs.fields[name], set[name])
  )
  const news = differing.filter((name) => !same(theirs.fields[name], was[name]))
  return {
    operation,
    seen: local.seen,
    theirs,
    fields:
      operation.kind === "delete" || theirs.deleted
        ? null
        : // Refused, and yet nothing in it is news: all of it is to decide.
          news.length > 0
          ? news
          : differing,
  }
}

/**
 * The records as the person left them: the server's last word with their own
 * waiting changes on top. Nothing is stored twice, so the two cannot disagree.
 */
export async function readRecords(store: DeviceStore): Promise<{
  records: ShownRecord[]
  conflicts: Conflict[]
  refused: Waiting[]
}> {
  // Edits first: one settled in between is then shown twice over, never not at all.
  const waiting = await waitingOperations(store)
  const server = await store.readAll<ServerRecord>(RECORD)
  const shown = new Map<string, ShownRecord>()
  for (const [id, { version, deleted, fields }] of server)
    if (!deleted) shown.set(id, { id, version, fields, waiting: false })
  for (const { operation, local } of waiting) {
    const { record: id, kind, set } = operation
    if (kind === "delete") shown.delete(id)
    else
      shown.set(id, {
        id,
        version: server.get(id)?.version ?? 0,
        fields: { ...(shown.get(id)?.fields ?? local.seen), ...set },
        waiting: true,
      })
  }
  return {
    records: [...shown.values()],
    conflicts: waiting
      .filter(({ local }) => local.conflict)
      .map((one) =>
        conflictOf(
          one,
          server.get(one.operation.record) ?? absent(one.operation.record)
        )
      ),
    refused: waiting.filter(({ local }) => local.refused),
  }
}
