import { holds, type Authorization } from "./authorization"
import {
  answer,
  finished,
  StorageFullError,
  openDatabase,
  type Device,
  type StoredEdit,
} from "./device-database"
import type { DeviceKey } from "./device-key"
import { open, seal, type Sealed } from "./sealing"

export type DeviceStatus = {
  state: "new" | "locked" | "open"
  expiresAt?: number
  /** Known while locked too: a number, never what they hold. */
  waiting: number
}

export type Unlocked =
  | "open"
  // The copy belongs to someone else, or was made by another installation.
  | "other-owner"
  | "other-key"
  // The device was locked while the server was answering.
  | "locked-meanwhile"

export type Edit = { id: string; value: unknown }

/** Thrown for any look at the copy while this device may not open it. */
export class DeviceLockedError extends Error {}

const CHECK = "surfsense"
// Text edits by the thousand. The browser's own figure for free space cannot be
// used for this: Chromium reports the same one whatever the device has left.
const RESERVE_BYTES = 5 * 1024 * 1024
// The most getRandomValues fills at once.
const RANDOM_BYTES = 65_536
// How far the clock may run before the last known time is written again.
const SEEN_EVERY_MS = 10_000

type Open = { key: CryptoKey; owner: number; locks: number; expiresAt: number }

/**
 * This device's encrypted copy and the edits waiting to be sent (ADR 0100).
 * The key is read for every use and never held here, so a lock in one tab
 * stops them all. Record names are not encrypted: give them no private words.
 */
