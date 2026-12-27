import { holds, type Authorization } from "./authorization"
import {
  answer,
  finished,
  StorageFullError,
  openDatabase,
  type Device,
  type StoredEdit,
} from "./device-database"
import { SignedOutError, type DeviceKey } from "./device-key"
import { open, seal, type Sealed } from "./sealing"
import { signOutNoted } from "./sign-out-note"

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

type Open = {
  key: CryptoKey
  owner: number
  locks: number
  mark: string
  expiresAt: number
}

/** Told to every tab at once: "locked" means nothing private may stay on screen. */
export type DeviceChange = "locked" | "opened"

/** What every lock changes, also one on a device too full to count it. */
async function lockMark(store: IDBObjectStore): Promise<string> {
  const [device, authorized, session] = await Promise.all([
    answer<Device | undefined>(store.get("device")),
    answer(store.count("authorization")),
    answer(store.count("session")),
  ])
  return JSON.stringify([device?.locks, authorized, session])
}

/**
 * This device's encrypted copy and the edits waiting to be sent (ADR 0100).
 * The key is read for every use and never held here, so a lock in one tab
 * stops them all. Record names are not encrypted: give them no private words.
 */
export function deviceStore(name = "surfsense-device") {
  let database: Promise<IDBDatabase> | undefined
  const connect = () => (database ??= openDatabase(name))
  const channel = new BroadcastChannel(name)
  const listeners = new Set<(change: DeviceChange) => void>()
  const tell = (change: DeviceChange) =>
    listeners.forEach((listener) => listener(change))
  channel.onmessage = ({ data }) => tell(data as DeviceChange)
  const announce = (change: DeviceChange) => {
    channel.postMessage(change)
    tell(change)
  }
  const place = (owner: number, store: string, id: string) =>
    JSON.stringify([owner, store, id])

  /**
   * `leaving` also owes the server a sign-out. That is told by what is missing
   * ("session" gone, "debt" still there), since a full device can only delete.
   */
  async function lock(leaving = false): Promise<void> {
    const take = (store: IDBObjectStore) => {
      store.delete("key")
      store.delete("authorization")
      if (leaving) store.delete("session")
    }
    try {
      const transaction = (await connect()).transaction("device", "readwrite")
      const store = transaction.objectStore("device")
      const device = await answer<Device | undefined>(store.get("device"))
      take(store)
      if (leaving) store.put(true, "debt")
      if (device) store.put({ ...device, locks: device.locks + 1 }, "device")
      try {
        await finished(transaction)
      } catch (error) {
        if (!(error instanceof StorageFullError)) throw error
        // Too full to count the lock. Taking the key away needs no room.
        const removal = (await connect()).transaction("device", "readwrite")
        take(removal.objectStore("device"))
        await finished(removal)
      }
    } finally {
      // Even if the disk refused: no tab goes on showing what it holds.
      announce("locked")
    }
  }

  /** The key, if this device may still use it. Anything amiss locks it. */
  async function authorized(): Promise<Open | null> {
    const connection = await connect()
    const store = connection.transaction("device").objectStore("device")
    const [mark, device, key, sealed] = await Promise.all([
      lockMark(store),
      answer<Device | undefined>(store.get("device")),
      answer<CryptoKey | undefined>(store.get("key")),
      answer<Sealed | undefined>(store.get("authorization")),
    ])
    if (!key && !sealed) return null
    // The browser closed between the note of a sign-out and its lock.
    if (signOutNoted()) {
      await lock(true)
      return null
    }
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
      await keepAuthorization(mark, key!, {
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
      mark,
      expiresAt: authorization.expiresAt,
    }
  }

  /** Writes it unless the device was locked since `mark` was read. */
  async function keepAuthorization(
    mark: string,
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
    const same = (await lockMark(store)) === mark && !signOutNoted()
    if (same) {
      store.put(sealed, "authorization")
      if (learned) {
        store.put(key, "key")
        store.put(learned, "device")
        store.put(true, "session")
        store.put(true, "debt")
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

  async function thisDevice(): Promise<{ device: Device; mark: string }> {
    const transaction = (await connect()).transaction("device", "readwrite")
    const store = transaction.objectStore("device")
    let device = await answer<Device | undefined>(store.get("device"))
    if (!device) {
      device = { device: crypto.randomUUID(), locks: 0 }
      store.put(device, "device")
    }
    const mark = await lockMark(store)
    await finished(transaction)
    return { device, mark }
  }

  /**
   * Has the server prove the session. A refusal, another owner and another
   * installation's key each lock every tab; no answer changes nothing.
   */
  async function prove(
    { device, mark }: { device: Device; mark: string },
    ask: (device: string) => Promise<DeviceKey>,
    endsBy = Infinity
  ): Promise<Unlocked> {
    // Counted from before the question, so it ends no later than the session.
    const askedAt = Date.now()
    let given: DeviceKey
    try {
      given = await ask(device.device)
    } catch (error) {
      if (error instanceof SignedOutError) await lock()
      throw error
    }
    if (device.owner !== undefined && device.owner !== given.owner) {
      await lock()
      return "other-owner"
    }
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
      if (right !== CHECK) {
        await lock()
        return "other-key"
      }
    }
    const kept = await keepAuthorization(
      mark,
      key,
      {
        owner: given.owner,
        device: device.device,
        expiresAt: Math.min(endsBy, askedAt + given.expiresInSeconds * 1000),
        seenAt: askedAt,
      },
      {
        ...device,
        owner: given.owner,
        check: device.check ?? (await seal(key, where, CHECK)),
      }
    )
    return kept ? "open" : "locked-meanwhile"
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
    const [device, unlocked] = await Promise.all([
      answer<Device>(transaction.objectStore("device").get("device")),
      answer(transaction.objectStore("device").count("key")),
    ])
    if (device.locks !== locks || !unlocked) {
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
    onChange(listener: (change: DeviceChange) => void): () => void {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    lock: () => lock(),

    /** The lock of a sign-out: the server must still be told (`owesSignOut`). */
    leave: () => lock(true),

    async owesSignOut(): Promise<boolean> {
      const store = (await connect())
        .transaction("device")
        .objectStore("device")
      const [session, debt] = await Promise.all([
        answer(store.count("session")),
        answer(store.count("debt")),
      ])
      return debt > 0 && session === 0
    },

    /** The server ended the session. */
    async signOutSettled(): Promise<void> {
      const transaction = (await connect()).transaction("device", "readwrite")
      transaction.objectStore("device").delete("debt")
      await finished(transaction)
    },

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
      const unlocked = await prove(await thisDevice(), ask)
      if (unlocked === "open") announce("opened")
      return unlocked
    },

    /**
     * Proves the session of a copy that is open. It never opens a locked one,
     * nor moves its end: a session only gets longer by signing in again.
     */
    async renew(
      ask: (device: string) => Promise<DeviceKey>
    ): Promise<Unlocked> {
      const { mark, expiresAt } = await opened()
      const now = await thisDevice()
      if (now.mark !== mark) throw new DeviceLockedError()
      return prove(now, ask, expiresAt)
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
