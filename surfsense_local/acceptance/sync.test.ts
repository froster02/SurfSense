// Edits from real browsers through the real access service and sync API
// (docs/architecture/offline-sync.md). A record's version counts what took
// effect on it, so a change applied twice would show there.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, before, beforeEach, test, type TestContext } from "node:test"

import { chromium, type Browser, type BrowserContext, type Page } from "playwright"

import { startFrostOS, type FrostOS } from "./frostos-server.ts"

let browser: Browser
let frostos: FrostOS

before(async () => {
  browser = await chromium.launch()
})
after(() => browser.close())
beforeEach(async (t) => {
  frostos = await startFrostOS({ sync: true })
  ;(t as TestContext).after(() => frostos.stop())
})

/** Another browser of the owner's, with a key and a queue of its own. */
async function device(t: TestContext): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext()
  t.after(() => context.close())
  return { context, page: await openCopy(context) }
}

async function openCopy(context: BrowserContext): Promise<Page> {
  await frostos.signIn(context)
  const page = await tab(context)
  await page.click("#trust")
  await page.waitForSelector("#note", { state: "visible" })
  return page
}

async function tab(context: BrowserContext): Promise<Page> {
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  await page.goto(frostos.page)
  return page
}

const message = (page: Page, words: string) =>
  page.waitForFunction((words) => document.querySelector("#message")!.textContent!.includes(words), words)

async function note(page: Page, text: string) {
  await page.fill("#note", text)
  await page.click("#save")
  await page.waitForFunction(() => !document.querySelector<HTMLTextAreaElement>("#note")!.value)
}

async function syncNow(page: Page, outcome = "Synced. Nothing is waiting.") {
  await page.click("#send")
  await message(page, outcome)
}

/** By the count on disk: the list itself is emptied for a moment at every look. */
const waiting = (page: Page, count: number) =>
  page.waitForSelector(`dt:text-is("Waiting edits") + dd:text-is("${count}")`)

/** Changes the only note there is. */
async function edit(page: Page, { text, done }: { text?: string; done?: boolean }) {
  const item = page.locator("#records li")
  if (text !== undefined) await item.locator("input[aria-label=Text]").fill(text)
  if (done !== undefined) await item.locator("input[type=checkbox]").setChecked(done)
  await item.getByRole("button", { name: "Save" }).click()
  await message(page, "Saved on this device.")
}

const shows = (page: Page, text: string) =>
  page.waitForFunction(
    (text) =>
      [...document.querySelectorAll<HTMLInputElement>("#records input[aria-label=Text]")].some(
        (input) => input.value === text,
      ),
    text,
  )

/** Each of `texts` is on the server exactly once, and took effect once. */
async function onServerOnce(texts: string[]) {
  const records = await frostos.records()
  assert.deepEqual(records.map(({ fields }) => fields.text).sort(), [...texts].sort())
  assert.deepEqual(
    records.map(({ version }) => version),
    texts.map(() => 1),
  )
}

test("notes made offline go by themselves on reconnect, and reach another device", async (t) => {
  const { context, page } = await device(t)
  await context.setOffline(true)
  for (const text of ["one", "two", "three"]) await note(page, text)
  assert.deepEqual(await frostos.records(), [])
  await context.setOffline(false)
  await waiting(page, 0)
  await onServerOnce(["one", "two", "three"])

  const { page: other } = await device(t)
  await syncNow(other)
  await shows(other, "two")
})

test("lost requests and lost answers change nothing twice", async (t) => {
  const { page } = await device(t)
  await note(page, "one")
  await note(page, "two")
  // The browser itself may repeat a request whose connection broke.
  frostos.next("lost", "lost", "answer-lost", "answer-lost", "answer-lost")
  for (let tries = 0; tries < 10 && (await frostos.records()).length < 2; tries++) {
    await page.click("#send")
    await page.waitForFunction(() => document.querySelector("#message")!.textContent !== "Working…")
  }
  await waiting(page, 0)
  await onServerOnce(["one", "two"])
})

