/** What lets this device open its copy without the server. Kept sealed. */
export type Authorization = {
  owner: number
  device: string
  expiresAt: number
  /** The latest time this device was known to have reached. */
  seenAt: number
}

// A clock corrected by the network moves by less than this.
const CLOCK_SLACK_MS = 60_000

export function holds(
  authorization: Authorization,
  owner: number,
  device: string,
  now: number
): boolean {
  return (
    authorization.owner === owner &&
    authorization.device === device &&
    // A clock set back would stretch the session past its end.
    now >= authorization.seenAt - CLOCK_SLACK_MS &&
    Math.max(now, authorization.seenAt) < authorization.expiresAt
  )
}
