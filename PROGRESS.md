# Project progress

What is happening now, then the work log. Read "Now" first.

**Keeping it:** update "Now" and add a log entry in the same PR as the work. Each piece of work gets one `## date · topic` section, newest section first; follow-ups go at the end of their section. Write what changed, why, the checks that ran with their real results, what was skipped, and what waits for the owner. Correct a wrong entry with a new one instead of rewriting it. The repository is public: no personal values, keys or private links.

## Now

As of 2026-12-26. PR states are on [GitHub](https://github.com/froster02/SurfSense/pulls).

| Work | State |
|---|---|
| Trackers panel with four live sources and links to the rest | Merged in PRs #2 to #4 |
| Gym logging from the panel | Switched on; waits for the first real session as its live test |
| A tab for every tracker | PR #5, approved by the owner; running on the owner's Mac |
| LeetCode due queue | Read-only API in review. UI and live verification pending |
| Guide for other LLMs and this log | PR #6, approved by the owner |

**Waits for the owner:** compare the panel's totals with the source apps, and log one real gym session.

**Not tested yet:** the full Python suite, the packaged Electron app, a running container and mobile devices.

## 2026-12-26 · LeetCode due queue

- Added opt-in due problem details to the existing authenticated read. Overview counts and review schedules stay unchanged.
- Eleven isolated tracker tests passed with synthetic responses, including nested queue data, India dates and privacy. Ruff passed. No live account reads, UI changes or full backend suite.
- Standardized the unmerged request flag on include_details=true across the four source PRs.

## 2026-12-26 · Project guide and work log

- Rewrote instruction.md as a starting point for any LLM: what the project is, a map of the code, how to work, the tracker rules and how to verify. The earlier rules are kept.
- Added the "Now" section and the logging rules above.
- AGENTS.md now says to commit, push and open a draft PR without being asked, as the owner requested on this date. It said the opposite before. Merging still needs approval.
- Documentation only. The docs check passed and every path named in instruction.md exists. No app tests were run.

## 2026-12-26 · Gym logging switched on

- With the owner's approval, the health_append_gym function was installed in the live health database and the companion Sentry Health PR #13 was merged. This replaces the "not installed" and "live database has not been changed" notes below.
- The function was tested with an invented session that was then rolled back. A retry did not create a duplicate. The panel's button has not been used with a real session yet.
- No code changed in this repository.

## 2026-12-26 · Tracker integration

- Reviewed dashboard navigation, network consent, encrypted storage and the four source schemas. Proposal in PR #1. The owner chose independent development here while retaining the fork network and existing PRs.
- Built authenticated reads for study progress, scheduled reviews, health and gym totals, and spending. The native panel refreshes on open, on demand, on return to the tab and every minute while visible.
- Added a confirmation step for gym sessions. The companion health branch adds a retry-safe database function and workout logging. All 123 Sentry app tests and 57 server tests passed. The live database has not been changed.
- Eight isolated tracker API and adapter tests passed with synthetic data and mocked HTTP. No account sessions, production records or external AI calls were used.
- Pending owner setup includes Supabase OAuth redirects, individual sign-ins, LeetcodeAgain credentials and review of the optional gym migration. Live personal totals remain unverified.

### Panel verification

Desktop dashboard and tracker tests passed 89 cases with two Docker-only cases excluded. Running Docker-only dashboard tests in their intended project passed both. Three tracker tests also passed against the Docker frontend configuration. All ten locale catalogs passed structural checks. The production frontend build passed with Vite's large bundle advisory. This is not a test of a running container or connected accounts.

### Independent project and desktop follow-up

- PR #3 routes development and review to froster02/SurfSense only. The GitHub fork relationship remains intact. Use the locally built image after integrating that PR. No signed release is available.
- Ownership checks passed 62 Electron cases and 111 frontend cases. Installer dry runs passed 34 cases with seven platform skips. Compose configuration resolves froster02/surfsense:local.
- A per-launch API header now protects the desktop panel. Only requests from the main Electron frame to its own local tracker routes receive it. OAuth callbacks still require a pending verifier. The sidecar suite passed 20 tests. Electron type checking passed.
- The isolated Python suite now has nine passing tests. The panel passed four tests in each of the desktop and Docker configurations, including opening the authorized sign-in link. The full Python environment and packaged Electron app have not been run.

### Tracker sign-in callback

- With a SurfSense password set, the access service answered 401 to /api/trackers/oauth/finish. The return from Supabase is cross-site, so the Strict session cookie is absent and no GitHub sign-in could finish. The callback now passes without a session, like the plugin and ChatGPT callbacks. Every other tracker route still needs one.
- Checked the live Supabase projects read-only: the functions, row policies and stored shapes match what the study, health and expense adapters expect. No personal values were read. The health_append_gym function is not installed, so gym logging reports a missing migration.
- Live GitHub sign-ins now finish for all three Supabase cards, and Expense Filer loads. Study and Health got 404 (PGRST205, PGRST202): that project exposes an api schema besides public and requests without a profile header go to the first exposed schema. Every Supabase data request now names public. Nine tracker tests pass in a minimal environment, and four of them fail without the change.
- Study, Health and Expense Filer cards load live on the owner's Mac. LeetcodeAgain waits for its key.
- Added a links row for trackers without an API, read from trackers/links.json in the data directory. Ten tracker API tests, 92 desktop frontend tests and six Docker-mode panel tests pass, with type check, lint and 2,262 keys in ten languages.
- Totals still need the owner's comparison with the source apps.

### Tracker tabs

- Every tracker has its own tab in the panel, after All. Live cards can carry a button to their own app, set by an optional source in trackers/links.json.
- Framing the apps was tried in the owner's Chrome: claude.ai, LeetcodeAgain and Sentry Health refuse it. Study and Expense Filer load, but Expense Filer shows its sign-in page, because a framed app does not share the sign-in of its own window.
- Ten tracker API tests, 96 desktop frontend tests and ten Docker-mode panel tests pass, with type check, lint and 2,264 keys in ten languages. The full suites were not run.