test("the server killed again and again while it decides loses and repeats nothing", async (t) => {
  const { page } = await device(t)
  const texts = Array.from({ length: 30 }, (_, index) => `note ${index}`)
  for (const text of texts) await note(page, text)
  for (let kills = 0; kills < 3; kills++) {
    const before = (await frostos.records()).length
    await page.click("#send")
    while ((await frostos.records()).length < before + 5) await page.waitForTimeout(2)
    await frostos.api.kill()
    await message(page, "could not be reached")
    await frostos.api.start()
  }
  await syncNow(page)
  await waiting(page, 0)
  await onServerOnce(texts)
})

/** Diagnosis only: what the page did with a note, in order. */
function probe() {
  const probed: string[] = ((window as unknown as { probed: string[] }).probed = [])
  const at = (what: string) => probed.push(`${Math.round(performance.now())} ${what}`)
  const value = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!
  Object.defineProperty(HTMLTextAreaElement.prototype, "value", {
    ...value,
    set(next: string) {
      at(`value=${next} ${next ? "" : new Error().stack!.split("\n").slice(2, 5).join("<").replace(/http\S*assets/g, "")}`)
      value.set!.call(this, next)
    },
  })
  for (const type of ["mousedown", "mouseup", "click", "input", "keydown", "pageshow", "pagehide", "visibilitychange"])
    window.addEventListener(type, (event) => at(`${type} ${(event.target as Element)?.id ?? ""}`), true)
  for (const name of ["add", "put", "delete", "clear"] as const) {
    const original = IDBObjectStore.prototype[name] as (...given: unknown[]) => IDBRequest
    ;(IDBObjectStore.prototype as unknown as Record<string, unknown>)[name] = function (this: IDBObjectStore, ...given: unknown[]) {
      const store = this.name
      const request = original.apply(this, given)
      at(`${name} ${store} ${typeof given[1] === "string" ? given[1] : ""}`)
      request?.addEventListener("success", () => at(`${name} ${store} ok ${String(request.result)}`))
      this.transaction.addEventListener("complete", () => at(`complete ${store}`))
      this.transaction.addEventListener("abort", () => at(`abort ${store}`))
      return request
    }
  }
  document.addEventListener("DOMContentLoaded", () =>
    new MutationObserver(() => at(`says ${document.querySelector("#message")!.textContent}`)).observe(
      document.querySelector("#message")!,
      { childList: true },
    ),
  )
}

// Which write the crash cuts short is chance, so it crashes more than once.
for (let round = 1; round <= 40; round++)
  test(`the browser killed before it could note the answer sends the edit again, once applied (${round})`, async (t) => {
    const profile = mkdtempSync(join(tmpdir(), "frostos-profile-"))
    t.after(() => rmSync(profile, { recursive: true, force: true }))
    const first = await chromium.launchPersistentContext(profile)
    t.after(() => first.close().catch(() => undefined))
    await first.addInitScript(probe)
    const page = await openCopy(first)
    await note(page, "one")
    await note(page, "two")
    await waiting(page, 2).catch(async (error) => {
      const shown = [JSON.stringify(await page.evaluate(() => (window as unknown as { probed: string[] }).probed))]
      assert.fail(`${shown.join(" | ")} ${frostos.paths.join(", ")} ${frostos.trace.join(", ")} ${String(error)}`)
    })
    frostos.next("answer-held")
    await page.click("#send")
    const until = Date.now() + 8000
    while ((await frostos.records()).length < 1) {
      if (Date.now() > until)
        assert.fail(`nothing arrived: ${await page.locator("#message").textContent()} ${frostos.trace.join(", ")}`)
      await page.waitForTimeout(5)
    }
    // By its profile folder, which only this browser uses.
    execFileSync("pkill", ["-KILL", "-f", "--", `--user-data-dir=${profile}`])
    await first.close().catch(() => undefined)
    // The older edit went first, and the crash left it on the server.
    await onServerOnce(["one"])
    frostos.release()

    const again = await chromium.launchPersistentContext(profile)
    t.after(() => again.close())
    // Session cookies aside, the device is as the crash left it.
    await frostos.signIn(again)
    const back = await tab(again)
    await waiting(back, 0)
    await onServerOnce(["one", "two"])
  })

