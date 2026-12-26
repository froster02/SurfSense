import { AppBootstrap } from "@/app/app-bootstrap"
import { IN_CONTAINER } from "@/app/in-container"
import { AppDialogs } from "@/components/ui/app-dialog-slot"
import { Toaster } from "@/components/ui/sonner"
import { AccessGate } from "@/features/access/access-gate"
import { EgressPrompt } from "@/features/egress/egress-prompt"
import { IssueReportDialog } from "@/features/feedback/issue-report-dialog"
import { SidecarCrashReporter } from "@/features/feedback/sidecar-crash-reporter"
import { InstallFeed } from "@/features/models/local/installs/install-feed"
import { MoveProgressDialog } from "@/features/storage/move-progress-dialog"
import { MenuUpdateCheck } from "@/features/updates/menu-update-check"

// Open over any dialog as its nested dialog, or on their own when none is open.
const APP_DIALOGS = [EgressPrompt, IssueReportDialog, MoveProgressDialog]

export function App() {
  const app = (
    <>
      <AppDialogs dialogs={APP_DIALOGS}>
        <AppBootstrap />
      </AppDialogs>
      <MenuUpdateCheck />
      <InstallFeed />
      <SidecarCrashReporter />
      <Toaster position="top-right" />
    </>
  )
  // The Docker image asks for its password first, once it has one (ADR 0074).
  // The dialogs and toasts wait behind it too: they name what the owner has.
  return IN_CONTAINER ? <AccessGate>{app}</AccessGate> : app
}

export default App
