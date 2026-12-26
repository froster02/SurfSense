import { useState } from "react"

// Only the choice is stored, never an amount.
const AMOUNTS_KEY = "surfsense:tracker-amounts:v1"

function readHidden(): boolean {
  try {
    return localStorage.getItem(AMOUNTS_KEY) === "hidden"
  } catch {
    return false
  }
}

/** Whether money is masked on every tracker page, remembered on this device. */
export function useAmountsHidden() {
  const [hidden, setHidden] = useState(readHidden)
  const toggle = () => {
    const next = !hidden
    setHidden(next)
    try {
      localStorage.setItem(AMOUNTS_KEY, next ? "hidden" : "shown")
    } catch {
      // Private browsing and full disks throw.
    }
  }
  return [hidden, toggle] as const
}
