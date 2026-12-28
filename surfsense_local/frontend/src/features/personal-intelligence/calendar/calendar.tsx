import { Button } from "@/components/ui/button"
import { openConfirmedLink } from "@/features/external-links/open-confirmed-link"
import { formatClock } from "@/features/trackers/india-time"
import { intl } from "@/i18n/intl"
import { clock } from "../planner/routine"
import { hosts, type useCalendar } from "./use-calendar"

export function Calendar({
  state: c,
}: {
  state: ReturnType<typeof useCalendar>
}) {
  const { state, working, verified } = c
  return (
    <section className="grid gap-2 rounded-lg bg-muted/40 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto font-medium">Google Calendar</h3>
        {state === "network" && (
          <Button
            size="sm"
            disabled={working}
            onClick={() => void c.run("allow")}
          >
            {intl.formatMessage({
              id: "egress_prompt_allow_button",
              defaultMessage: "Allow",
            })}
          </Button>
        )}
        {state === "disconnected" && (
          <Button
            size="sm"
            disabled={working}
            onClick={() => void c.run("connect")}
          >
            {intl.formatMessage({
              id: "plugins_connect_button",
              defaultMessage: "Connect",
            })}
          </Button>
        )}
        {state === "pending" && c.url && (
          <Button size="sm" onClick={() => openConfirmedLink(c.url)}>
            {intl.formatMessage({
              id: "onboarding_privacy_continue_button",
              defaultMessage: "Continue",
            })}
          </Button>
        )}
        {state === "connected" && (
          <Button
            size="sm"
            disabled={working}
            onClick={() => void c.run("check")}
          >
            {intl.formatMessage({
              id: "personal_intelligence_calendar_check_button",
              defaultMessage: "Check availability",
            })}
          </Button>
        )}
        {(state === "pending" ||
          state === "connected" ||
          state === "network" ||
          state === "setup") && (
          <Button
            variant="ghost"
            disabled={working}
            size="sm"
            onClick={() => void c.run("forget")}
          >
            {state === "pending"
              ? intl.formatMessage({
                  id: "egress_prompt_cancel_button",
                  defaultMessage: "Cancel",
                })
              : intl.formatMessage({
                  id: "models_disconnect_trigger_button",
                  defaultMessage: "Disconnect",
                })}
          </Button>
        )}
        {c.requested && (
          <Button size="sm" variant="outline" onClick={c.reset}>
            {intl.formatMessage({
              id: "personal_intelligence_calendar_reset_button",
              defaultMessage: "Use routine only",
            })}
          </Button>
        )}
      </div>
      {state === "setup" && (
        <p>
          {intl.formatMessage({
            id: "personal_intelligence_calendar_setup_body",
            defaultMessage:
              "Configure google-calendar-client.json in the backend data directory.",
          })}
        </p>
      )}
      {state === "network" && (
        <p>
          {intl.formatMessage({
            id: "personal_intelligence_calendar_network_body",
            defaultMessage:
              "Allow these Google hosts for this installation. Save edits first.",
          })}{" "}
          {hosts.join(", ")}
        </p>
      )}
      {(state === "disconnected" || state === "pending") && (
        <p>
          {intl.formatMessage({
            id: "personal_intelligence_calendar_auth_body",
            defaultMessage:
              "Sign in to check busy times on your primary calendar. No event details or writes.",
          })}
        </p>
      )}
      {state === "error" && (
        <Button variant="outline" onClick={c.retry}>
          {intl.formatMessage({
            id: "app_bootstrap_retry_button",
            defaultMessage: "Retry",
          })}
        </Button>
      )}
      {working ? (
        <p role="status">
          {intl.formatMessage({
            id: "trackers_sync_loading_status",
            defaultMessage: "Checking…",
          })}
        </p>
      ) : c.failed || c.busy === null ? (
        <p role="alert">
          {intl.formatMessage({
            id: "personal_intelligence_calendar_unknown_error",
            defaultMessage: "Availability unknown. Retry or use routine only.",
          })}
        </p>
      ) : null}
      {verified && (
        <div role="status" className="grid gap-1 text-xs tabular-nums">
          <span>
            {intl.formatMessage(
              {
                id: "personal_intelligence_calendar_checked_status",
                defaultMessage:
                  "Primary calendar checked at {time}. Only manual tasks are saved.",
              },
              { time: formatClock(new Date(verified.at).toISOString()) }
            )}
          </span>
          <span>
            {intl.formatMessage({
              id: "personal_intelligence_calendar_busy_label",
              defaultMessage: "Busy intervals",
            })}{" "}
            ·{" "}
            {verified.busy
              .map(([start, end]) => clock(start) + " – " + clock(end))
              .join(", ") ||
              intl.formatMessage({
                id: "personal_intelligence_facts_none_empty",
                defaultMessage: "None",
              })}
          </span>
        </div>
      )}
    </section>
  )
}
