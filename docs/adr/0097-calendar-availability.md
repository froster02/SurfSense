# ADR 0097: Calendar availability for local day planning

- **Status:** Accepted
- **Date:** 2026-12-27
- **Source:** Owner request to integrate Google Calendar availability separately from calendar publishing.

## Context

The weekly routine cannot establish whether the owner has a meeting. Reading calendar event details would disclose far more than the planner needs.

## Decision

Use a dedicated foreground Google authorization for the primary calendar with openid and calendar.freebusy only. Obtain the subject directly from Google UserInfo. The local server chooses today's India-day interval and returns only normalized busy minutes and an opaque connection generation. No tracker facts or owner tasks go to Google. Require network consent and personal intelligence. Bind replies to the active generation. Treat incomplete coverage as unknown, including errors in successful HTTP responses.

## Consequences

Schedule suggestions are local previews. No background refresh, event access, secondary calendars, event publishing, model calls or synchronization of Google data to disk. Google access expires and needs another interactive authorization. The encrypted session includes the subject and access token. Disconnect deletes local credentials, not the Google-side authorization. See [setup and limits](../architecture/calendar.md).
