import "fake-indexeddb/auto"
import { IDBFactory } from "fake-indexeddb"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { answer, finished, openDatabase } from "../device-database"
import type { DeviceKey } from "../device-key"
import { deviceStore, type DeviceStore } from "../device-store"
import { open } from "../sealing"
import { editRecord } from "./change-record"
import { sync } from "./sync"
import { readRecords } from "./synced-records"

// One device, one key, and two stores on the server that never meet.
const OWNER = 1001
const KEY = "k".repeat(32)
const session = async (): Promise<DeviceKey> => ({
  key: btoa(KEY),
  owner: OWNER,
  expiresInSeconds: 3600,
})
const NEW = { id: "note:1", version: 0, fields: {} }

let rehearsal: DeviceStore
let study: DeviceStore
let asked: { path: string; body?: { id: string; iv: string; data: string } }[]
let locks: string[]

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  asked = []
  locks = []
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: {
      request: (name: string, work: () => unknown) => {
        locks.push(name)
        return work()
      },
    },
  })
  vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    asked.push({ path: path.split("?")[0], body })
    if (!body)
      return Response.json({
        owner: OWNER,
        history: path.split("/")[3],
        records: [],
        after: 0,
        more: false,
      })
    const record = { id: "note:1", version: 1, deleted: false, fields: {} }
    return Response.json({ id: body.id, outcome: "applied", record })
  })
  rehearsal = deviceStore("spaces-test")
  study = deviceStore("spaces-test", "study")
  await rehearsal.unlock(session)
})
afterEach(async () => {
  await Promise.all([rehearsal.close(), study.close()])
  vi.unstubAllGlobals()
})

test("an edit goes only to the store it was made for, sealed for it", async () => {
  await editRecord(study, NEW, { text: "study" })
  await editRecord(rehearsal, NEW, { text: "rehearsal" })

  expect(await sync(study, session)).toBe("done")
  expect(asked.map(({ path }) => path)).toEqual([
    "/api/sync/study/records",
    "/api/sync/study/operations",
  ])
  expect(await study.edits()).toEqual([])
  expect(await rehearsal.edits()).toHaveLength(1)
  expect((await readRecords(rehearsal)).records).toHaveLength(1)

  // As modules/sync/device_proof.py opens it.
  const { id, iv, data } = asked[1].body!
  const bytes = (text: string) =>
    Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0))
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(KEY),
    "AES-GCM",
    false,
    ["decrypt"]
  )
  const opened = (space: string) =>
    open<{ set: unknown }>(key, JSON.stringify([OWNER, `${space}-edits`, id]), {
      iv: bytes(iv),
      data: bytes(data).buffer,
    })
  expect((await opened("study")).set).toEqual({ text: "study" })
  await expect(opened("rehearsal")).rejects.toThrow()
})

test("one store's sync does not hold up the other's", async () => {
  await sync(study, session)
  await sync(rehearsal, session)
  expect(new Set(locks).size).toBe(2)
})

test("a lock closes both", async () => {
  await rehearsal.lock()
  expect((await study.status()).state).toBe("locked")
})

test("a device with waiting edits keeps them when the second store arrives", async () => {
  const name = "before-study"
  const request = indexedDB.open(name, 2)
  request.onupgradeneeded = () => {
    for (const store of ["device", "reserve", "rehearsal-records"])
      request.result.createObjectStore(store)
    request.result
      .createObjectStore("rehearsal-edits", { autoIncrement: true })
      .createIndex("id", "id", { unique: true })
  }
  const old = await answer(request)
  const writing = old.transaction(["device", "rehearsal-edits"], "readwrite")
  writing.objectStore("device").put({ device: "d", locks: 3 }, "device")
  writing.objectStore("rehearsal-edits").add({ id: "waiting" })
  await finished(writing)
  old.close()

  const now = await openDatabase(name)
  const reading = now.transaction([
    "device",
    "rehearsal-edits",
    "study-records",
    "study-edits",
  ])
  expect(await answer(reading.objectStore("device").get("device"))).toEqual({
    device: "d",
    locks: 3,
  })
  expect(await answer(reading.objectStore("rehearsal-edits").getAll())).toEqual(
    [{ id: "waiting" }]
  )
  now.close()
})
