import { StorageFullError } from "../device-database"
import { SignedOutError, type DeviceKey } from "../device-key"
import { DeviceLockedError, type DeviceStore } from "../device-store"
import type { LocalNote, Operation, ServerRecord } from "./operation"
import { takeRecovered } from "./recovered-records"
import { alone } from "./sync-lock"
import { conflictOf, RECORD } from "./synced-records"
import {
  askChanges,
  OtherHistoryError,
  RefusedOperationError,
  sendOperation,
} from "./sync-server"

export type Synced =
  | "done"
  // Some edits wait for the person, or were refused. All the others are through.
  | "undecided"
  // The session ended, here or elsewhere, or the device was locked meanwhile.
  | "signed-out"
  // Another owner or another installation answered. The device is locked.
  | "mismatch"
  // The server's records are not a continuation of these. Nothing was mixed.
  | "other-history"
  // No room to keep what the server says. The edits stay, and are sent again.
  | "full"
  | "offline"

const PLACE = "sync"
type Place = { history: string; after: number; more?: boolean }
type Ask = (device: string) => Promise<DeviceKey>

/** Stops the run; the message is the outcome. */
class Stop extends Error {
  readonly outcome: Synced
  constructor(outcome: Synced) {
    super(outcome)
    this.outcome = outcome
  }
}

/**
 * Takes in the server's changes, then sends the waiting edits in order. The
 * session, the owner and the device are proved before each one. An edit leaves
 * the device only in the write that keeps the server's decision about it.
 */
export const sync = (store: DeviceStore, ask: Ask): Promise<Synced> =>
  outcomeOf(store, () => run(store, ask))

/**
 * Goes on with a server that was restored from a backup, once the person said
 * so after "other-history". Nothing this device alone still has is dropped: it
 * waits for their decision (recovered-records.ts).
 */
export const joinRecovered = (store: DeviceStore, ask: Ask): Promise<Synced> =>
  outcomeOf(store, async () => {
    await prove(store, ask)
    const records = new Map<string, ServerRecord>()
    let place: Place | undefined
    do {
      const given = await askChanges(
        store.space,
        place?.after ?? 0,
        place?.history ?? null
      )
      if (place && given.history !== place.history)
        throw new OtherHistoryError()
      for (const record of given.records) records.set(record.id, record)
      place = given
    } while (place.more)
    const { history, after } = place
    await takeRecovered(store, records, { [PLACE]: { history, after } })
    return run(store, ask)
  })

async function outcomeOf(
  store: DeviceStore,
  work: () => Promise<Synced>
): Promise<Synced> {
  try {
    return await alone(store.space, work)
  } catch (error) {
    if (error instanceof Stop) return error.outcome
    if (error instanceof DeviceLockedError) return "signed-out"
    if (error instanceof SignedOutError) {
      await store.lock()
      return "signed-out"
    }
    if (error instanceof OtherHistoryError) return "other-history"
    if (error instanceof StorageFullError) return "full"
    return "offline"
  }
}

/** Who is signed in, if this copy is still theirs. */
async function prove(store: DeviceStore, ask: Ask) {
  let who = { owner: 0, device: "" }
  const renewed = await store.renew(async (device) => {
    const given = await ask(device)
    who = { owner: given.owner, device }
    return given
  })
  if (renewed === "locked-meanwhile") throw new Stop("signed-out")
  if (renewed !== "open") throw new Stop("mismatch")
  return who
}

async function run(store: DeviceStore, ask: Ask): Promise<Synced> {
  await prove(store, ask)
  const { history } = await takeChanges(store)

  const refused = new Set<string>()
  for (;;) {
    // A later edit of a record waits for the earlier one, whatever holds it.
    const held = new Set<string>()
    let sent = 0
    for (const edit of await store.edits()) {
      const operation = edit.value as Operation
      const local = edit.local as LocalNote
      if (
        local.conflict ||
        refused.has(edit.id) ||
        held.has(operation.record)
      ) {
        held.add(operation.record)
        continue
      }
      const who = await prove(store, ask)
      try {
        const { outcome, record } = await sendOperation(
          store.space,
          who,
          edit,
          history
        )
        sent++
        const kept = { [RECORD + record.id]: record }
        // Both sides may have come to the same values: nothing is left to ask.
        const agreed =
          conflictOf({ operation, local }, record).fields?.length === 0
        if (outcome === "applied" || agreed) await store.settle(edit.id, kept)
        else {
          held.add(operation.record)
          await store.settle(edit.id, kept, {
            id: edit.id,
            value: operation,
            local: { seen: local.seen, conflict: true },
          })
        }
      } catch (error) {
        if (!(error instanceof RefusedOperationError)) throw error
        refused.add(edit.id)
        held.add(operation.record)
        if (!local.refused)
          await store.settle(
            edit.id,
            {},
            {
              id: edit.id,
              value: operation,
              local: { ...local, refused: true },
            }
          )
      }
    }
    // Edits made meanwhile, here or in another tab, go in the next round.
    if (sent === 0) return held.size > 0 ? "undecided" : "done"
  }
}

async function takeChanges(store: DeviceStore): Promise<Place> {
  let place = await store.read<Place>(PLACE)
  for (;;) {
    const given = await askChanges(
      store.space,
      place?.after ?? 0,
      place?.history ?? null
    )
    if (place && given.history !== place.history) throw new OtherHistoryError()
    const next: Place = { history: given.history, after: given.after }
    if (!place || next.after !== place.after) {
      const records = given.records.map((record): [string, ServerRecord] => [
        RECORD + record.id,
        record,
      ])
      // With the place they lead to: cut short, the same ones come again.
      await store.save({ ...Object.fromEntries(records), [PLACE]: next })
    }
    place = next
    if (!given.more) return place
  }
}
