# Offline copy

How a browser keeps an encrypted copy and unsent edits while the Mac cannot be reached. Today it is a proof: one page, `/offline-check.html`, with invented records. No tracker fills it yet; the [Study page](study-store.md#on-the-study-page) can show a copy of its own. It exists only in the Docker build and works only with [one GitHub account](docker-access.md#one-github-account).

**Code:** [`frontend/src/features/offline/`](../../surfsense_local/frontend/src/features/offline/), [`frontend/vite-plugins/offline-shell.ts`](../../surfsense_local/frontend/vite-plugins/offline-shell.ts), [`headless/access/device-key.ts`](../../surfsense_local/headless/access/device-key.ts)
**Decisions:** [ADR 0100](../adr/0100-a-device-key-from-the-server-opens-the-offline-copy.md)

## Opening and locking

```
signed in ──► POST /access/device-key {device} ──► key, owner, seconds left
          ──► key kept non-exportable + sealed authorization ──► open, also offline
sign-out, session over, refused by the server, another owner or key,
clock set back, anything missing or altered
          ──► key and authorization deleted in every tab ──► locked, edits still encrypted
same owner signs in again ──► the same key ──► open, every edit there
```

| Answer of `/access/device-key` | When |
|---|---|
| 200 | The session holds. The key, the owner's number and the seconds left |
| 403 | No session, or one that ended or was signed out everywhere |
| 404 | The install does not use GitHub sign-in |
| 422 | The device number is malformed |

The device takes 401, 403 and 404 as a refusal and locks every tab. No connection, a timeout, a 5xx or a reply in another form says nothing about the session, and the copy stays as it was.

- **Checked at every use.** [`device-store.ts`](../../surfsense_local/frontend/src/features/offline/device-store.ts) reads the key and the authorization from disk each time and holds neither.
- **Sleep.** A timer may not run while a device sleeps, so the page hides what it shows when it is put away and checks again when it comes back.
- **Coming back.** [`watch-session.ts`](../../surfsense_local/frontend/src/features/offline/watch-session.ts) asks the server when the page opens, the connection returns or the page is looked at again, and every minute while it is visible. It never opens a locked copy and never moves its end.
- **Another owner or another installation's key** locks an open copy too, and keeps its edits for the right owner.
- **Signing out offline** is noted twice: in `localStorage`, and in the device store by a deletion, which needs no room. Either one is enough to lock the copy and to keep it locked. [`AccessGate`](../../surfsense_local/frontend/src/features/access/access-gate.tsx) and the device key both end the server's session first, before anything opens.
- **On screen.** A lock from any cause and any tab also empties a note still being typed. A page put away shows nothing until it was checked again.
- **Revoked elsewhere.** A disconnected device cannot be reached. It locks when it next reaches the server, and at the latest when its session ends.

## Records and edits

- A record and the edit that changed it are written in one transaction, so a crash leaves both or neither.
- Waiting edits are sent by the [sync](offline-sync.md). It asks the server about the session before each one, and an edit leaves the device only in the write that keeps the server's answer.
- [`download.ts`](../../surfsense_local/frontend/src/features/offline/download.ts) marks a copy ready only after reading every record back. One tab downloads at a time: a browser lock is held from taking Ready back until it is said again, so Ready never stands for two downloads' records. A second download waits, and starts when the first one ends, fails or its tab is closed. Edits are saved and sent meanwhile.
- **A full device.** A download first sets 5 MB aside. An edit that finds no room takes it, and so does the server's answer to one, and the page then says that storage is running out. When that is gone too, the edit is refused in words and earlier ones stay. Locking needs no room.

## The page itself

The build writes `offline-check-worker.js`, a service worker for that one page. It holds the page's own files and never a reply from `/api` or `/access`. A new version is taken whole or not at all, and starts once the page was closed.

## Check it in Chromium

[`surfsense_local/acceptance/`](../../surfsense_local/acceptance/) drives the built page against the real access service, with invented accounts. `frostos-offline.yml` runs it on pull requests.

```bash
(cd surfsense_local/frontend && pnpm install && VITE_API_BASE=/api VITE_SURFSENSE_RUNTIME=docker VITE_SURFSENSE_VERSION="$(cat ../VERSION)" pnpm build)
(cd surfsense_local/acceptance && pnpm install && pnpm run browser && pnpm test)
```

`FROSTOS_DIST` points it at another build.

## Check a device

Needs FrostOS running behind [Tailscale](frostos-stack.md#tailscale) and [GitHub sign-in](frostos-stack.md#github-sign-in). Use invented notes only. After each step press Copy the results and keep the text: it holds the browser and the state, never a note.

1. On the iPhone, open `https://<mac>.<tailnet>.ts.net/offline-check.html` in Safari and add it to the Home Screen. Open it from there: Safari and the Home Screen keep separate storage.
2. Sign in, press "I am signed in, open the copy", then Download. Wait for "200 records read back". Save a note.
3. Turn on Airplane Mode, close the app and open it again. The note must be there. Save a second one.
4. Restart the iPhone, still in Airplane Mode. Both notes must be there.
5. Press End this session in two minutes while online, go offline, lock the phone for three minutes and open the app. It must be locked, with two edits waiting.
6. Go online, sign in with another GitHub account: refused. Sign in as the owner: both notes are back.
7. Offline, press Sign out. Everything must be gone from the page. Online again, it must ask for GitHub.
8. Sign in, then on the Mac use Settings › Access › Sign out everywhere. The iPhone must lock by itself within a minute of being looked at.
9. Leave the iPhone unused for eight days, then open it offline. The notes must still be there.
10. After an update of FrostOS, open it twice. The notes must still be there.

Repeat steps 1 to 8 on the Mac in Brave. Record the system and browser versions.

## Known gaps

- Not tried on an iPhone, in Safari or in Brave. The proof ran in Chromium only, so nothing here may be called ready for the iPhone.
- After an update that changes the device's database, the page kept from before cannot open it: once the updated app was opened, the check page must be loaded online and opened again. Nothing is lost meanwhile.
- The app itself does not open offline. Only the check page does.
- A clock set back while the app is closed, to a time after its last use, is not noticed.
