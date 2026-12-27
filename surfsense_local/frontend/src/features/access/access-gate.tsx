import { useEffect, useState, type ReactNode } from "react"
import { toast } from "sonner"

import { Spinner } from "@/components/ui/spinner"
import { lockDevice } from "@/features/offline/leave-device"
import { queryClient } from "@/lib/query-client"

import { GitHubSignInScreen } from "./github-sign-in-screen"
import { LockedScreen } from "./locked-screen"
import { SetupScreen } from "./setup-screen"
import { SignInScreen } from "./sign-in-screen"
import { watchAccess, type Access } from "./watch-access"

/** Docker only: the app behind its setup and sign-in (ADR 0074). */
export function AccessGate({ children }: { children: ReactNode }) {
  const [{ access, signsIn }, show] = useState<{
    access: Access
    signsIn: boolean
  }>({ access: "starting", signsIn: false })
  const [watch] = useState(() =>
    watchAccess((access, signsIn) => {
      // What work from before the lock left meanwhile is nobody's to see.
      if (access === "open") {
        queryClient.clear()
        toast.dismiss()
      }
      show({ access, signsIn })
    })
  )
  useEffect(() => {
    void watch.start()
    return watch.stop
  }, [watch])
  // The app is gone from the page by now, and its state with it. This is what
  // it had read; nothing saved is touched.
  useEffect(() => {
    if (access !== "open") queryClient.clear()
    // The server says the session is over, so the offline copy closes with it.
    if (access === "github") void lockDevice().catch(() => undefined)
  }, [access])

  switch (access) {
    case "starting":
      return null
    case "checking":
      return (
        <main className="flex h-full items-center justify-center bg-app-shell">
          <Spinner className="size-6" />
        </main>
      )
    case "sign-in":
      return <SignInScreen onSignedIn={watch.enter} />
    case "github":
      return <GitHubSignInScreen />
    case "setup":
      return <SetupScreen onDone={watch.enter} />
    case "unverified":
      return (
        <LockedScreen
          onRetry={watch.retry}
          onSignIn={signsIn ? watch.signIn : undefined}
        />
      )
    case "open":
      return children
  }
}
