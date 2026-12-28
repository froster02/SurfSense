import { holds, type Authorization } from "./authorization"
import {
  answer,
  finished,
  StorageFullError,
  openDatabase,
  type Device,
  type Space,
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

export type Edit = { id: string; value: unknown; local?: unknown }
export type WaitingEdit = Edit & { sealed: Sealed }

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

/**
 * Told to every tab at once: "locked" means nothing private may stay on screen.
 * "changed" is told to the others only: what they read may be out of date.
 */
export type DeviceChange = "locked" | "opened" | "changed"

/** What a decision was based on, checked in the very write that settles it. */
export type Basis<T> = {
  record: string
  holds: (now: T | undefined) => boolean
}

/** The record is no longer what the decision was based on. Nothing was written. */
export class RecordChangedError extends Error {}

/** No two writes are sealed under the same number. */
const sameSeal = (one?: Sealed, two?: Sealed) =>
  String(one?.iv) === String(two?.iv)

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
export function deviceStore(
  name = "surfsense-device",
  space: Space = "rehearsal"
) {
  const [RECORDS, EDITS] = [`${space}-records`, `${space}-edits`]
  let database: Promise<IDBDatabase> | undefined
  const connect = () =>
    (database ??= openDatabase(name).catch((error: unknown) => {
      // Not remembered: the next look tries again.
      database = undefined
      throw error
    }))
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

  const sealRecords = (
    { key, owner }: Open,
    records: Record<string, unknown>
  ) =>
    Promise.all(
      Object.entries(records).map(
        async ([id, value]) =>
          [id, await seal(key, place(owner, RECORDS, id), value)] as const
      )
    )

  async function sealEdit(
    { key, owner }: Open,
    { id, value, local }: Edit
  ): Promise<StoredEdit> {
    const sealed = await seal(key, place(owner, EDITS, id), value)
    if (local === undefined) return { id, sealed }
    const kept = place(owner, `${EDITS}-local`, id)
    return { id, sealed, local: await seal(key, kept, local) }
  }

  /** All of `work` is kept, or none of it, and none after a lock. */
  async function commit(
    current: Open,
    work: (records: IDBObjectStore, edits: IDBObjectStore) => unknown
  ): Promise<void> {
    const transaction = (await connect()).transaction(
      ["device", RECORDS, EDITS],
      "readwrite",
      { durability: "strict" }
    )
    const done = finished(transaction)
    const [device, unlocked] = await Promise.all([
      answer<Device>(transaction.objectStore("device").get("device")),
      answer(transaction.objectStore("device").count("key")),
    ])
    const locked = device.locks !== current.locks || !unlocked
    if (!locked)
      await work(
        transaction.objectStore(RECORDS),
        transaction.objectStore(EDITS)
      )
    await done
    if (locked) throw new DeviceLockedError()
    channel.postMessage("changed" satisfies DeviceChange)
  }

  async function write(
    records: Record<string, unknown>,
    edit?: Edit
  ): Promise<void> {
    const current = await opened()
    const [sealed, waiting] = await Promise.all([
      sealRecords(current, records),
      edit && sealEdit(current, edit),
    ])
    await commit(current, (kept, edits) => {
      for (const [id, value] of sealed) kept.put(value, id)
      if (waiting) edits.add(waiting)
    })
  }

  /** Tries again in the reserve's place on a full device. */
  async function withReserve(work: () => Promise<void>): Promise<void> {
    try {
      await work()
    } catch (error) {
      const full = error instanceof StorageFullError
      if (!full || !(await giveUpReserve())) throw error
      await work()
    }
  }

  async function sealedRecord(id: string): Promise<Sealed | undefined> {
    const records = (await connect()).transaction(RECORDS).objectStore(RECORDS)
    return answer<Sealed | undefined>(records.get(id))
  }

  const queue = (
    edit: Edit,
    records: Record<string, unknown> = {}
  ): Promise<void> => withReserve(() => write(records, edit))

  return {
    /** Which of the server's stores it is a copy of. */
    space,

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
      const transaction = (await connect()).transaction(["device", EDITS])
      const [device, waiting] = await Promise.all([
        answer<Device | undefined>(
          transaction.objectStore("device").get("device")
        ),
        answer(transaction.objectStore(EDITS).count()),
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
      const sealed = await sealedRecord(id)
      if (!sealed) return undefined
      return stillOpen(
        current,
        await open<T>(current.key, place(current.owner, RECORDS, id), sealed)
      )
    },

    /** Every record whose name starts with `prefix`, by the rest of its name. */
    async readAll<T>(prefix: string): Promise<Map<string, T>> {
      const current = await opened()
      const range = IDBKeyRange.bound(prefix, `${prefix}\uffff`)
      const records = (await connect())
        .transaction(RECORDS)
        .objectStore(RECORDS)
      const [names, sealed] = await Promise.all([
        answer(records.getAllKeys(range)) as Promise<string[]>,
        answer<Sealed[]>(records.getAll(range)),
      ])
      const values = await Promise.all(
        names.map((id, at) =>
          open<T>(current.key, place(current.owner, RECORDS, id), sealed[at])
        )
      )
      return stillOpen(
        current,
        new Map(names.map((id, at) => [id.slice(prefix.length), values[at]]))
      )
    },

    /** Records and the edit that made them are kept together, or not at all. */
    async save(
      records: Record<string, unknown>,
      edit?: unknown
    ): Promise<string | undefined> {
      if (edit === undefined) return void (await write(records))
      const id = crypto.randomUUID()
      await queue({ id, value: edit }, records)
      return id
    },

    /** An edit under its own number. On a full device it takes the reserve's place. */
    queue,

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
    async edits(): Promise<WaitingEdit[]> {
      const current = await opened()
      const stored = await answer<StoredEdit[]>(
        (await connect()).transaction(EDITS).objectStore(EDITS).getAll()
      )
      const { key, owner } = current
      return stillOpen(
        current,
        await Promise.all(
          stored.map(async ({ id, sealed, local }) => ({
            id,
            sealed,
            value: await open(key, place(owner, EDITS, id), sealed),
            ...(local && {
              local: await open(key, place(owner, `${EDITS}-local`, id), local),
            }),
          }))
        )
      )
    },

    /**
     * Ends an edit the server has decided, together with what that made of its
     * record. `next` takes its place in the order. False, and nothing is
     * written, if another tab was there first. RecordChangedError, and nothing
     * is written, if `basis` no longer holds.
     */
    async settle<T>(
      id: string,
      records: Record<string, unknown> = {},
      next?: Edit,
      basis?: Basis<T>
    ): Promise<boolean> {
      const current = await opened()
      const [sealed, follower] = await Promise.all([
        sealRecords(current, records),
        next && sealEdit(current, next),
      ])
      let found = false
      let [replaced, holds] = [false, true]
      const write = async () => {
        // Opening a seal outlasts a transaction, so it is opened before, and the
        // transaction only checks that the same one is still there.
        const seen = basis && (await sealedRecord(basis.record))
        const where = basis && place(current.owner, RECORDS, basis.record)
        holds =
          !basis ||
          basis.holds(seen && (await open<T>(current.key, where!, seen)))
        await commit(current, async (kept, edits) => {
          const at = await answer(edits.index("id").getKey(id))
          found = at !== undefined
          if (at === undefined) return
          if (basis) {
            const now = await answer<Sealed | undefined>(kept.get(basis.record))
            replaced = !sameSeal(now, seen)
            if (replaced || !holds) return
          }
          for (const [name, value] of sealed) kept.put(value, name)
          if (follower) edits.put(follower, at)
          else edits.delete(at)
        })
      }
      do await withReserve(write)
      while (found && replaced)
      if (found && !holds) throw new RecordChangedError()
      return found
    },

    /**
     * Puts `records` in the place of all whose name starts with `prefix`, and
     * `edits` in the place of those waiting, in one write. False, and nothing is
     * written, if other edits are waiting by now than `known`.
     */
    async replaceAll(
      prefix: string,
      records: Record<string, unknown>,
      known: string[],
      edits: Edit[]
    ): Promise<boolean> {
      const current = await opened()
      const [sealed, waiting] = await Promise.all([
        sealRecords(current, records),
        Promise.all(edits.map((edit) => sealEdit(current, edit))),
      ])
      let same = false
      await withReserve(() =>
        commit(current, async (kept, queue) => {
          const now = await answer<StoredEdit[]>(queue.getAll())
          same = String(now.map(({ id }) => id)) === String(known)
          if (!same) return
          kept.delete(IDBKeyRange.bound(prefix, `${prefix}\uffff`))
          for (const [name, value] of sealed) kept.put(value, name)
          queue.clear()
          for (const edit of waiting) queue.add(edit)
        })
      )
      return same
    },

    async close(): Promise<void> {
      channel.close()
      listeners.clear()
      ;(await database)?.close()
    },
  }
}

export type DeviceStore = ReturnType<typeof deviceStore>
