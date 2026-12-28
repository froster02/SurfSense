# ADR 0100: A device key from the server opens the offline copy

- **Status:** Accepted
- **Date:** 2026-12-27
- **Source:** The approved FrostOS roadmap, item 04: "Prove encrypted offline recovery." Codex approved a non-exportable browser device key on the same day, bound to the owner and the device and never outliving the session.

## Context

The owner's phone must work while the Mac is asleep, with study, health and money records on it. The roadmap asks for no second unlock on a trusted device, a lock on sign-out or expiry, and edits that survive the lock encrypted until the same GitHub account returns. A browser has no secure place of its own for a secret, and a session cookie cannot be checked without the server.

## Decision

1. **The server works the key out and does not store it.** It derives it from the install's secret, the owner's GitHub number and a random device number the browser made. Only a session that still holds gets it. A fresh sign-in gives the same key back, so locked edits open again.
2. **The browser keeps the key in a form scripts cannot export,** in IndexedDB, next to the records it encrypts with AES-GCM. No record, edit or key is written readable. Each record is bound to its owner and place.
3. **The device holds a sealed authorization:** owner, device, the session's end and the latest time seen. It is counted from before the question was sent, so it ends no later than the session. Missing, altered, expired, for another owner or device, or a clock set back by more than a minute: the device locks.
4. **A lock deletes the key and the authorization,** in every tab. Records and waiting edits stay encrypted. Every use reads the key again, and a lock that comes in between wins.
5. **Signing out works without a connection, and on a full device.** The device locks at once, and the server is told before the session is used again. What is still owed is also told by a missing entry, because a full device can only delete.
6. **Before each waiting edit is sent, the server is asked whether the session still holds.** If it was revoked, nothing more is sent and the device locks. It is asked as well whenever the connection or the page comes back. Only the server's own refusal locks; a server that cannot be reached does not.
7. **Another owner, or another installation's key, never replaces the copy.** It locks one that is open. The edits stay, encrypted and counted.
8. **The app's files are kept apart from the records,** in a cache named by version. Each file is held to its hash. An incomplete update leaves the last version in place, and an open page keeps its version until it closes.
9. **Room for edits is really taken.** A download first stores 5 MB of random bytes, and an edit on a full device takes their place. The browser's own figure cannot be used: Chromium reports [the same free space](https://groups.google.com/a/chromium.org/g/blink-dev/c/7q0YGQNVkjs/m/mpYkQVWpAQAJ) whatever the device has left.

This is a proof on a page of its own, with invented records. No tracker record is stored in a browser until that tracker's own roadmap item, and until the page has passed on the owner's iPhone.

## Consequences

- **A device that is offline cannot learn that it was signed out elsewhere.** "Sign out everywhere" reaches it when it next connects. Until then its copy opens up to the end of its session, at most 30 days after sign-in.
- The key's protection at rest is the device's own: its passcode and disk encryption. Someone who can run code as the owner, in the browser or on the device, can use an open copy. Not being able to export the key does not change that.
- A clock set back while the app is closed, to a moment after it was last used, is not noticed. The device then opens its copy for longer than the session.
- Losing the install's secret makes waiting edits on devices unreadable. Backups hold it, and a [recovery](../architecture/frostos-stack.md#recovery) keeps it.
- Record names, sizes and the number of waiting edits are visible on the device. Names must say nothing private.
- Edits not yet sent are lost with the device, or when its browser storage is cleared.

## Rejected

- **A passphrase or passkey for the copy:** the roadmap asks for no second unlock, and a forgotten passphrase would lose edits.
- **A key made in the browser:** a lock would have to delete it, and the edits with it, or keep it and not be a lock.
- **Deleting waiting edits at sign-out:** it loses work.
- **Trusting the cookie's age offline:** scripts cannot read it, and it says nothing about who signed in.
- **Caching replies from the API in the service worker:** they would be readable on disk.
