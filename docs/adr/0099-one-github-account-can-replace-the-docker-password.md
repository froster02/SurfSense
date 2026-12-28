# ADR 0099: One GitHub account can replace the Docker password

- **Status:** Accepted
- **Date:** 2026-12-27
- **Source:** The approved FrostOS roadmap, item 03: "Allow only the verified GitHub account ID for froster02." Codex approved GitHub as the only sign-in for FrostOS on the same day.

## Context

[ADR 0074](0074-docker-sign-in-is-a-surfsense-page-that-caddy-enforces.md) gives a Docker install one password, created by whoever opens it first. FrostOS holds health, money and study records, is opened from a phone, and connects accounts that all sign in with GitHub. A password says that someone knows it, not who they are.

## Decision

1. **`SURFSENSE_AUTH=github` is a third way to sign in,** beside a password and none. It replaces the password: the password routes answer 409. Other installs keep the default. The FrostOS stack fixes it, with the owner's number, so no setting there brings back a password or turns sign-in off.
2. **The account is its permanent number.** A login can be renamed and taken by someone else, and an email or a name is anyone's to show.
3. **A missing or wrong setting stops the start.** It never falls back to a password or to no sign-in.
4. **The web flow with `state` and PKCE.** Each start is kept in memory, tied to the browser by a cookie, used once and gone after ten minutes. No scope is asked.
5. **The token is used once and not kept.** SurfSense asks GitHub who signed in, and nothing later.
6. **One address, `SURFSENSE_ORIGIN`.** The cookie, GitHub's return and later the offline copy belong to one origin. A sign-in begun on another name is sent there. It also tells the app it is on HTTPS when Tailscale ends HTTPS before Caddy.
7. **Sessions as in ADR 0074,** under a key derived for that account, so a password's session or another account's does not pass. "Sign out everywhere" ends them all, which a changed password does elsewhere. Recovery from a backup ends them all too: otherwise an older copy would bring back a session signed out since. The secret that encrypts provider keys is not changed for it.
8. **A tracker's account needs proof that it is the same person.** After its sign-in, the source is asked for the account's identities. One must be GitHub with the owner's number. The email and the profile the account holder can edit are ignored. Without proof nothing is saved, and an account saved without it is not read.

## Consequences

- Removing SurfSense's access on GitHub stops the next sign-in, not a session already open. "Sign out everywhere" or 30 days end those.
- GitHub must be reachable to sign in, not to keep using a session.
- The owner registers their own GitHub OAuth app. Its secret reaches the access service only, never the API, a worker or a browser.
- Losing the GitHub account locks the app until the server's setup is changed. The data stays on the Mac.
- LeetcodeAgain's key does not say whose it is, so it is accepted as before. Its records are matched to the GitHub number when they move, in roadmap item 12.

## Rejected

- **GitHub behind the password:** two sign-ins on a phone, and the weaker one adds nothing.
- **Supabase as the sign-in:** the app would depend on a service the roadmap retires.
- **GitHub's device flow:** it can be started by someone else and approved by mistake.
- **Keeping the token to notice a revoked grant:** a lasting credential, and offline use could not check it.
- **Tailscale's identity headers:** they name a tailnet account, and any process on the Mac could send them.
