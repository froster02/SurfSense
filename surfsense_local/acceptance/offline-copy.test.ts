// The encrypted offline copy in a real Chromium, on its check page
// (docs/architecture/offline-copy.md). Invented notes only.
import assert from "node:assert/strict"
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, before, beforeEach, test, type TestContext } from "node:test"

import { chromium, type Browser, type BrowserContext, type Page } from "playwright"

import { PAGE, startFrostOS, type FrostOS } from "./frostos-server.ts"

const SAVED = "invented saved note 7f3a"
const DRAFT = "invented draft note 91bc"

let browser: Browser
let frostos: FrostOS

before(async () => {
  browser = await chromium.launch()
})
after(() => browser.close())
beforeEach(async (t) => {
  frostos = await startFrostOS()
  ;(t as TestContext).after(() => frostos.stop())
})

async function device(t: TestContext): Promise<BrowserContext> {
  const context = await browser.newContext()
  t.after(() => context.close())
  return context
}

async function tab(context: BrowserContext): Promise<Page> {
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  await page.goto(frostos.page)
  return page
}

/** Signed in, the copy open, one note saved and another being typed. */
async function openCopy(context: BrowserContext): Promise<Page> {
  await frostos.signIn(context)
  const page = await tab(context)
  await page.click("#trust")
  await page.fill("#note", SAVED)
  await page.click("#save")
  await page.waitForSelector("#edits li")
  await page.fill("#note", DRAFT)
  return page
}

const fact = (page: Page, name: string) => page.locator(`dt:text-is("${name}") + dd`)

async function locked(page: Page, waiting = 1) {
  await page.waitForSelector("#trust", { state: "visible" })
  assert.equal(await page.locator("#edits li").count(), 0, "a saved note is still in the page")
  assert.equal(await page.inputValue("#note"), "", "the draft is still in the page")
  assert.equal(await fact(page, "Copy").textContent(), "locked")
  assert.equal(await fact(page, "Waiting edits").textContent(), String(waiting))
}

async function stillOpen(page: Page) {
  // Longer than an answer needs to have its effect.
  await page.waitForTimeout(400)
  assert.equal(await page.locator("#edits li").first().textContent(), SAVED)
  assert.equal(await page.inputValue("#note"), DRAFT)
}

/** From here on a reload needs no server. */
async function keptPage(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
}

const refuseLocalStorage = () => {
  Storage.prototype.setItem = () => {
    throw new DOMException("full", "QuotaExceededError")
  }
}

test("nothing can be typed or pressed before the page has looked at the copy", async (t) => {
  const context = await device(t)
  // As on a slow phone: the page is there, its script is not yet.
  await context.route(/\.js$/, (route) => route.abort())
  const page = await tab(context)
  await page.waitForSelector("h1")
  for (const id of ["#trust", "#note", "#save", "#send"])
    assert.equal(await page.isVisible(id), false, `${id} is offered too early`)
})

test("a session revoked while away locks every tab on reconnect", async (t) => {
  const context = await device(t)
  const one = await openCopy(context)
  await keptPage(one)
  const two = await tab(context)
  await two.waitForSelector("#edits li")
  await context.setOffline(true)
  await one.reload()
  await one.waitForSelector("#edits li")
  frostos.signOutEverywhere()
  await context.setOffline(false)
  await Promise.all([locked(one), locked(two)])
})

test("a session revoked elsewhere locks the page when it is looked at again", async (t) => {
  const page = await openCopy(await device(t))
  frostos.signOutEverywhere()
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")))
  await locked(page)
})

test("a server that cannot answer is not a refusal", async (t) => {
  const context = await device(t)
  const page = await openCopy(context)
  for (const status of [500, 502, 503]) {
    frostos.behind(status)
    await context.setOffline(true)
    await context.setOffline(false)
    await stillOpen(page)
  }
  await context.setOffline(true)
  await page.evaluate(() => window.dispatchEvent(new Event("online")))
  await stillOpen(page)
  // Reached again, it is believed again.
  frostos.behind(null)
  frostos.signOutEverywhere()
  await context.setOffline(false)
  await locked(page)
})

for (const [name, next] of [
  ["another owner", { userId: 2002 }],
  ["another installation", { secret: "b".repeat(64) }],
] as const)
  test(`${name}'s answer locks every tab and keeps the edits for the owner`, async (t) => {
    const context = await device(t)
    const page = await openCopy(context)
    const other = await tab(context)
    await other.waitForSelector("#edits li")
    // Let its first question be answered, or that one would lock it already.
    await stillOpen(page)
    await frostos.become(next)
    await frostos.signIn(context)
    await page.click("#send")
    await Promise.all([locked(page), locked(other)])

    await frostos.become({ userId: 1001, secret: "a".repeat(64) })
    await frostos.signIn(context)
    await page.click("#trust")
    assert.equal(await page.locator("#edits li").first().textContent(), SAVED)
  })

test("signing out with a full localStorage locks and ends the session", async (t) => {
  const context = await device(t)
  const page = await openCopy(context)
  await page.evaluate(refuseLocalStorage)
  await page.click("#sign-out")
  await locked(page)
  await page.waitForFunction(() => document.querySelector("#message")!.textContent === "Signed out.")
  assert.equal((await context.cookies()).length, 0)
})

test("signed out offline with a full localStorage, a restart does not open it again", async (t) => {
  const context = await device(t)
  const page = await openCopy(context)
  await keptPage(page)
  await page.evaluate(refuseLocalStorage)
  await context.setOffline(true)
  await page.click("#sign-out")
  await locked(page)
  await page.reload()
  await locked(page)
  assert.equal((await context.cookies()).length, 1, "the server could not be told yet")
  await context.setOffline(false)
  await page.click("#trust")
  await page.waitForFunction(() => document.querySelector("#message")!.textContent!.includes("The session has ended"))
  await locked(page)
  assert.ok(frostos.paths.includes("/access/sign-out"))
  assert.equal((await context.cookies()).length, 0)
})

test("signing out in one tab empties the draft in another, also after going back", async (t) => {
  const context = await device(t)
  const page = await openCopy(context)
  const other = await tab(context)
  await other.click("#sign-out")
  await locked(page)
  await page.goto("about:blank")
  await page.goBack()
  await locked(page)
})

test("the session's end empties the page without a connection", async (t) => {
  const context = await device(t)
  const page = await openCopy(context)
  await context.setOffline(true)
  await page.evaluate(() => {
    const later = Date.now() + 31 * 24 * 60 * 60_000
    Date.now = () => later
    window.dispatchEvent(new Event("pageshow"))
  })
  await locked(page)
})

test("the browser closed and started again offline has the edits, and none readable on disk", async (t) => {
  const profile = mkdtempSync(join(tmpdir(), "frostos-profile-"))
  t.after(() => rmSync(profile, { recursive: true, force: true }))
  const first = await chromium.launchPersistentContext(profile)
  const page = await openCopy(first)
  await keptPage(page)
  await first.close()

  const again = await chromium.launchPersistentContext(profile, { offline: true })
  t.after(() => again.close())
  const back = await again.newPage()
  await back.goto(frostos.origin + PAGE)
  assert.equal(await back.locator("#edits li").first().textContent(), SAVED)
  assert.equal(await back.inputValue("#note"), "")

  for (const entry of readdirSync(profile, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const text = readFileSync(join(entry.parentPath, entry.name), "latin1")
    for (const note of [SAVED, DRAFT])
      for (const form of [note, [...note].join("\0")])
        assert.ok(!text.includes(form), `${entry.name} holds a readable note`)
  }
})
