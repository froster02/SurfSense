// Downloads of the offline copy from two tabs at once, seen from Settings in a
// third (docs/architecture/offline-copy.md). The built pages, invented records.
import assert from "node:assert/strict"
import { after, before, beforeEach, test, type TestContext } from "node:test"

import { chromium, type Browser, type BrowserContext, type Page } from "playwright"

import { startFrostOS, type FrostOS } from "./frostos-server.ts"

const RECORDS = 200
/** What the check page saves at a time. */
const PART = 20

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

/** The owner's browser: an open copy, one edit waiting in it, the page kept. */
async function device(t: TestContext): Promise<BrowserContext> {
  const context = await browser.newContext({ locale: "en-US" })
  t.after(() => context.close())
  // The little the app asks before it shows itself. Nothing else is there.
  const known: Record<string, unknown> = {
    "/api/llm/onboarding": { completed: true },
    "/api/llm/selection/text_gen": null,
    "/api/workspaces": [{ id: 1, name: "Invented", created_at: "", updated_at: "" }],
  }
  await context.route("**/api/**", (route) => {
    const { pathname } = new URL(route.request().url())
    return pathname in known ? route.fulfill({ json: known[pathname] }) : route.fulfill({ status: 503 })
  })
  await frostos.signIn(context)
  const page = await tab(context)
  await page.click("#trust")
  await page.fill("#note", "invented waiting note")
  await page.click("#save")
  await page.waitForSelector("#edits li")
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.close()
  return context
}

async function tab(context: BrowserContext, address = frostos.page): Promise<Page> {
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  await page.goto(address)
  return page
}

type Held = { written: number; stopAt: number; go: () => void }

/**
 * A tab whose downloads carry its name in every record and in the Ready marker,
 * and wait before the record after `stopAt`. The page itself is untouched:
 * this stands where it hands its records to the browser to be encrypted.
 */
async function downloader(context: BrowserContext, name: string) {
  const page = await tab(context)
  await page.waitForSelector("#download", { state: "visible" })
  await page.evaluate((name) => {
    const held: Held = { written: 0, stopAt: Infinity, go: () => {} }
    ;(window as unknown as { held: Held }).held = held
    const encrypt = crypto.subtle.encrypt.bind(crypto.subtle)
    let gate: Promise<void> | undefined
    crypto.subtle.encrypt = async (how, key, data) => {
      const place = new TextDecoder().decode((how as AesGcmParams).additionalData)
      const [, , id] = JSON.parse(place.startsWith("[") ? place : "[]") as string[]
      if (!id?.startsWith("invented-") && id !== "ready") return encrypt(how, key, data)
      if (id !== "ready" && held.written++ >= held.stopAt)
        await (gate ??= new Promise((resolve) => (held.go = resolve)))
      const text = new TextDecoder().decode(data as Uint8Array).replace(/^\{"text":"|^"/, (start) => `${start}${name} `)
      return encrypt(how, key, new TextEncoder().encode(text))
    }
  }, name)
  const held = <T>(use: (held: Held) => T) => page.evaluate(`(${use})(window.held)`) as Promise<T>
  return {
    page,
    start: () => page.click("#download"),
    stopAfterFirstPart: () => held((held) => void (held.stopAt = 20)),
    stopped: () => page.waitForFunction((part) => (window as unknown as { held: Held }).held.written > part, PART),
    go: () => held((held) => held.go()),
    done: () => said(page, "Downloaded, and every record was read back."),
    /** Behind another tab's download. */
    queued: () =>
      page.evaluate(async () => {
        const waits = async () => (await navigator.locks.query()).pending!.some(({ name }) => name!.includes("download"))
        // Gives up a little after the page's own steps would.
        for (let tries = 0; tries < 500; tries++) {
          if (await waits()) return
          await new Promise((later) => setTimeout(later, 20))
        }
        throw new Error("the second download never waited")
      }),
  }
}

const said = (page: Page, words: string) =>
  page.waitForFunction((words) => document.querySelector("#message")!.textContent === words, words)

/** Settings in the app, opened once. `stayed` fails if it was closed or drawn anew. */
async function settings(context: BrowserContext) {
  const page = await tab(context, `${frostos.origin}/`)
  await page.getByRole("button", { name: "Open settings" }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.getByText("Access", { exact: true }).first().click()
  const heading = await dialog.getByRole("heading", { name: "Offline copy on this device" }).elementHandle()
  return {
    ready: () => dialog.getByText(/^Ready for use offline until/).waitFor(),
    notReady: () => dialog.getByText(/^Not ready for use offline/).waitFor(),
    saysReady: () => dialog.getByText(/^Ready for use offline/).isVisible(),
    async stayed() {
      assert.ok(await heading!.isVisible(), "Settings did not stay open")
    },
  }
}

/** Whose download the marker names, and whose each record is, read from the disk. */
async function kept(page: Page) {
  return page.evaluate(async () => {
    const answer = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
    const database = await answer(indexedDB.open("surfsense-device"))
    const [device, records] = ["device", "rehearsal-records"].map((name) =>
      database.transaction(name).objectStore(name),
    )
    const [{ owner }, key, names, sealed] = await Promise.all([
      answer(device.get("device")),
      answer(device.get("key")),
      answer(records.getAllKeys()),
      answer(records.getAll()),
    ])
    database.close()
    const values = await Promise.all(
      sealed.map(async ({ iv, data }, at) => {
        const additionalData = new TextEncoder().encode(JSON.stringify([owner, "rehearsal-records", names[at]]))
        return JSON.parse(
          new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData }, key, data)),
        )
      }),
    )
    const by = new Map(names.map((name, at) => [String(name), values[at]]))
    const records_ = [...by].filter(([name]) => name.startsWith("invented-"))
    return {
      ready: (by.get("ready") as string | null)?.split(" ")[0] ?? null,
      records: records_.length,
      from: [...new Set(records_.map(([, value]) => (value as { text: string }).text.split(" ")[0]))].sort(),
    }
  })
}

