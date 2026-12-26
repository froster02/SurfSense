import { Component, type ReactNode } from "react"
import { intl } from "@/i18n/intl"

/** Keeps a defect in one tracker's view from taking down the others. */
export class PanelBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <p
        role="alert"
        className="grow rounded-xl border bg-card p-5 text-sm text-muted-foreground"
      >
        {intl.formatMessage({
          id: "trackers_panel_render_error",
          defaultMessage:
            "This part could not be shown. The other trackers are not affected.",
        })}
      </p>
    )
  }
}
