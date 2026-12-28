import type { DeviceStore, Edit } from "../device-store"
import {
  same,
  type Fields,
  type LocalNote,
  type Operation,
  type ServerRecord,
} from "./operation"
import { RECORD } from "./synced-records"

/**
 * This device may hold the only copy of what was changed after the backup. Such
 * a record is one the server has in an earlier version, or in the same version
 * with other content. Where the server is further on, its word counts.
 */
const onlyHere = (mine: ServerRecord, theirs?: ServerRecord): boolean => {
  const differs =
    mine.deleted !== (theirs?.deleted ?? true) ||
    !same(mine.fields, theirs?.fields ?? {})
  return differs && mine.version >= (theirs?.version ?? 0)
}

/** The record as the person left it here, as one question for them. */
function question(
  mine: ServerRecord,
  waiting: Operation[],
  theirs?: ServerRecord
): Edit {
  let { deleted, fields } = mine
  for (const { kind, set } of waiting) {
    deleted = kind === "delete"
    fields = deleted ? fields : { ...fields, ...set }
  }
  // A field only the server has is a difference too.
  const names = Object.keys({ ...theirs?.fields, ...fields })
  const all: Fields = Object.fromEntries(
    names.map((name) => [name, fields[name] ?? null])
  )
  const id = crypto.randomUUID()
  const operation: Operation = {
    id,
    record: mine.id,
    kind: deleted ? "delete" : "edit",
    base: mine.version,
    // They saw their own values: whatever the server has instead is news.
    was: deleted ? fields : all,
    set: deleted ? {} : all,
  }
  const local: LocalNote = { seen: fields, conflict: true }
  return { id, value: operation, local }
}

/** Takes the restored records in place of this device's, all in one write. */
export async function takeRecovered(
  store: DeviceStore,
  records: Map<string, ServerRecord>,
  place: Record<string, unknown>
): Promise<void> {
  const taken = Object.fromEntries(
    [...records].map(([id, record]) => [RECORD + id, record])
  )
  let kept = false
  // Again if an edit was made here or in another tab meanwhile.
  while (!kept) {
    const waiting = await store.edits()
    const here = await store.readAll<ServerRecord>(RECORD)
    const asked = [...here.values()].filter((mine) =>
      onlyHere(mine, records.get(mine.id))
    )
    const of = (id: string) =>
      waiting
        .map(({ value }) => value as Operation)
        .filter(({ record }) => record === id)
    const inQuestion = new Set(asked.map(({ id }) => id))
    kept = await store.replaceAll(
      RECORD,
      { ...taken, ...place },
      waiting.map(({ id }) => id),
      [
        ...waiting
          .filter(({ value }) => !inQuestion.has((value as Operation).record))
          // Decided by the store that is gone. This one decides anew.
          .map(({ id, value, local }) => ({
            id,
            value,
            local: { seen: (local as LocalNote).seen },
          })),
        ...asked.map((mine) =>
          question(mine, of(mine.id), records.get(mine.id))
        ),
      ]
    )
  }
}