const waiting = (page: Page) => page.locator('dt:text-is("Waiting edits") + dd').textContent()

test("two tabs downloading at once leave one whole download, never a mixture", async (t) => {
  const context = await device(t)
  const panel = await settings(context)
  const [a, b] = [await downloader(context, "A"), await downloader(context, "B")]

  await a.stopAfterFirstPart()
  await a.start()
  await a.stopped()
  await panel.notReady()

  // B runs to its end now if nothing holds it back. If it waits, it is stopped later.
  await b.start()
  await Promise.any([b.done(), b.queued()])
  await b.stopAfterFirstPart()
  await a.go()
  await a.done()
  await Promise.any([b.done(), b.stopped()])
  const midway = await kept(a.page)
  const saidReadyMidway = midway.ready === null && (await panel.notReady(), await panel.saysReady())
  await b.go()
  await b.done()

  assert.deepEqual(await kept(a.page), { ready: "B", records: RECORDS, from: ["B"] })
  assert.equal(midway.ready, null, "ready while B was replacing A's records")
  assert.equal(saidReadyMidway, false)
  await panel.ready()
  await panel.stayed()
  assert.equal(await waiting(b.page), "1")
})

test("a tab closed in mid-download leaves the copy unready until a whole one follows", async (t) => {
  const context = await device(t)
  const panel = await settings(context)
  const whole = await downloader(context, "W")
  await whole.start()
  await whole.done()
  await panel.ready()

  const cut = await downloader(context, "C")
  await cut.stopAfterFirstPart()
  await cut.start()
  await cut.stopped()
  await panel.notReady()
  await cut.page.close()
  // Longer than the panel needs to look again.
  await whole.page.waitForTimeout(400)
  assert.equal(await panel.saysReady(), false)
  assert.deepEqual(await kept(whole.page), { ready: null, records: RECORDS, from: ["C", "W"] })

  // The closed tab holds nothing back.
  await whole.start()
  await panel.ready()
  assert.deepEqual(await kept(whole.page), { ready: "W", records: RECORDS, from: ["W"] })
  await panel.stayed()
  assert.equal(await waiting(whole.page), "1")
})

test("a download waiting its turn starts when the tab before it is closed", async (t) => {
  const context = await device(t)
  const panel = await settings(context)
  const [a, b] = [await downloader(context, "A"), await downloader(context, "B")]
  await a.stopAfterFirstPart()
  await a.start()
  await a.stopped()
  await b.start()
  await b.queued()
  await a.page.close()
  await b.done()
  await panel.ready()
  assert.deepEqual(await kept(b.page), { ready: "B", records: RECORDS, from: ["B"] })
})

test("signing out ends the running download and the waiting one", async (t) => {
  const context = await device(t)
  const [a, b, other] = [await downloader(context, "A"), await downloader(context, "B"), await tab(context)]
  await a.stopAfterFirstPart()
  await a.start()
  await a.stopped()
  await b.start()
  await b.queued()
  await other.click("#sign-out")
  await said(other, "Signed out.")
  await a.go()
  await Promise.all([a, b].map(({ page }) => said(page, "The copy is locked. Sign in.")))

  await frostos.signIn(context)
  await other.click("#trust")
  await other.waitForSelector("#note", { state: "visible" })
  assert.deepEqual(await kept(other), { ready: null, records: PART, from: ["A"] })
  assert.equal(await waiting(other), "1")
})
