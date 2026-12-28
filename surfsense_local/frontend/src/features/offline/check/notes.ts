import type { DeviceStore, WaitingEdit } from "../device-store"
import {
  deleteRecord,
  editRecord,
  resolveConflict,
  type Side,
} from "../sync/change-record"
import type { Fields, LocalNote, Operation } from "../sync/operation"
import type { Conflict, ShownRecord } from "../sync/synced-records"

type Attempt = (
  button: HTMLButtonElement,
  act: () => Promise<string>
) => Promise<void>

const words = ({ text, done }: Fields) =>
  `${String(text ?? "")}${done ? " (done)" : ""}`

function button(label: string, attempt: Attempt, act: () => Promise<string>) {
  const made = document.createElement("button")
  made.type = "button"
  made.textContent = label
  made.addEventListener("click", () => void attempt(made, act))
  return made
}

export function editItem({ value, local }: WaitingEdit): HTMLLIElement {
  const { kind, set } = value as Operation
  const { seen } = local as LocalNote
  const item = document.createElement("li")
  item.textContent =
    kind === "delete" ? `Delete: ${words(seen)}` : words({ ...seen, ...set })
  return item
}

export function conflictItem(
  store: DeviceStore,
  conflict: Conflict,
  attempt: Attempt
): HTMLLIElement {
  const { operation, seen, theirs, fields } = conflict
  const mine =
    operation.kind === "delete"
      ? "deleted"
      : words({ ...(fields ? theirs.fields : seen), ...operation.set })
  const item = document.createElement("li")
  const [here, there] = [
    document.createElement("p"),
    document.createElement("p"),
  ]
  here.textContent = `On this device: ${mine}`
  there.textContent = `In FrostOS: ${theirs.deleted ? "deleted" : words(theirs.fields)}`
  const decide = (side: Side) => async () =>
    (await resolveConflict(store, conflict, side))
      ? "Decided. It is sent with the next sync."
      : "This was already decided in another tab."
  item.append(
    here,
    there,
    button("Keep this device’s", attempt, decide("mine")),
    button("Keep FrostOS’s", attempt, decide("theirs"))
  )
  return item
}

function recordItem(
  store: DeviceStore,
  record: ShownRecord,
  attempt: Attempt
): HTMLLIElement {
  const item = document.createElement("li")
  const [text, done] = [
    document.createElement("input"),
    document.createElement("input"),
  ]
  text.value = String(record.fields.text ?? "")
  text.autocomplete = "off"
  text.setAttribute("aria-label", "Text")
  done.type = "checkbox"
  done.checked = record.fields.done === true
  const label = document.createElement("label")
  label.append(done, " Done")
  for (const input of [text, done])
    input.addEventListener("input", () => (item.dataset.typing = ""))
  const finish = (act: () => Promise<void>, said: string) => async () => {
    await act()
    delete item.dataset.typing
    return said
  }
  item.append(
    text,
    label,
    button(
      "Save",
      attempt,
      finish(
        () =>
          editRecord(store, record, { text: text.value, done: done.checked }),
        "Saved on this device."
      )
    ),
    button(
      "Delete",
      attempt,
      finish(() => deleteRecord(store, record), "Deleted on this device.")
    )
  )
  item.dataset.id = record.id
  item.dataset.shown = JSON.stringify([record.version, record.fields])
  return item
}

/** A note being changed stays as it is, and is compared with what it showed. */
export function showRecords(
  list: HTMLElement,
  store: DeviceStore,
  records: ShownRecord[],
  attempt: Attempt
) {
  const before = new Map(
    [...list.querySelectorAll<HTMLLIElement>("li")].map((item) => [
      item.dataset.id,
      item,
    ])
  )
  const items = records.map((record) => {
    const item = before.get(record.id)
    const unchanged =
      item?.dataset.shown === JSON.stringify([record.version, record.fields])
    if (item && (unchanged || item.dataset.typing !== undefined)) return item
    return recordItem(store, record, attempt)
  })
  // Deleted elsewhere while it is being changed: saving it will ask.
  for (const item of before.values())
    if (item.dataset.typing !== undefined && !items.includes(item))
      items.push(item)
  // Moving an element takes the focus from it.
  if (
    items.length !== list.children.length ||
    items.some((item, at) => item !== list.children[at])
  )
    list.replaceChildren(...items)
}
