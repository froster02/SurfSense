import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { QueryClientProvider } from "@tanstack/react-query"
import { RawIntlProvider } from "react-intl"

import "./index.css"
import App from "./App.tsx"
import { guardFileDrops } from "@/app/file-drop-guard.ts"
import { ThemeProvider } from "@/components/theme-provider.tsx"
import { TooltipProvider } from "@/components/ui/tooltip.tsx"
import { followMotionPreference } from "@/features/motion-preference/motion-preference.ts"
import { followMoveProgress } from "@/features/storage/move-progress-state.ts"
import { intl } from "@/i18n/intl.ts"
import { followLocale } from "@/i18n/locale.ts"
import { queryClient } from "@/lib/query-client.ts"

const root = document.getElementById("root")
if (!root) {
  throw new Error("Missing application root")
}

if (window.surfsense?.platform) {
  document.documentElement.classList.add("electron")
  if (window.surfsense.platform === "darwin") {
    document.documentElement.classList.add("electron-macos")
  }
}

followLocale()
followMotionPreference()
guardFileDrops(window)
followMoveProgress()

createRoot(root).render(
  <StrictMode>
    <RawIntlProvider value={intl}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <TooltipProvider>
            <App />
          </TooltipProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </RawIntlProvider>
  </StrictMode>
)
