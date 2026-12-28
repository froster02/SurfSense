import type { Basis, DeviceStore } from "../device-store"
import {
  same,
  type Fields,
  type LocalNote,
  type Operation,
  type ServerRecord,
} from "./operation"
import { RECORD, type Conflict, type ShownRecord } from "./synced-records"

/** What the form was opened with, not what the record became meanwhile. */
export type Seen = Pick<ShownRecord, "id" | "version" | "fields">

/** The server would never take it, and it would hold up the record for good. */
export class EditTooLongError extends Error {}

// What fits the 512 KiB of base64 in modules/sync/routes.py, less the seal's 16 bytes.
const MOST_BYTES = 384 * 1024 - 16

function fitting(operation: Operation): Operation {
  const { length } = new TextEncoder().encode(JSON.stringify(operation))
  if (length > MOST_BYTES) throw new EditTooLongError()
  return operation
}

async function queue(
  store: DeviceStore,
  operation: Omit<Operation, "id">,
  seen: Fields
): Promise<void> {
  const id = crypto.randomUUID()
  const local: LocalNote = { seen }
  await store.queue({ id, value: fitting({ id, ...operation }), local })
}

export async function createRecord(
  store: DeviceStore,
  fields: Fields
): Promise<string> {
  const record = crypto.randomUUID()
  await queue(
    store,
    { record, kind: "edit", base: 0, was: {}, set: fields },
    {}
  )
  return record
}

const pick = (fields: Fields, names: string[]): Fields =>
  Object.fromEntries(names.map((name) => [name, fields[name] ?? null]))

/** Keeps only the fields that differ from what was seen. */
export async function editRecord(
  store: DeviceStore,
  seen: Seen,
  fields: Fields
): Promise<void> {
  const names = Object.keys(fields).filter(
    (name) => !same(seen.fields[name], fields[name])
  )
  if (names.length === 0) return
  await queue(
    store,
    {
      record: seen.id,
      kind: "edit",
      base: seen.version,
      was: pick(seen.fields, names),
      set: pick(fields, names),
    },
    seen.fields
  )
}

export function deleteRecord(store: DeviceStore, seen: Seen): Promise<void> {
  return queue(
    store,
    {
      record: seen.id,
      kind: "delete",
      base: seen.version,
      was: seen.fields,
      set: {},
    },
    seen.fields
  )
}

export type Side = "mine" | "theirs"

/**
 * The person's decision, made on the values in `conflict`. It becomes a new
 * operation with a new number that saw exactly those values. If this device has
 * taken in another version since, RecordChangedError: they are asked again. The
 * server checks the same when it gets the operation. False if it was decided
 * already.
 */
export async function resolveConflict(
  store: DeviceStore,
  { operation, seen, theirs, fields }: Conflict,
  keep: Side | Record<string, Side>
): Promise<boolean> {
  const side = (name: string) => (typeof keep === "string" ? keep : keep[name])
  const basis: Basis<ServerRecord> = {
    record: RECORD + operation.record,
    holds: (now) => (now?.version ?? 0) === theirs.version,
  }
  const settle = (next?: Pick<Operation, "kind" | "was" | "set">) => {
    if (!next) return store.settle(operation.id, {}, undefined, basis)
    const id = crypto.randomUUID()
    const base = theirs.version
    const value = fitting({ id, record: operation.record, base, ...next })
    const local: LocalNote = { seen: theirs.deleted ? seen : theirs.fields }
    return store.settle(operation.id, {}, { id, value, local }, basis)
  }

  if (fields === null) {
    if (keep !== "mine") return settle()
    if (operation.kind === "delete")
      return settle({ kind: "delete", was: theirs.fields, set: {} })
    return settle({
      kind: theirs.version === 0 ? "edit" : "restore",
      was: {},
      set: { ...seen, ...operation.set },
    })
  }
  if (fields.some((name) => !side(name)))
    throw new Error("a field in conflict was not decided")
  // The rest of the same edit was never in question, and stays.
  const names = Object.keys(operation.set).filter(
    (name) => !fields.includes(name) || side(name) === "mine"
  )
  if (names.length === 0) return settle()
  return settle({
    kind: "edit",
    was: pick(theirs.fields, names),
    set: pick(operation.set, names),
  })
}
