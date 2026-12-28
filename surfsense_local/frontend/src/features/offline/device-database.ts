import type { Sealed } from "./sealing"

export type Device = {
  device: string
  owner?: number
  /** Opens only with the right key, so a wrong one is noticed before it is used. */
  check?: Sealed
  /** Raised by every lock: an unlock or a read begun before it is void. */
  locks: number
}

export type StoredEdit = {
  id: string
  /** Sent as it is, so that a repeat is the same to the last byte. */
  sealed: Sealed
  /** What only this device needs to know about it. */
  local?: Sealed
}

/**
 * Whose records and edits. Each has stores of its own, and its name is sealed
 * into every edit: a rehearsed one can never reach a tracker.
 */
export type Space = "rehearsal" | "study"
const SPACES: Space[] = ["rehearsal", "study"]

/** A write the browser had no room for. Nothing of it was kept. */
export class StorageFullError extends Error {}

export function answer<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export function finished(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () =>
      reject(
        transaction.error?.name === "QuotaExceededError"
          ? new StorageFullError()
          : (transaction.error ?? new Error("the write was given up"))
      )
  })
}

export function openDatabase(name: string): Promise<IDBDatabase> {
  const request = indexedDB.open(name, 3)
  request.onupgradeneeded = ({ oldVersion }) => {
    const database = request.result
    if (oldVersion < 1) {
      // The device itself, its key and its authorization, under those names.
      database.createObjectStore("device")
      // Meaningless bytes, given up when an edit finds the device full.
      database.createObjectStore("reserve")
    }
    if (oldVersion === 1) {
      // Only the first proof's invented notes were ever in these.
      database.deleteObjectStore("records")
      database.deleteObjectStore("edits")
    }
    for (const space of SPACES) {
      if (database.objectStoreNames.contains(`${space}-records`)) continue
      database.createObjectStore(`${space}-records`)
      // In the order they were made.
      const edits = database.createObjectStore(`${space}-edits`, {
        autoIncrement: true,
      })
      edits.createIndex("id", "id", { unique: true })
    }
  }
  return answer(request).then((database) => {
    // A tab left open must not hold up a newer version, nor a sign-out in it.
    database.onversionchange = () => database.close()
    return database
  })
}
