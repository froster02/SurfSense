// A device goes on with a server that was restored from a backup, from Settings
// in the built app (docs/architecture/offline-sync.md). Invented notes.
import assert from "node:assert/strict"
import { after, before, test } from "node:test"

import { chromium, type Browser, type Locator, type Page } from "playwright"

import { startFrostOS } from "./frostos-server.ts"

let browser: Browser
before(async () => {
  browser = await chromium.launch()
})
after(() => browser.close())

const message = (page: Page, words: string) =>
  page.waitForFunction((words) => document.querySelector("#message")!.textContent!.includes(words), words)

test("what the backup lost comes back from the device, once the owner says so", async (t) => {
  const frostos = await startFrostOS({ sync: true })
  t.after(() => frostos.stop())
  const context = await browser.newContext({ locale: "en-US" })
  t.after(() => context.close())
  // The little the app asks before it shows itself. The sync API is the real one.
  const known: Record<string, unknown> = {
    "/api/llm/onboarding": { completed: true },
    "/api/llm/selection/text_gen": null,
    "/api/workspaces": [{ id: 1, name: "Invented", created_at: "", updated_at: "" }],
  }
  await context.route("**/api/**", (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname.startsWith("/api/sync/")) return route.fallback()
    return pathname in known ? route.fulfill({ json: known[pathname] }) : route.fulfill({ status: 503 })
  })
  await frostos.signIn(context)
  const notes = await context.newPage()
  notes.setDefaultTimeout(8000)
  await notes.goto(frostos.page)
  await notes.click("#trust")
  await notes.waitForSelector("#note", { state: "visible" })
  const note = async (text: string) => {
    await notes.fill("#note", text)
    await notes.click("#save")
    await notes.waitForFunction(() => !document.querySelector<HTMLTextAreaElement>("#note")!.value)
  }
  const sync = async (outcome: string) => {
    await notes.click("#send")
    await message(notes, outcome)
  }

  await note("before")
  await sync("Synced. Nothing is waiting.")
  const recover = await frostos.backUp()
  const item = notes.locator("#records li")
  await item.locator("input[aria-label=Text]").fill("after")
  await item.getByRole("button", { name: "Save" }).click()
  await message(notes, "Saved on this device.")
  await note("made later")
  await sync("Synced. Nothing is waiting.")
  await recover()
  await note("not sent yet")
  await sync("The server’s notes are not the ones this device knows.")
  await notes.close()

  const app = await context.newPage()
  app.setDefaultTimeout(8000)
  await app.goto(`${frostos.origin}/`)
  await app.getByRole("button", { name: "Open settings" }).first().click()
  const dialog = app.getByRole("dialog")
  await dialog.getByText("Access", { exact: true }).first().click()
  await dialog.getByRole("button", { name: "Sync now" }).click()
  await dialog.getByText(/was restored from a backup/).waitFor()
  await dialog.getByRole("button", { name: "Use restored records" }).click()
  await dialog.getByText("2 records changed in two places").waitFor()
  const texts = async () => (await frostos.records()).map(({ fields }) => fields.text).sort()
  assert.deepEqual(await texts(), ["before", "not sent yet"])

  const keepMine = async (form: Locator) => {
    for (const group of await form.getByRole("radiogroup").all())
      await group.getByRole("radio", { name: /This device/ }).click()
    await form.getByRole("button", { name: "Keep selected" }).click()
  }
  await keepMine(dialog.locator("form").first())
  await dialog.getByText("1 record changed in two places").waitFor()
  await keepMine(dialog.locator("form").first())
  await dialog.getByText("2 changes wait to be sent.").waitFor()
  await dialog.getByRole("button", { name: "Sync now" }).click()
  await dialog.getByText("Synced. Nothing is waiting.").waitFor()
  assert.deepEqual(await texts(), ["after", "made later", "not sent yet"])
})
