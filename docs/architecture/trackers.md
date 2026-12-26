# Trackers

The sidebar's Trackers group opens native pages in the main column: an Overview and one page per tracker. Tracking works without a model. The four sources retain their own business data. This integration polls their APIs. It does not import private documents into SurfSense search or chat.

## Study dossier details

GET /trackers/study?include_details=true adds values.total and values.topics. Each topic has a name, completed count and items with id, title, difficulty, mustDo and completed. Missing cloud progress returns only a null completed count. The mapping follows google-ae-sprint 9a02590 index.html. IDs are positions in that page. Out-of-range IDs fail closed, but a reorder with unchanged IDs cannot be detected from the progress record. After any change to the source page, check the mapping by running the Study tests with STUDY_SPRINT_INDEX set to the path of its index.html. A lasting fix belongs in the source: store progress under a stable question key instead of a position. The default request is unchanged. This is a private, read-only endpoint. No data goes to chat.

## Connect

Use your own build. The original project's published images lack the Trackers panel. Keep SurfSense sign-in enabled and use a private single-owner instance. Everyone with access to that instance can see the summaries and submit gym sessions. On a remote device use a trusted HTTPS origin.

1. Open Trackers and select Connect for one card at a time. Approve only the expected tracker host in the SurfSense network dialog.
2. For Study Sprint, Sentry Health and Expense Filer, enter the corresponding Supabase project reference (the 20 characters preceding .supabase.co) and its publishable or legacy anon key. Never enter a service role or secret key. Each project needs its existing GitHub login provider, user access and owner-only row policies.
3. Add the exact redirect displayed on that card to the project's permitted Auth redirect URLs. Avoid wildcards. Open the GitHub sign-in link in any browser on the machine that can reach the redirect. The code verifier expires after ten minutes. Starting another connection replaces the pending one. Desktop ports can change after restarting. For Docker, use 127.0.0.1 on the host or a trusted HTTPS origin. After returning, refresh the card.
4. For LeetcodeAgain, supply a dedicated owner API key accepted by its reviews API. The source currently issues a 30-day key through its authenticated extension session route. The panel does not generate keys or reuse browser session cookies. Obtain a dedicated key through the owner-controlled app. If unavailable, leave this card disconnected. Reconnect on expiry.
5. Disconnect removes the local encrypted credential. Revoke the session in its issuing service too if needed. Disabling the host under Settings / Network blocks subsequent sync. Credentials use the existing SurfSense installation secret and are stored in the data directory under trackers. Back up and protect the data directory and installation secret separately.

## Pages

The Trackers group in the sidebar lists Overview, Study, LeetCode, Health, Gym and Expenses. Choosing a page replaces the chat in the main column; choosing a chat, New chat or Back to chat returns to it. The chat stays mounted behind the pages, so a streaming reply keeps running. Each page keeps the cards mounted and shows only its own. Gym is a page over the Health connection: it reads Health once, shows this week's workouts and the logging form. Overview shows all four cards.

A card reads and polls only while its page shows it. Opening a page reuses a read made within the last minute; Refresh all always reads. Only one read per card runs at a time. Leaving a page cancels that card's pending read, and a stale read never overwrites a newer one. A save or disconnect already sent is not cancelled, so its result still shows. A saved workout outdates every earlier Health read: the card reads again at once if it is showing, otherwise when Health, Gym or Overview next opens. A connection form closes when the owner leaves its page, so the credential is not kept in the DOM. The gym draft is kept across pages. The apps themselves are not framed: claude.ai, LeetcodeAgain and Sentry Health refuse framing, and the browser keeps a framed app's sign-in and storage apart from its own window, so progress ticked there would not match.

## Links

A tracker with no API to poll gets a button on the Overview page that opens it in its own app. The list is `trackers/links.json` in the data directory: an array of `{"title", "url"}`, https only, twelve at most. An optional `"source"` of study, leetcode, health or expenses puts the link on that tracker's page instead of the Overview. It is personal, so it stays out of git. Edit the file and reopen the panel. No values are read from these pages.

## Expense analytics details

GET /trackers/expenses?include_details=true adds values.categories, daily, weekly and monthly. All amounts are integer paise. Days and Monday weeks cover the selected India calendar month (the current month only). The first week can have a prior-month label. Monthly totals cover up to six months including the current month. Missing periods are omitted. Every Expense Filer label is kept, and any other label becomes Other. Merchant names, accounts, notes and row IDs are excluded. The ordered merchant rules also apply to the default summary, where they can change which rows count as cash withdrawals and so correct its total. The default request is unchanged. This is a private, read-only endpoint. No data goes to chat.

