// Where the keyboard is on the tracker pages, which only a real browser shows:
// it takes the focus off a control that is switched off, and draws the ring.
// The built app, the replies the backend pins, no tracker account.
import assert from "node:assert/strict"
import { after, before, test, type TestContext } from "node:test"

import { chromium, type Browser, type Page, type Route } from "playwright"

import contract from "../backend/tests/unit/trackers/detail_contract.json" with { type: "json" }
import { startFrostOS, type FrostOS } from "./frostos-server.ts"

type Id = keyof typeof contract
const SIZES = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } }

let browser: Browser
let frostos: FrostOS
before(async () => {
  browser = await chromium.launch()
  frostos = await startFrostOS()
})
after(async () => {
  await browser.close()
  await frostos.stop()
})

/** The app on one tracker page, every tracker read counted and answered here. */
async function tracker(
  t: TestContext,
  title: string,
  { size = "desktop", dark = false }: { size?: keyof typeof SIZES; dark?: boolean } = {},
) {
  const context = await browser.newContext({
    locale: "en-US",
    colorScheme: dark ? "dark" : "light",
  })
  t.after(() => context.close())
  const known: Record<string, unknown> = {
    "/api/llm/onboarding": { completed: true },
    "/api/llm/selection/text_gen": null,
    "/api/workspaces": [{ id: 1, name: "Invented", created_at: "", updated_at: "" }],
    "/api/trackers/links": { links: [] },
  }
  const reads: Id[] = []
  let hold: ((route: Route) => void) | null = null
  await context.route("**/api/**", (route) => {
    const { pathname } = new URL(route.request().url())
    const id = pathname.replace("/api/trackers/", "") as Id
    if (id in contract) {
      reads.push(id)
      return hold ? hold(route) : route.fulfill({ json: contract[id] })
    }
    return pathname in known ? route.fulfill({ json: known[pathname] }) : route.fulfill({ status: 503 })
  })
  await frostos.signIn(context)
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  await page.goto(`${frostos.origin}/`)
  // Opened from the sidebar, which a phone's width puts away.
  await page.setViewportSize(SIZES.desktop)
  await page.getByRole("button", { name: "Trackers", exact: true }).click()
  await page.getByRole("list", { name: "Trackers" }).getByRole("button", { name: title }).click()
  await page.setViewportSize(SIZES[size])
  await page.getByRole("heading", { level: 1, name: title }).waitFor()
  return {
    page,
    reads,
    /** The next read waits; the answer is whatever the test gives it. */
    holdNext: () =>
      new Promise<Route>((resolve) => {
        hold = (route) => {
          hold = null
          resolve(route)
        }
      }),
  }
}

/** Tab, as often as it takes, until `name` has the focus. */
async function tabTo(page: Page, role: "button" | "combobox", name: string) {
  const control = page.getByRole(role, { name, exact: true })
  await control.waitFor()
  await page.getByRole("heading", { level: 1 }).focus()
  for (let tries = 0; tries < 40; tries++) {
    await page.keyboard.press("Tab")
    if (await control.evaluate((element) => element === document.activeElement)) return control
  }
  throw new Error(`Tab never reached ${name}`)
}

const focused = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.tagName)

const PAGES: [string, Id][] = [
  ["Study Sprint", "study"],
  ["LeetCode", "leetcode"],
  ["Health & Sleep", "health"],
  ["Gym", "health"],
  ["Expenses", "expenses"],
]
for (const size of ["desktop", "phone"] as const)
  for (const [title, id] of PAGES)
    test(`Refresh keeps the focus and reads once: ${title}, ${size}`, async (t) => {
      const { page, reads, holdNext } = await tracker(t, title, { size })
      const name = `Refresh ${title}`
      for (const outcome of ["success", "failure"]) {
        const refresh = await tabTo(page, "button", name)
        const before = reads.length
        const held = holdNext()
        await page.keyboard.press("Enter")
        const route = await held
        await page.waitForSelector(`[aria-label="${name}"] .animate-spin`)
        // A browser takes the focus away a moment after the button is switched off.
        await page.waitForTimeout(150)
        assert.equal(await focused(page), name, "while it reads")
        assert.equal(await refresh.getAttribute("aria-disabled"), "true")
        await page.keyboard.press("Enter")
        await page.keyboard.press("Space")
        await refresh.click({ force: true })
        await page.waitForTimeout(150)
        assert.equal(reads.length, before + 1, "a second read was started")
        assert.equal(await focused(page), name)

        await (outcome === "success" ? route.fulfill({ json: contract[id] }) : route.fulfill({ status: 503 }))
        await page.waitForSelector(`[aria-label="${name}"] .animate-spin`, { state: "detached" })
        assert.equal(await focused(page), name, `after ${outcome}`)
        assert.equal(await page.getByText(/^Sync failed\. Showing values/).count(), outcome === "failure" ? 1 : 0)
      }
      // Free again: the next press reads.
      const before = reads.length
      await page.keyboard.press("Enter")
      await page.waitForSelector(`[aria-label="${name}"] .animate-spin`, { state: "detached" })
      assert.equal(reads.length, before + 1)
    })

