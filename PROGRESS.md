# Project progress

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
