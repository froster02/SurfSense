# Google Calendar availability

[ADR 0097](../adr/0097-calendar-availability.md) covers the read-only integration.

1. In your Google Cloud project enable Calendar API, configure the OAuth consent screen and add the intended Google account as a test user if required.
2. For the headless web app create a Web application client. Register the exact public callback URL, e.g. `http://127.0.0.1:4929/api/trackers/intelligence/calendar/oauth/finish` for the local web instance. A remote origin must use HTTPS and be allowed by the host configuration. Electron uses a Desktop client and dynamic loopback port with path `/trackers/intelligence/calendar/oauth/finish`.
3. Save the downloaded Google client JSON as `google-calendar-client.json` in the backend data directory (`SURFSENSE_LOCAL_DATA_DIR`). Keep the original JSON private, readable only by the app owner. Never put it in frontend settings, commits or logs. For Docker mount the file into the data directory. Use separate clients for separate runtimes.
4. Allow only the required network hosts for this connection. They are accounts.google.com, oauth2.googleapis.com, openidconnect.googleapis.com and www.googleapis.com. Network settings affect the whole installation. Disable proxy logging of callback query strings. The API omits OAuth callback lines from its access log.

The private router is under /trackers/intelligence/calendar (web adds /api). GET returns configuration and connection state. POST /connect starts a ten-minute one-use authorization with state and S256 PKCE. Only GET /oauth/finish accepts a browser callback outside the normal session. POST /availability requires the current connection. DELETE cancels pending sign-in and removes local tokens. Disabling personal intelligence also forgets the connection. Revoke Google-side access separately in your Google Account when desired.

Only the primary calendar is queried. [FreeBusy](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query) sends the current India day, timezone and primary identifier. Server validates full coverage and clips, rounds outwards and merges overlapping or touching intervals. It never saves the response. Credentials use existing installation encryption. Sign in again when the short-lived foreground token expires. Additional calendars, offline access and publishing require separate work.
