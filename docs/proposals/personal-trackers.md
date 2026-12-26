---
status: proposed
code:
  - surfsense_local/frontend/src/features/personal-trackers/
  - surfsense_local/frontend/src/features/dashboard/dashboard-page.tsx
  - surfsense_local/backend/modules/personal_trackers/
---

# One place to check four independent trackers

Keep the existing dashboard, sources, chat and Studio. A single optional Trackers action opens a responsive dialog. Each card opens the original app in its own authenticated context, reports freshness and can be disconnected independently. Start with the [sidebar action contract](../../surfsense_local/frontend/src/features/dashboard/left-sidebar.tsx) and the existing [dashboard action list](../../surfsense_local/frontend/src/features/dashboard/dashboard-page.tsx). Use the same feature for the desktop and [Docker](../architecture/docker.md) entries. Keep [Docker access](../architecture/docker-access.md) enabled. Its single password is not a per-user tracker identity.

## What each app owns

| Source | First read-only summary | Keep in the original app |
|---|---|---|
| Engineering Study Sprint | Completed dossier entries for that page only | Per-page localStorage and Supabase user_progress, schedules and exercises |
| LeetcodeAgain | Review rows, due and mastered counts by Indian calendar date | NextAuth, extension, submissions, code, review stages, XP and notes |
| Sentry Health | Opt-in gym sessions and minutes since Monday | Expo app, check-ins, Fitbit points, corrected sleep, symptoms and all Google access |
| Expense Filer | Opt-in spend by selected month in integer paise, using Counted as spend | Supabase docs, merchants, bank alerts, budgets, Gmail, shared payments and salary |

Gym logging belongs to Sentry Health. A gym session in a check-in is manual. Steps do not imply a workout. Do not infer rest from a missing entry. If Fitbit workout import arrives, reconcile overlapping times in Health before exposing any total.

## Trust and delivery

1. Start with links and explicit local file previews. Parse in memory, select known fields, render plain text, ignore notes and instructions. Never index the files. Distinguish export time, period and time opened. Missing, stale and offline are distinct from zero. Do not add Study completions to LeetCode solves.
2. For live reads, add a user-authorized aggregate endpoint in each source, scoped to the signed-in owner. Return only source, period, measured time and allowlisted counts. Keep each connection revocable. No cross-origin cookie sharing, embedded sign-in, service-role key or client-side database secret. Enforce [destination consent](../architecture/egress.md) and store scoped credentials in a platform secret store. Keep file mode if a suitable store is unavailable.
3. Only after separate consent, expose Study and LeetCode summaries through [agent plugins](../architecture/plugins.md). The plugin gateway targets agent tools, not dashboard UI. Keep health and finance out of chat, search, telemetry, embeddings and remote models. A dashboard preview never grants agent access.
4. Pilot on the private web entry first. Test narrow screens and the desktop shell with synthetic fixtures. Confirm that disconnect clears visible values, an invalid input cannot replace a valid result, and one outage cannot block other cards. Removing the feature must leave every source unchanged.

## Scope

No shared schema, automatic data migration, public deployment, tracker write tools or new credentials in this proposal. A private fork can keep personal links in local configuration so upstream changes remain easy to merge.
