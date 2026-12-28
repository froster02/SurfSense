// Runs a Study page's own code to read the lists it builds, so that nothing is
// copied from the private source repository into this one.

import vm from "node:vm"

// Enough of a browser for the pages' start-up code: every lookup gives another
// stand-in. A list that is built before the first failure is still readable.
function standIn() {
  const target = () => {}
  const proxy = new Proxy(target, {
    get(_, name) {
      if (name === Symbol.toPrimitive) return () => ""
      if (name === Symbol.iterator) return () => [][Symbol.iterator]()
      if (name === "length") return 0
      return proxy
    },
    set: () => true,
    apply: () => proxy,
    construct: () => proxy,
  })
  return proxy
}

/** Reads an expression out of a page whose code has run. */
export function run(html) {
  const page = standIn()
  const context = vm.createContext({
    window: page,
    document: page,
    navigator: page,
    location: page,
    Chart: page,
    ESS: page,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    addEventListener() {},
    getComputedStyle: () => page,
    setTimeout() {},
    setInterval() {},
    clearTimeout() {},
    clearInterval() {},
    console: { log() {}, warn() {}, error() {} },
  })
  for (const [, code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    try {
      vm.runInContext(code, context, { timeout: 5000 })
    } catch {
      // The lists above the failure are read below; a missing one is an error there.
    }
  }
  return (expression) => vm.runInContext(expression, context, { timeout: 5000 })
}
