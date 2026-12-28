import { startGitHubSignIn } from "@/features/access/api"

import { StorageFullError } from "../device-database"
import { askDeviceKey, SignedOutError } from "../device-key"
import {
  DeviceLockedError,
  deviceStore,
  RecordChangedError,
  type Unlocked,
} from "../device-store"
import { download, readyCopy } from "../download"
import { leaveDevice } from "../leave-device"
import { settleSignOut } from "../sign-out-owed"
import { createRecord, EditTooLongError } from "../sync/change-record"
import { sync, type Synced } from "../sync/sync"
import { readRecords } from "../sync/synced-records"
import { watchSession } from "../watch-session"
import { conflictItem, editItem, showRecords } from "./notes"

const PAGE = "/offline-check.html"
const RECORDS = 200
const RECORD_BYTES = 5_000

const UNLOCKED: Record<Unlocked, string> = {
  open: "The copy is open.",
  "other-owner": "This copy belongs to another account. It stays locked.",
  "other-key": "This copy was made by another installation. It stays locked.",
  "locked-meanwhile": "The device was locked meanwhile. Try again.",
}

const SYNCED: Record<Synced, string> = {
  done: "Synced. Nothing is waiting.",
  undecided: "Synced, except for what is listed under To decide or refused.",
  "signed-out": "The session has ended. Nothing more was sent.",
  mismatch: "The server’s answer does not fit this copy. Nothing was sent.",
  "other-history":
    "The server’s notes are not the ones this device knows. Nothing was mixed.",
  full: "There is too little storage to sync. The notes are still here.",
  offline: "The server could not be reached. The notes are still here.",
}

const store = deviceStore()
const element = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T
const say = (text: string) => (element("message").textContent = text)

let facts: Record<string, string> = {}
let expiry: ReturnType<typeof setTimeout> | undefined
// Only the newest look may draw: an older one could show what a lock just hid.
let look = 0
let lastSync = "not yet"

function hide() {
  look++
  element("edits").replaceChildren()
}

/** A locked copy leaves nothing behind, not even a note still being typed. */
function clear() {
  hide()
  element<HTMLTextAreaElement>("note").value = ""
  for (const id of ["conflicts", "records"]) element(id).replaceChildren()
}

/** Put away, the page keeps the draft but shows none of it until it was checked. */
function conceal() {
  hide()
  for (const section of document.querySelectorAll<HTMLElement>("[data-when]"))
    section.hidden = true
}

async function shell(): Promise<string> {
  const registration = await navigator.serviceWorker?.getRegistration(PAGE)
  if (registration?.waiting) return "a newer version waits for a restart"
  return registration?.active ? "kept on this device" : "not kept yet"
}

async function draw() {
  hide()
  const mine = look
  const status = await store.status()
  const [reserve, page, ready, edits, notes, persisted] = await Promise.all([
    store.hasReserve(),
    shell(),
    status.state === "open" ? readyCopy(store) : null,
    status.state === "open" ? store.edits() : [],
    status.state === "open"
      ? readRecords(store)
      : { records: [], conflicts: [] },
    navigator.storage.persisted().catch(() => false),
  ])
  if (mine !== look) return
  if (status.state !== "open") clear()
  facts = {
    Copy: status.state,
    "Opens until": status.expiresAt
      ? new Date(status.expiresAt).toLocaleString()
      : "not open",
    Download: ready ?? "not ready",
    "Waiting edits": String(status.waiting),
    "To decide": String(notes.conflicts.length),
    "Last sync": lastSync,
    Page: page,
    Connection: navigator.onLine ? "online" : "offline",
    "Room held for edits": reserve
      ? "yes"
      : ready
        ? "no, storage is running out"
        : "not yet",
    "Protected from clearing": persisted ? "yes" : "no",
    "Opened from": matchMedia("(display-mode: standalone)").matches
      ? "the Home Screen or Dock"
      : "a browser tab",
    Browser: navigator.userAgent,
  }
  element("facts").replaceChildren(
    ...Object.entries(facts).flatMap(([name, value]) => {
      const [term, detail] = [
        document.createElement("dt"),
        document.createElement("dd"),
      ]
      term.textContent = name
      detail.textContent = value
      return [term, detail]
    })
  )
  for (const section of document.querySelectorAll<HTMLElement>("[data-when]"))
    section.hidden = !section.dataset.when!.split(" ").includes(status.state)
  element("edits").replaceChildren(...edits.map(editItem))
  element("conflicts").replaceChildren(
    ...notes.conflicts.map((conflict) => conflictItem(store, conflict, attempt))
  )
  showRecords(element("records"), store, notes.records, attempt)
  clearTimeout(expiry)
  if (status.expiresAt)
    // A longer wait than a timer takes; it looks again and waits on.
    expiry = setTimeout(
      show,
      Math.min(Math.max(status.expiresAt - Date.now(), 0) + 50, 2 ** 31 - 1)
    )
}