## Scope and accuracy

- Study reads user_progress for the dossier page only. Browser-only changes are invisible until the study app signs in and syncs.
- LeetcodeAgain reads /api/reviews. Counts reflect the stored review queue and mastery flags. Overdue work is included. Raw notes and solutions do not reach the panel.
- Health reads health_load from Monday onward. Steps reflect the latest source import, which can lag behind a device. Manual workouts come from the check-in gym array. Logging uses the separately reviewed health_append_gym function. Install it only after owner approval and backup. Review the day, type and minutes before confirming. A retry of the same draft reuses its ID. If uncertain, refresh and check the result before starting a different draft. Older health clients can overwrite whole check-ins. Refresh before editing on another device.
- Expense Filer reads owner-visible monthly rows, hand entries, marks, rules and preferences. The server computes current-month account spending in paise, offsets cash entries against withdrawals within 31 days and excludes transfers, card settlements, investments and partner-paid purchases. A refund credit is not a negative debit. Compare with unfiltered source receipts before relying on totals. The adapter is a port of the source rules and does not calculate income, balances or shared debt.
- Times are India local. Updated means the time of a successful request, not the last wearable import. No value means unavailable. Each visible card on an open page checks once a minute and on tab return; pages that are not open make no requests. Failed reads clear totals. Opening a page reads only the sources it shows, and only when their last read is over a minute old. Refresh all always reads.

## Health and sleep details

GET /trackers/health?include_details=true adds values.lastImportAt and values.days, oldest first through today in India. Each day contains day, steps, asleepMinutes and sleepStatus (recorded, corrected, pending or missing). Use the source wake date. Ignore naps, prefer the marked main night and break ties by duration. Use source minutes unless saved corrections require five-minute slots. A correction is cut to the recorded night plus 90 minutes on each side, as in Sentry Health. One that no longer overlaps the night gives missing, where Sentry Health shows zero. lastImportAt is when Sentry Health last imported from Google. It is neither the request time nor the time of the latest measurement. Unsynced phone edits are unavailable. The default request is unchanged. This is a private, read-only endpoint. No data goes to chat.

## Boundaries

The local API exposes GET /trackers/{source} for a summary, POST to connect and DELETE to forget. Sources are study, leetcode, health and expenses. The browser callback is /trackers/oauth/finish. It needs no SurfSense session, because the redirect from Supabase is cross-site and the session cookie is SameSite=Strict. The pending PKCE verifier guards it. GET /trackers/links returns the links. POST /trackers/health/gym requires an explicit confirmation flag, today's date and a retry ID. Docker prefixes the routes with /api. All upstream targets are fixed or constrained to Supabase project hosts. Data requests name the public schema, because a project may expose others first. The backend checks network consent, rejects third-party redirects and keeps source payloads out of response errors. Tests use invented records.

## LeetCode due queue

The detail view can request `GET /trackers/leetcode?include_details=true` through the existing private API. Docker prefixes the path with `/api`. Use this request instead of fetching the summary twice. A live response adds `values.queue` beside the existing counts. A row looks like this.

```json
{"slug":"example-problem","title":"Example Problem","dueDate":"2026-12-24"}
```

The queue includes all unmastered problems due through today in India, oldest due time first and then by slug, which is the order LeetcodeAgain shows. Problems tagged as a friend's are left out of the queue and of all three counts, as in the source's own due list. One unreadable row makes the whole read unavailable, because a shorter list would look like less work. The source sets the due dates: 7, 14 and 21 days for problems first solved before 23 December 2026, and 1, 3, 7, 14 and 30 days after that. Show the first three and let the owner expand the rest. An empty list means nothing is due. A missing list means detail was not requested or is unsupported. No notes, owner fields, source URLs or credentials are returned. Reading the queue never advances a review. The UI is a separate change.

## Known gaps

Full personal account verification, historical reconciliation and mobile device testing are pending. Source applications still handle study edits, LeetCode submissions and transaction entry. No general background daemon or shared-login migration is included.
- Overview is still the four summary cards, not the action-first priority list.
- Study, LeetCode, Health and Expenses pages show summaries only. They do not request include_details yet.
- Gym lists this week only, because the health read starts on Monday. Older workouts need a wider read.
- The selected page is not kept across a reload; the app opens on the chat.
- The dashboard shell has a minimum width of 1168 px, so a phone-width browser in Docker mode cannot fit it. Light and dark modes are not browser-verified.