/** The colour 2 px outside the middle of each side, as painted. */
async function around(page: Page, box: { x: number; y: number; width: number; height: number }) {
  const shot = await page.screenshot({ animations: "disabled" })
  const { x, y, width, height } = box
  const points = [
    [x + width / 2, y - 2],
    [x + width + 1, y + height / 2],
    [x + width / 2, y + height + 1],
    [x - 2, y + height / 2],
  ]
  return page.evaluate(
    async ([png, points]) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob())
      const canvas = new OffscreenCanvas(image.width, image.height).getContext("2d")!
      canvas.drawImage(image, 0, 0)
      return points.map(([x, y]) => [...canvas.getImageData(Math.floor(x), Math.floor(y), 1, 1).data].join())
    },
    [shot.toString("base64"), points] as const,
  )
}

// On a Mac an arrow opens the system's own menu, which no page can see into. A
// letter picks the option it starts on every platform, with the menu closed.
const ARROWS_PICK = process.platform !== "darwin"
const DROPDOWNS = [
  { title: "Study Sprint", name: "Status", first: "all", letter: "p", value: "pending", rows: /^\d+ questions?$/ },
  { title: "LeetCode", name: "Sort", first: "due", letter: "n", value: "title", rows: /^\d+ problems?$/ },
]
for (const size of ["desktop", "phone"] as const)
  for (const dark of [false, true])
    for (const { title, name, first, letter, value, rows } of DROPDOWNS)
      test(`a dropdown shows the ring and takes the keys: ${title}, ${size}, ${dark ? "dark" : "light"}`, async (t) => {
        const { page } = await tracker(t, title, { size, dark })
        if (title === "LeetCode") await page.getByRole("button", { name: /^Show / }).click()
        const ring = (element: Element) => getComputedStyle(element).boxShadow
        const button = await tabTo(page, "button", `Refresh ${title}`)
        await page.waitForTimeout(200) // The button's ring fades in.
        const expected = await button.evaluate(ring)

        const select = await tabTo(page, "combobox", name)
        await page.waitForTimeout(200)
        assert.equal(await select.evaluate(ring), expected)
        const box = (await select.boundingBox())!
        const painted = await around(page, box)
        if (process.env.FOCUS_SHOTS)
          await page.screenshot({ path: `${process.env.FOCUS_SHOTS}/${title}-${size}-${dark ? "dark" : "light"}.png` })

        await select.evaluate((element) => (element as HTMLElement).blur())
        for (const [side, colour] of (await around(page, box)).entries())
          assert.notEqual(painted[side], colour, `no ring on side ${side}`)
        await tabTo(page, "combobox", name)

        assert.equal(await select.inputValue(), first)
        if (ARROWS_PICK) {
          await page.keyboard.press("ArrowDown")
          assert.equal(await select.inputValue(), value)
          await page.keyboard.press("Home")
          assert.equal(await select.inputValue(), first)
        }
        await page.keyboard.press(letter)
        assert.equal(await select.inputValue(), value)
        assert.equal(await focused(page), name)
        await page.getByText(rows).first().waitFor()
        await page.keyboard.press("Tab")
        assert.equal(await select.inputValue(), value)
        assert.notEqual(await focused(page), name)
        assert.notEqual(await select.evaluate(ring), expected)
      })
