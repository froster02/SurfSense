export type Json =
  string | number | boolean | null | Json[] | { [name: string]: Json }
export type Fields = Record<string, Json>

/** A record as the server last gave it. Version 0: the server has none. */
export type ServerRecord = {
  id: string
  version: number
  deleted: boolean
  fields: Fields
}

/** One change, as the server decides it (ADR 0101). Its number never changes. */
export type Operation = {
  id: string
  record: string
  kind: "edit" | "delete" | "restore"
  /** The version the person was looking at. */
  base: number
  /** What the person saw in the fields they changed. */
  was: Fields
  set: Fields
}

/** What the device keeps beside an operation, and never sends. */
export type LocalNote = {
  /** The whole record as the person saw it, to bring it back if they say so. */
  seen: Fields
  /** The server would not decide this one: the person must. */
  conflict?: boolean
  /** The server did not take this one. It is sent again at every sync. */
  refused?: boolean
}

export const same = (left: Json | undefined, right: Json | undefined) =>
  canonical(left ?? null) === canonical(right ?? null)

function canonical(value: Json): string {
  return JSON.stringify(value, (_, inner: Json) =>
    inner && typeof inner === "object" && !Array.isArray(inner)
      ? Object.fromEntries(
          Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : 1))
        )
      : inner
  )
}