export function deviceStore(name = "surfsense-device") {
  let database: Promise<IDBDatabase> | undefined
  const connect = () => (database ??= openDatabase(name))
  const channel = new BroadcastChannel(name)
  const listeners = new Set<() => void>()
  channel.onmessage = () => listeners.forEach((listener) => listener())
  const announce = () => {
    channel.postMessage(null)
    listeners.forEach((listener) => listener())
  }
  const place = (owner: number, store: string, id: string) =>
    JSON.stringify([owner, store, id])

  async function lock(): Promise<void> {
    const transaction = (await connect()).transaction("device", "readwrite")
    const store = transaction.objectStore("device")
    const device = await answer<Device | undefined>(store.get("device"))
    store.delete("key")
    store.delete("authorization")
    if (device) store.put({ ...device, locks: device.locks + 1 }, "device")
    try {
      await finished(transaction)
    } catch (error) {
      if (!(error instanceof StorageFullError)) throw error
      // Too full to count the lock. Taking the key away needs no room.
      const removal = (await connect()).transaction("device", "readwrite")
      removal.objectStore("device").delete("key")
      removal.objectStore("device").delete("authorization")
      await finished(removal)
    }
    announce()
  }

  /** The key, if this device may still use it. Anything amiss locks it. */
  async function authorized(): Promise<Open | null> {
    const connection = await connect()
    const store = connection.transaction("device").objectStore("device")
    const [device, key, sealed] = await Promise.all([
      answer<Device | undefined>(store.get("device")),
      answer<CryptoKey | undefined>(store.get("key")),
      answer<Sealed | undefined>(store.get("authorization")),
    ])
    if (!key && !sealed) return null
    const now = Date.now()
    const owner = device?.owner
    const authorization =
      device && owner !== undefined && key && sealed
        ? await open<Authorization>(
            key,
            place(owner, "authorization", device.device),
            sealed
          ).catch(() => null)
        : null
    if (!authorization || !holds(authorization, owner!, device!.device, now)) {
      await lock()
      return null
    }
    if (now - authorization.seenAt >= SEEN_EVERY_MS)
      await keepAuthorization(device!, key!, {
        ...authorization,
        seenAt: now,
      }).catch((error: unknown) => {
        // A full device may still be read, by the time it last wrote down.
        if (!(error instanceof StorageFullError)) throw error
      })
    return {
      key: key!,
      owner: owner!,
      locks: device!.locks,
      expiresAt: authorization.expiresAt,
    }
  }

  /** Writes it unless the device was locked since `device` was read. */
  async function keepAuthorization(
    device: Device,
    key: CryptoKey,
    authorization: Authorization,
    learned?: Device
  ): Promise<boolean> {
    const sealed = await seal(
      key,
      place(authorization.owner, "authorization", authorization.device),
      authorization
    )
    const transaction = (await connect()).transaction("device", "readwrite")
    const store = transaction.objectStore("device")
    const current = await answer<Device>(store.get("device"))
    const same = current.locks === device.locks
    if (same) {
      store.put(sealed, "authorization")
      if (learned) {
        store.put(key, "key")
        store.put(learned, "device")
      }
    }
    await finished(transaction)
    return same
  }

  async function opened(): Promise<Open> {
    const current = await authorized()
    if (!current) throw new DeviceLockedError()
    return current
  }

  /** What was decrypted is given out only if no lock came in between. */
  async function stillOpen<T>(current: Open, value: T): Promise<T> {
    if ((await opened()).locks !== current.locks) throw new DeviceLockedError()
    return value
  }

  async function thisDevice(): Promise<Device> {
    const transaction = (await connect()).transaction("device", "readwrite")
    const store = transaction.objectStore("device")
    let device = await answer<Device | undefined>(store.get("device"))
    if (!device) {
      device = { device: crypto.randomUUID(), locks: 0 }
      store.put(device, "device")
    }
    await finished(transaction)
    return device
  }

  async function hasReserve(): Promise<boolean> {
    const reserve = (await connect()).transaction("reserve")
    return (await answer(reserve.objectStore("reserve").count())) > 0
  }

  async function giveUpReserve(): Promise<boolean> {
    if (!(await hasReserve())) return false
    const transaction = (await connect()).transaction("reserve", "readwrite")
    transaction.objectStore("reserve").clear()
    await finished(transaction)
    return true
  }

  async function write(
    records: Record<string, unknown>,
    edit?: unknown
  ): Promise<string | undefined> {
    const { key, owner, locks } = await opened()
    const sealed = await Promise.all(
      Object.entries(records).map(
        async ([id, value]) =>
          [id, await seal(key, place(owner, "records", id), value)] as const
      )
    )
    const id = edit === undefined ? undefined : crypto.randomUUID()
    const waiting: StoredEdit | undefined = id
      ? { id, sealed: await seal(key, place(owner, "edits", id), edit) }
      : undefined
    const transaction = (await connect()).transaction(
      ["device", "records", "edits"],
      "readwrite",
      { durability: "strict" }
    )
    const done = finished(transaction)
    const device = await answer<Device>(
      transaction.objectStore("device").get("device")
    )
    if (device.locks !== locks) {
      await done
      throw new DeviceLockedError()
    }
    for (const [id, value] of sealed)
      transaction.objectStore("records").put(value, id)
    if (waiting) transaction.objectStore("edits").add(waiting)
    await done
    return id
  }

  return {
    /** Called for a lock or an unlock, here or in another tab. */
    onChange(listener: () => void): () => void {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    lock,

    async status(): Promise<DeviceStatus> {
      const current = await authorized()
      const transaction = (await connect()).transaction(["device", "edits"])
      const [device, waiting] = await Promise.all([
        answer<Device | undefined>(
          transaction.objectStore("device").get("device")
        ),
        answer(transaction.objectStore("edits").count()),
      ])
      if (current)
        return { state: "open", expiresAt: current.expiresAt, waiting }
      return {
        state: device?.owner === undefined ? "new" : "locked",
        waiting,
      }
    },

    /** Trusts this device for as long as the session that `ask` just proved. */
    async unlock(
      ask: (device: string) => Promise<DeviceKey>
    ): Promise<Unlocked> {
      const device = await thisDevice()
      // Counted from before the question, so it ends no later than the session.
      const askedAt = Date.now()
      const given = await ask(device.device)
      if (device.owner !== undefined && device.owner !== given.owner)
        return "other-owner"
      const key = await crypto.subtle.importKey(
        "raw",
        Uint8Array.from(
          atob(given.key.replace(/-/g, "+").replace(/_/g, "/")),
          (letter) => letter.charCodeAt(0)
        ),
        "AES-GCM",
        false,
        ["encrypt", "decrypt"]
      )
      const where = place(given.owner, "check", device.device)
      if (device.check) {
        const right = await open(key, where, device.check).catch(() => null)
        if (right !== CHECK) return "other-key"
      }
      const kept = await keepAuthorization(
        device,
        key,
        {
          owner: given.owner,
          device: device.device,
          expiresAt: askedAt + given.expiresInSeconds * 1000,
          seenAt: askedAt,
        },
        {
          ...device,
          owner: given.owner,
          check: device.check ?? (await seal(key, where, CHECK)),
        }
      )
      if (!kept) return "locked-meanwhile"
      announce()
      return "open"
    },

    async read<T>(id: string): Promise<T | undefined> {
      const current = await opened()
      const records = (await connect())
        .transaction("records")
        .objectStore("records")
      const sealed = await answer<Sealed | undefined>(records.get(id))
      if (!sealed) return undefined
      return stillOpen(
        current,
        await open<T>(current.key, place(current.owner, "records", id), sealed)
      )
    },

    /**
     * Records and the edit that made them are kept together, or not at all. An
     * edit on a full device takes the reserve's place.
     */
    async save(
      records: Record<string, unknown>,
      edit?: unknown
    ): Promise<string | undefined> {
      try {
        return await write(records, edit)
      } catch (error) {
        const full = error instanceof StorageFullError
        if (!full || edit === undefined || !(await giveUpReserve())) throw error
        return await write(records, edit)
      }
    },

    /** Holds room for edits, so that a download cannot take the last of it. */
    async holdReserve(): Promise<void> {
      if (await hasReserve()) return
      const filler = new Uint8Array(RESERVE_BYTES)
      // Random, or it would be compressed to nothing.
      for (let at = 0; at < filler.length; at += RANDOM_BYTES)
        crypto.getRandomValues(filler.subarray(at, at + RANDOM_BYTES))
      const transaction = (await connect()).transaction("reserve", "readwrite")
      transaction.objectStore("reserve").put(filler, "reserve")
      await finished(transaction)
    },

    /** False once a full device has taken it: time to say so. */
    hasReserve,

    /** The edits still waiting, oldest first. */
    async edits(): Promise<Edit[]> {
      const current = await opened()
      const stored = await answer<StoredEdit[]>(
        (await connect()).transaction("edits").objectStore("edits").getAll()
      )
      return stillOpen(
        current,
        await Promise.all(
          stored.map(async ({ id, sealed }) => ({
            id,
            value: await open(
              current.key,
              place(current.owner, "edits", id),
              sealed
            ),
          }))
        )
      )
    },

    /** Forgets an edit the server has confirmed. */
    async settle(id: string): Promise<void> {
      await opened()
      const transaction = (await connect()).transaction("edits", "readwrite")
      const edits = transaction.objectStore("edits")
      const at = await answer(edits.index("id").getKey(id))
      if (at !== undefined) edits.delete(at)
      await finished(transaction)
    },

    async close(): Promise<void> {
      channel.close()
      listeners.clear()
      ;(await database)?.close()
    },
  }
}

export type DeviceStore = ReturnType<typeof deviceStore>
