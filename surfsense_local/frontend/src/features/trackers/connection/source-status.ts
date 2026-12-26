import { intl } from "@/i18n/intl"
import type { FeedStatus } from "../use-tracker-source"

/** What happened to a source's last read, in one short phrase. */
export function statusLabel(status: FeedStatus): string {
  switch (status) {
    case "loading":
      return intl.formatMessage({
        id: "trackers_sync_loading_status",
        defaultMessage: "Checking…",
      })
    case "live":
      return intl.formatMessage({
        id: "trackers_sync_live_status",
        defaultMessage: "Updated",
      })
    case "disconnected":
      return intl.formatMessage({
        id: "trackers_sync_disconnected_status",
        defaultMessage: "Not connected",
      })
    case "expired":
      return intl.formatMessage({
        id: "trackers_sync_expired_error",
        defaultMessage: "Sign in again",
      })
    case "unavailable":
      return intl.formatMessage({
        id: "trackers_sync_unavailable_error",
        defaultMessage: "Sync failed",
      })
    case "malformed":
      return intl.formatMessage({
        id: "trackers_sync_malformed_error",
        defaultMessage: "Unexpected reply",
      })
    case "unreachable":
      return intl.formatMessage({
        id: "trackers_sync_unreachable_error",
        defaultMessage: "SurfSense is not responding",
      })
    case "consent":
      return intl.formatMessage({
        id: "trackers_sync_consent_status",
        defaultMessage: "Network access is off",
      })
    case "invalid":
      return intl.formatMessage({
        id: "trackers_sync_invalid_error",
        defaultMessage: "Check connection details",
      })
    case "pending":
      return intl.formatMessage({
        id: "trackers_sync_pending_status",
        defaultMessage: "Waiting for sign-in",
      })
  }
}

/** Why there is nothing to show, and what to do about it. */
export function statusHelp(status: FeedStatus, title: string): string {
  switch (status) {
    case "expired":
      return intl.formatMessage(
        {
          id: "trackers_help_expired_body",
          defaultMessage:
            "{title} no longer accepts the saved sign-in. Connect again to see your data.",
        },
        { title }
      )
    case "unavailable":
      return intl.formatMessage(
        {
          id: "trackers_help_unavailable_body",
          defaultMessage: "{title} did not answer. Try again in a moment.",
        },
        { title }
      )
    case "malformed":
      return intl.formatMessage(
        {
          id: "trackers_help_malformed_body",
          defaultMessage:
            "{title} sent data SurfSense cannot read, so nothing is shown.",
        },
        { title }
      )
    case "unreachable":
      return intl.formatMessage({
        id: "trackers_help_unreachable_body",
        defaultMessage:
          "Check that SurfSense is still running, then try again.",
      })
    case "consent":
      return intl.formatMessage(
        {
          id: "trackers_help_consent_body",
          defaultMessage:
            "SurfSense may not contact {title}. Allow it to load your data.",
        },
        { title }
      )
    default:
      return intl.formatMessage(
        {
          id: "trackers_help_connect_body",
          defaultMessage:
            "Connect {title} to see your data here. SurfSense reads it directly and keeps it out of chat.",
        },
        { title }
      )
  }
}