function show() {
  draw().catch((error: unknown) => {
    // Locked between two of its reads: draw it as it is now.
    if (error instanceof DeviceLockedError) show()
    else {
      clear()
      say(`This device cannot keep a copy: ${String(error)}`)
    }
  })
}

function problem(error: unknown): string {
  if (error instanceof SignedOutError) return "The session has ended. Sign in."
  if (error instanceof StorageFullError)
    return "There is too little storage on this device. Earlier edits are safe."
  if (error instanceof EditTooLongError)
    return "This note is too long to sync, so it was not saved."
  if (error instanceof RecordChangedError)
    return "This note changed again, so nothing was decided. Choose again."
  if (error instanceof DeviceLockedError) return "The copy is locked. Sign in."
  return "The server could not be reached."
}

async function attempt(button: HTMLButtonElement, act: () => Promise<string>) {
  button.disabled = true
  say("Working…")
  try {
    say(await act())
  } catch (error) {
    say(problem(error))
  }
  button.disabled = false
  show()
}

function press(id: string, act: () => Promise<string>) {
  const button = element<HTMLButtonElement>(id)
  button.addEventListener("click", () => attempt(button, act))
}

async function syncNow(): Promise<string> {
  const outcome = await sync(store, askDeviceKey)
  lastSync = `${outcome}, ${new Date().toLocaleTimeString()}`
  return SYNCED[outcome]
}

const invented = function* () {
  for (let start = 0; start < RECORDS; start += 20)
    yield Object.fromEntries(
      Array.from({ length: 20 }, (_, index) => [
        `invented-${start + index}`,
        { text: `invented record ${start + index} `.repeat(RECORD_BYTES / 25) },
      ])
    )
}

press("sign-in", async () => {
  // Paid afterwards, it would end the session about to begin.
  await settleSignOut()
  window.location.assign(await startGitHubSignIn(PAGE))
  return "Opening GitHub…"
})
press("trust", async () => UNLOCKED[await store.unlock(askDeviceKey)])
press("download", async () => {
  // The browser may then not clear it when the device runs low.
  await navigator.storage.persist().catch(() => false)
  await download(store, `${RECORDS} records read back`, invented())
  return "Downloaded, and every record was read back."
})
press("save", async () => {
  const note = element<HTMLTextAreaElement>("note")
  await createRecord(store, { text: note.value, done: false })
  note.value = ""
  return "Saved on this device."
})
press("send", syncNow)
press("short", async () => {
  await store.unlock(async (device) => {
    const given = await askDeviceKey(device)
    return {
      ...given,
      expiresInSeconds: Math.min(given.expiresInSeconds, 120),
    }
  })
  return "This copy locks in two minutes, online or not."
})
press("sign-out", async () => {
  clear()
  await leaveDevice()
  return "Signed out."
})
press("copy", async () => {
  await navigator.clipboard.writeText(
    Object.entries(facts)
      .map(([name, value]) => `${name}: ${value}`)
      .join("\n")
  )
  return "Copied. It holds no note."
})

store.onChange((change) => {
  // Put away, it shows nothing. It looks again when it comes back.
  if (change === "changed" && document.hidden) return
  if (change === "locked") clear()
  show()
})
// A page put away or left asleep may come back after the session ended.
window.addEventListener("pagehide", conceal)
window.addEventListener("pageshow", show)
window.addEventListener("online", show)
window.addEventListener("offline", show)
document.addEventListener("visibilitychange", () =>
  document.visibilityState === "visible" ? show() : conceal()
)

const outcome = new URLSearchParams(window.location.search).get("sign-in")
if (outcome === "refused") say("That GitHub account cannot open this copy.")
else if (outcome === "failed") say("GitHub sign-in did not finish. Try again.")
window.history.replaceState(null, "", PAGE)

navigator.serviceWorker
  ?.register("/offline-check-worker.js", { scope: PAGE })
  .then((registration) => {
    const worker = registration.installing
    worker?.addEventListener("statechange", show)
  })
  .catch(() => say("This page could not be kept for offline use."))
show()
watchSession(store, askDeviceKey, () => void syncNow().then(show))
