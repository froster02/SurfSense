/** Whether this browser holds the page that opens the copy without a connection. */
export async function pageKept(page: string): Promise<boolean> {
  const registration = await navigator.serviceWorker
    ?.getRegistration(page)
    .catch(() => undefined)
  return Boolean(registration?.active)
}
