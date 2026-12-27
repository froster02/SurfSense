# Offline copy

How a browser keeps an encrypted copy and unsent edits while the Mac cannot be reached. Today it is a proof: one page, `/offline-check.html`, with invented records. No tracker uses it yet. It exists only in the Docker build and works only with [one GitHub account](docker-access.md#one-github-account).

**Code:** [`frontend/src/features/offline/`](../../surfsense_local/frontend/src/features/offline/), [`frontend/vite-plugins/offline-shell.ts`](../../surfsense_local/frontend/vite-plugins/offline-shell.ts), [`headless/access/device-key.ts`](../../surfsense_local/headless/access/device-key.ts)
**Decisions:** [ADR 0100](../adr/0100-a-device-key-from-the-server-opens-the-offline-copy.md)

## Opening and locking

```
signed in ──► POST /access/device-key {device} ──► key, owner, seconds left
          ──► key kept non-exportable + sealed authorization ──► open, also offline
sign-out, session over, clock set back, anything missing or altered
          ──► key and authorization deleted in every tab ──► locked, edits still encrypted
same owner signs in again ──► the same key ──► open, every edit there
```

| Answer of `/access/device-key` | When |
|---|---|
| 200 | The session holds. The key, the owner's number and the seconds left |
| 403 | No session, or one that ended or was signed out everywhere |
| 404 | The install does not use GitHub sign-in |
| 422 | The device number is malformed |

- **Checked at every use.** [`device-store.ts`](../../surfsense_local/frontend/src/features/offline/device-store.ts) reads the key and the authorization from disk each time and holds neither.
- **Sleep.** A timer may not run while a device sleeps, so the page hides what it shows when it is put away and checks again when it comes back.
- **Signing out offline** leaves a note in `localStorage`. [`AccessGate`](../../surfsense_local/frontend/src/features/access/access-gate.tsx) and the device key both end the server's session first, before anything opens.
- **Revoked elsewhere.** A disconnected device cannot be reached. It locks when it next asks the server, and at the latest when its session ends.

## Records and edits

- A record and the edit that changed it are written in one transaction, so a crash leaves both or neither.
- [`replay.ts`](../../surfsense_local/frontend/src/features/offline/replay.ts) sends edits in order. It asks the server about the session before each one, and forgets an edit only after it was accepted. The receiving side, operation numbers and conflicts belong to roadmap item 05.
- [`download.ts`](../../surfsense_local/frontend/src/features/offline/download.ts) marks a copy ready only after reading every record back.
- **A full device.** A download first sets 5 MB aside. An edit that finds no room takes it, and the page then says that storage is running out. When that is gone too, the edit is refused in words and earlier ones stay. Locking needs no room.

## The page itself

The build writes `offline-check-worker.js`, a service worker for that one page. It holds the page's own files and never a reply from `/api` or `/access`. A new version is taken whole or not at all, and starts once the page was closed.

## Check a device

Needs FrostOS running behind [Tailscale](frostos-stack.md#tailscale) and [GitHub sign-in](frostos-stack.md#github-sign-in). Use invented notes only. After each step press Copy the results and keep the text: it holds the browser and the state, never a note.

1. On the iPhone, open `https://<mac>.<tailnet>.ts.net/offline-check.html` in Safari and add it to the Home Screen. Open it from there: Safari and the Home Screen keep separate storage.
2. Sign in, press "I am signed in, open the copy", then Download. Wait for "200 records read back". Save a note.
3. Turn on Airplane Mode, close the app and open it again. The note must be there. Save a second one.
4. Restart the iPhone, still in Airplane Mode. Both notes must be there.
5. Press End this session in two minutes while online, go offline, lock the phone for three minutes and open the app. It must be locked, with two edits waiting.
6. Go online, sign in with another GitHub account: refused. Sign in as the owner: both notes are back.
7. Offline, press Sign out. Everything must be gone from the page. Online again, it must ask for GitHub.
8. Sign in, then on the Mac use Settings › Access › Sign out everywhere. On the iPhone press Rehearse sending: nothing is sent and it locks.
9. Leave the iPhone unused for eight days, then open it offline. The notes must still be there.
10. After an update of FrostOS, open it twice. The notes must still be there.

Repeat steps 1 to 8 on the Mac in Brave. Record the system and browser versions.

## Known gaps

- Not tried on an iPhone, in Safari or in Brave. The proof ran in Chromium only, so nothing here may be called ready for the iPhone.
- The app itself does not open offline. Only the check page does.
- A clock set back while the app is closed, to a time after its last use, is not noticed.
