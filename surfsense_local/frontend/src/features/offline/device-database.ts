import type { Sealed } from "./sealing"

export type Device = {
  device: string
  owner?: number
  /** Opens only with the right key, so a wrong one is noticed before it is used. */
  check?: Sealed
  /** Raised by every lock: an unlock or a read begun before it is void. */
  locks: number
}

export type StoredEdit = { id: string; sealed: Sealed }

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
  const request = indexedDB.open(name, 1)
  request.onupgradeneeded = () => {
    const database = request.result
    // The device itself, its key and its authorization, under those three names.
    database.createObjectStore("device")
    database.createObjectStore("records")
    // Meaningless bytes, given up when an edit finds the device full.
    database.createObjectStore("reserve")
    // In the order they were made.
    const edits = database.createObjectStore("edits", { autoIncrement: true })
    edits.createIndex("id", "id", { unique: true })
  }
  return answer(request)
}