for (const locks of [true, false])
  test(`two tabs syncing at once send each edit's effect once (${locks ? "with" : "without"} Web Locks)`, async (t) => {
    const { context, page } = await device(t)
    if (!locks)
      await context.addInitScript(() =>
        Object.defineProperty(navigator, "locks", {
          value: { request: (_: string, work: () => unknown) => work() },
        }),
      )
    const texts = Array.from({ length: 12 }, (_, index) => `note ${index}`)
    for (const text of texts) await note(page, text)
    await page.reload()
    const other = await tab(context)
    await Promise.all([page.click("#send"), other.click("#send")])
    await Promise.all([waiting(page, 0), waiting(other, 0)])
    await onServerOnce(texts)
  })

test("changes to different fields on two devices are both kept", async (t) => {
  const { page: one } = await device(t)
  await note(one, "shared")
  await syncNow(one)
  const { page: two } = await device(t)
  await syncNow(two)
  await shows(two, "shared")
  await edit(one, { text: "renamed" })
  await edit(two, { done: true })
  await syncNow(one)
  await syncNow(two)
  assert.deepEqual((await frostos.records()).map(({ version, fields }) => [version, fields]), [
    [3, { text: "renamed", done: true }],
  ])
  await shows(two, "renamed")
})

test("changes to one field on two devices wait for the person", async (t) => {
  const { page: one } = await device(t)
  await note(one, "shared")
  await syncNow(one)
  const { page: two } = await device(t)
  await syncNow(two)
  await edit(one, { text: "from one" })
  await edit(two, { text: "from two" })
  await syncNow(one)
  await syncNow(two, "except for what is listed under To decide")
  assert.equal((await frostos.records())[0].fields.text, "from one")
  const asked = two.locator("#conflicts li")
  assert.match((await asked.textContent())!, /On this device: from two.*In FrostOS: from one/s)
  await asked.getByRole("button", { name: "Keep this device’s" }).click()
  await message(two, "Decided.")
  await syncNow(two)
  await syncNow(one)
  await shows(one, "from two")
  assert.equal((await frostos.records())[0].version, 3)
})

test("a late edit does not bring a deleted note back, a yes does", async (t) => {
  const { page: one } = await device(t)
  await note(one, "shared")
  await syncNow(one)
  const { page: two } = await device(t)
  await syncNow(two)
  await edit(two, { text: "late" })
  await one.locator("#records li").getByRole("button", { name: "Delete" }).click()
  await message(one, "Deleted on this device.")
  await syncNow(one)
  await syncNow(two, "except for what is listed under To decide")
  assert.equal((await frostos.records())[0].deleted, true)
  await two.locator("#conflicts li").getByRole("button", { name: "Keep this device’s" }).click()
  await message(two, "Decided.")
  await syncNow(two)
  await syncNow(one)
  await shows(one, "late")
})

test("revoked while syncing, the rest stays encrypted until the owner is back", async (t) => {
  const { context, page } = await device(t)
  for (const text of ["one", "two", "three"]) await note(page, text)
  frostos.next("answer-held")
  await page.click("#send")
  while ((await frostos.records()).length < 1) await page.waitForTimeout(5)
  frostos.signOutEverywhere()
  frostos.release()
  await page.waitForSelector("#trust", { state: "visible" })
  assert.equal(await page.locator("#records li, #edits li, #conflicts li").count(), 0)
  assert.equal((await frostos.records()).length, 1)
  await frostos.signIn(context)
  await page.click("#trust")
  await page.waitForSelector("#send", { state: "visible" })
  await syncNow(page)
  await onServerOnce(["one", "two", "three"])
})

test("the server keeps the rehearsal in a file of its own, and nothing readable", async (t) => {
  const { page } = await device(t)
  const text = "invented private words 7f3a"
  await note(page, text)
  await syncNow(page)
  assert.deepEqual(readdirSync(frostos.dataDir).sort(), ["github-access.json", "sync"])
  const files = readdirSync(join(frostos.dataDir, "sync"))
  assert.ok(files.includes("rehearsal.db"))
  for (const file of files) assert.ok(!readFileSync(join(frostos.dataDir, "sync", file), "latin1").includes(text), file)
})
