# Trackers

The sidebar's Trackers group opens native pages in the main column: an Overview and one page per tracker. Tracking works without a model. The four sources retain their own business data. This integration polls their APIs. It does not import private documents into SurfSense search or chat. Working out facts across trackers is a separate feature with its own permission: [personal intelligence](personal-intelligence.md).

## Study dossier details

GET /trackers/study?include_details=true adds values.total and values.topics. Each topic has a name, completed count and items with id, title, difficulty, mustDo and completed. Missing cloud progress returns only a null completed count. The mapping follows google-ae-sprint 9a02590 index.html. IDs are positions in that page. Out-of-range IDs fail closed, but a reorder with unchanged IDs cannot be detected from the progress record. After any change to the source page, check the mapping by running the Study tests with STUDY_SPRINT_INDEX set to the path of its index.html. A lasting fix belongs in the source: store progress under a stable question key instead of a position. The default request is unchanged. This is a private, read-only endpoint. No data goes to chat.

## Connect

Use your own build. The original project's published images lack the Trackers panel. Keep SurfSense sign-in enabled and use a private single-owner instance. Everyone with access to that instance can see the summaries and submit gym sessions. On a remote device use a trusted HTTPS origin.

1. Open Trackers, choose a tracker and select Connect. With nothing connected, Overview lists the four sources with a Set up button each. Approve only the expected tracker host in the SurfSense network dialog.
2. For Study Sprint, Sentry Health and Expense Filer, enter the corresponding Supabase project reference (the 20 characters preceding .supabase.co) and its publishable or legacy anon key. Never enter a service role or secret key. Each project needs its existing GitHub login provider, user access and owner-only row policies.
3. Add the exact redirect displayed on that page to the project's permitted Auth redirect URLs. Avoid wildcards. Open the GitHub sign-in link in any browser on the machine that can reach the redirect. The code verifier expires after ten minutes. Starting another connection replaces the pending one. Desktop ports can change after restarting. For Docker, use 127.0.0.1 on the host or a trusted HTTPS origin. After returning, select Check sign-in.
   Where one GitHub account signs in to SurfSense ([Docker access](docker-access.md#one-github-account)), the source must show that the account belongs to it ([`ownership.py`](../../surfsense_local/backend/modules/trackers/ownership.py)): a GitHub identity with the owner's number, in the source's own record. The email and the editable profile are ignored. Another account is refused and leaves the connected one in place. An account saved without that proof shows as expired and is not read or written until it signs in again.
4. For LeetcodeAgain, supply a dedicated owner API key accepted by its reviews API. The source currently issues a 30-day key through its authenticated extension session route. The panel does not generate keys or reuse browser session cookies. Obtain a dedicated key through the owner-controlled app. If unavailable, leave LeetCode disconnected. Reconnect on expiry.
5. Disconnect removes the local encrypted credential. Revoke the session in its issuing service too if needed. Disabling the host under Settings / Network blocks subsequent sync. Credentials use the existing SurfSense installation secret and are stored in the data directory under trackers. Back up and protect the data directory and installation secret separately.

## Pages

The Trackers group in the sidebar lists Overview, Study Sprint, LeetCode, Health & Sleep, Gym and Expenses. The original app names (LeetcodeAgain, Sentry Health, Expense Filer) appear in the connection line at the foot of a page, in setup and in source notes. Choosing a page replaces the chat in the main column; choosing a chat, New chat or Back to chat returns to it. The chat stays mounted behind the pages, so a streaming reply keeps running.

| Page | Shows |
|---|---|
| Overview | Today's priorities, a snapshot per tracker, connections that need attention. One failing source never hides another |
| Study Sprint | Progress, the next three questions, every topic with search and filters. Read-only: progress is marked in Study Sprint. In FrostOS also the goals [this device keeps](study-store.md#on-the-study-page) |
| LeetCode | The first three due problems in the server's order, the whole queue with search, filter and sort, mastery |
| Health & Sleep | Latest sleep with its date, seven days of sleep and steps, sleep, steps and workouts by date |
| Gym | This week Monday to Sunday, by day and by type, and the logging form. It is a page over the Health connection. Below it, [exercise suggestions](exercises.md), which need no connection |
| Expenses | This month, days, categories, weeks, up to six months. Amounts can be hidden |

**Priorities are fixed rules, not AI** ([`priorities.ts`](../../surfsense_local/frontend/src/features/trackers/overview/priorities.ts)): expired sign-ins, due reviews, the next question, a workout if none is recorded today, the latest sleep, this month's spending. Each gives its reason and opens a native page. The next question is a pending must-do, then one in a topic already begun, then source order.

**Reading** ([`use-tracker-source.ts`](../../surfsense_local/frontend/src/features/trackers/use-tracker-source.ts)). Every read sends `include_details=true`, Overview included: each snapshot shows a detail field, the source is asked the same way, and opening a page then reuses the read. A source is read and polled, once a minute, only while an open page shows it and the tab is visible. Within one look (next paragraph) a page reuses a read made within the last minute. The next poll is due one minute after the last response. Returning after 50 seconds leaves 10 seconds until that poll. Its refresh button and Refresh all always read. One read per source runs at a time: its refresh and retry buttons are switched off meanwhile but keep the keyboard focus. Refresh all is never switched off; it cancels the reads under way and starts new ones. Leaving a page cancels its read. A disconnect or a save already sent is not cancelled. A saved workout outdates earlier Health reads for all three pages that use them. An expired sign-in, refused network access and an unfinished sign-in are not polled.

**One look** ([`use-viewing.ts`](../../surfsense_local/frontend/src/features/trackers/use-viewing.ts)). Another tab, device or client can disconnect or replace an account, and nothing tells this window. So what was read counts only for the look it was read in. A look ends when the owner goes to the chat, hides the tab or changes network access here, and at midnight in India. The next look renders nothing of the last one, not for a frame, until the source has answered again; an answer still on its way is discarded. Moving between tracker pages does not end a look. While a page stays open the poll finds an outside change within a minute. A source that no open page has checked for a minute is let go, and its count in the sidebar with it.

**The day** is India's, by this device's clock, checked every second while a look lasts. That covers a hidden tab, a sleeping computer and a changed clock. Dates on a page come from the reply's own time, so if the server is still on yesterday the page says yesterday, and that reply is not reused.

**Accounts.** A live reply names its connection with a random id, made when the account is connected and kept when its tokens refresh. It says nothing about the account. When it changes, or the account ends, the workout being logged, the queue search and the topic filters go too. A workout can reach confirmation only with the connection ID from its Health reading. The server checks that ID under the Health lock before refreshing credentials or calling the source. A reply without an id counts as a new account in every look.

**What stays on screen.** Replies are checked field by field ([`tracker-readings.ts`](../../surfsense_local/frontend/src/features/trackers/tracker-readings.ts)): money and counts are whole and not negative, dates exist, weeks start on Monday, times carry an offset, a night's status fits its minutes, and totals the API guarantees agree. A reply that fails is reported on that tracker alone and shows nothing of itself. When a refresh fails within a look because the source, SurfSense or the reply is at fault, the last values stay with a notice naming their time, because nothing withdrew them. An expired sign-in, a disconnect or refused network access clears them at once, and a lost SurfSense session [locks the whole app](docker-access.md#when-a-request-is-refused). Values live in memory only. The one stored item is `surfsense:tracker-amounts:v1`, the choice to hide amounts.

**Hidden amounts** covers every rupee figure in text, tables, chart readouts and accessible names, on Overview too. Percentages, purchase counts and bar lengths stay.

**Search and filters** look and work alike on every list ([`filter-bar.tsx`](../../surfsense_local/frontend/src/features/trackers/filter-bar.tsx), [`search-match.ts`](../../surfsense_local/frontend/src/features/trackers/search-match.ts)). A search finds every word in any order. The number of rows left is announced after each change, and Clear filters puts the focus back in the search. What is typed stays in memory: it is not part of SurfSense search.

**Forms.** A connection form closes when the owner leaves its page, so the key is not kept in the DOM; the project reference, which is not secret, is kept in memory. The gym draft survives a change of page and a failed save. After midnight it keeps the type and minutes and asks for a new review.

**Layout.** While a tracker page is open the right panel steps aside, below 1024 px the sidebar does too, and below 640 px the workspace rail; a page list in the page's header takes the sidebar's place. No stored preference changes, and the chat returns as it was. The due count beside LeetCode in the sidebar comes from reads the pages made; nothing is requested for it.

The apps themselves are not framed: claude.ai, LeetcodeAgain and Sentry Health refuse framing, and the browser keeps a framed app's sign-in and storage apart from its own window, so progress ticked there would not match.

## Links

A tracker with no API to poll gets a button on the Overview page that opens it in its own app. The list is `trackers/links.json` in the data directory: an array of `{"title", "url"}`, https only, twelve at most. An optional `"source"` of study, leetcode, health or expenses puts the link on that tracker's page instead of the Overview. It is personal, so it stays out of git. Edit the file and reopen the panel. No values are read from these pages.

## Expense analytics details

GET /trackers/expenses?include_details=true adds values.categories, daily, weekly and monthly. All amounts are integer paise. Days and Monday weeks cover the selected India calendar month (the current month only). The first week can have a prior-month label. Monthly totals cover up to six months including the current month. Missing periods are omitted. Every Expense Filer label is kept, and any other label becomes Other. Merchant names, accounts, notes and row IDs are excluded. The ordered merchant rules also apply to the default summary, where they can change which rows count as cash withdrawals and so correct its total. The default request is unchanged. This is a private, read-only endpoint. No data goes to chat.

## Scope and accuracy

- Study reads user_progress for the dossier page only. Browser-only changes are invisible until the study app signs in and syncs.
- LeetcodeAgain reads /api/reviews. Counts reflect the stored review queue and mastery flags. Overdue work is included. Raw notes and solutions do not reach the panel.
- Health reads health_load from Monday onward. Steps reflect the latest source import, which can lag behind a device. Manual workouts come from the check-in gym array. Logging uses the separately reviewed health_append_gym function. Install it only after owner approval and backup. Review the day, type and minutes before confirming. A retry of the same draft reuses its ID. If uncertain, refresh and check the result before starting a different draft. Older health clients can overwrite whole check-ins. Refresh before editing on another device.
- Expense Filer reads owner-visible monthly rows, hand entries, marks, rules and preferences. The server computes current-month account spending in paise, offsets cash entries against withdrawals within 31 days and excludes transfers, card settlements, investments and partner-paid purchases. A refund credit is not a negative debit. Compare with unfiltered source receipts before relying on totals. The adapter is a port of the source rules and does not calculate income, balances or shared debt.
- Averages say what they are over: sleep over the nights recorded, steps over full days without today, spending over all calendar days of the month so far. Only complete months are compared. The first and last week of a month are labelled when partial.
- Times are India local, whatever the browser's time zone. Updated means the time of a successful request, not the last wearable import. No value means unavailable. See Pages for when a read happens and what a failed one leaves on screen.

## Health and sleep details

GET /trackers/health?include_details=true adds values.lastImportAt and values.days, oldest first through today in India. Each day contains day, steps, asleepMinutes and sleepStatus (recorded, corrected, pending or missing). Use the source wake date. Ignore naps, prefer the marked main night and break ties by duration. Use source minutes unless saved corrections require five-minute slots. A correction is cut to the recorded night plus 90 minutes on each side, as in Sentry Health. One that no longer overlaps the night gives missing, where Sentry Health shows zero. lastImportAt is when Sentry Health last imported from Google. It is neither the request time nor the time of the latest measurement. Unsynced phone edits are unavailable. The default request is unchanged. This is a private, read-only endpoint. No data goes to chat.

## Boundaries

The local API exposes GET /trackers/{source} for a summary, POST to connect and DELETE to forget. Sources are study, leetcode, health and expenses. The browser callback is /trackers/oauth/finish. It needs no SurfSense session, because the redirect from Supabase is cross-site and the session cookie is SameSite=Strict. The pending PKCE verifier guards it. GET /trackers/links returns the links. POST /trackers/health/gym requires an explicit confirmation flag, today's date, a retry ID and the current Health `connection`. Missing, null or empty IDs return HTTP 422. A replaced connection returns `invalid`. Older clients must update and read Health again before reviewing a workout. A live reply to GET and POST has `connection` beside `updated`; an account saved before that gets its id on the next read, without a migration. Docker prefixes the routes with /api. All upstream targets are fixed or constrained to Supabase project hosts. Data requests name the public schema, because a project may expose others first. The backend checks network consent, rejects third-party redirects and keeps source payloads out of response errors. Tests use invented records. [`detail_contract.json`](../../surfsense_local/backend/tests/unit/trackers/detail_contract.json) is the real routes' output for invented sources: a backend test pins it and the frontend's tests render it. After an intended change, rewrite it with `UPDATE_TRACKER_CONTRACT=1`.

## LeetCode due queue

The detail view can request `GET /trackers/leetcode?include_details=true` through the existing private API. Docker prefixes the path with `/api`. Use this request instead of fetching the summary twice. A live response adds `values.queue` beside the existing counts. A row looks like this.

```json
{"slug":"example-problem","title":"Example Problem","dueDate":"2026-12-24"}
```

The queue includes all unmastered problems due through today in India, oldest due time first and then by slug, which is the order LeetcodeAgain shows. Problems tagged as a friend's are left out of the queue and of all three counts, as in the source's own due list. One unreadable row makes the whole read unavailable, because a shorter list would look like less work. The source sets the due dates: 7, 14 and 21 days for problems first solved before 23 December 2026, and 1, 3, 7, 14 and 30 days after that. Show the first three and let the owner expand the rest. An empty list means nothing is due. A missing list means detail was not requested or is unsupported. No notes, owner fields, source URLs or credentials are returned. Reading the queue never advances a review. A problem opens at leetcode.com by its slug, which is checked first.

## In the backend

| File | Holds |
|---|---|
| `accounts.py` | The encrypted account per tracker, its connection id and its lock |
| `reading.py` | The one authorized read: lock, account, network consent, credential refresh, source |
| `sync.py`, `signin.py`, `spending.py` | Each source's requests and rules |
| `routes.py` | The private routes over them |

`read_tracker` serves the tracker pages and [personal intelligence](personal-intelligence.md) alike. A caller can name the connection it was allowed for, and another account is then not contacted. `updated` is the moment a read was asked for, so a read that crosses midnight in India is dated by the day its numbers are about.

## Known gaps

- A LeetcodeAgain key does not name its account, so its owner is not checked.
Full personal account verification, historical reconciliation and mobile device testing are pending. Source applications still handle study edits, LeetCode submissions and transaction entry. No general background daemon or shared-login migration is included.
- Gym lists this week only, because the health read starts on Monday. Older workouts need a wider read.
- The selected page is not kept across a reload; the app opens on the chat.
- Tracker pages and dialogs fit a phone-width window. The chat keeps its 1168 px minimum and scrolls sideways there. Its first view holds the sidebar with the Trackers group.
- Hiding amounts leaves percentages and bar lengths, which show proportions.
- While a page stays open and visible, an account disconnected elsewhere can stay on it for up to a minute, until the next poll. If that poll fails too, the dated values stay until the look ends.
