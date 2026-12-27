import assert from "node:assert/strict"
import { test } from "node:test"

import { signInMode } from "./sign-in-mode.ts"

const GITHUB = {
  SURFSENSE_AUTH: "github",
  SURFSENSE_GITHUB_CLIENT_ID: "synthetic-client",
  SURFSENSE_GITHUB_CLIENT_SECRET: "synthetic", // pragma: allowlist secret
  SURFSENSE_GITHUB_USER_ID: "1001",
  SURFSENSE_ORIGIN: "https://mac.example.ts.net/",
}

test("one GitHub account, by its number, on one address", () => {
  assert.deepEqual(signInMode(GITHUB), {
    kind: "github",
    github: {
      clientId: "synthetic-client",
      clientSecret: "synthetic", // pragma: allowlist secret
      userId: 1001,
      origin: "https://mac.example.ts.net",
    },
  })
  assert.deepEqual(signInMode({}), { kind: "password" })
  assert.deepEqual(signInMode({ SURFSENSE_AUTH: "none" }), { kind: "none" })
})

test("a setting missing or wrong stops the start and is named, never opening the app", () => {
  for (const name of Object.keys(GITHUB).slice(1)) {
    assert.throws(() => signInMode({ ...GITHUB, [name]: " " }), new RegExp(name))
  }
  const wrong = {
    SURFSENSE_GITHUB_USER_ID: ["froster", "0", "-1", "1e3", "99999999999999999999"],
    SURFSENSE_ORIGIN: ["mac.example.ts.net", "http://mac.example.ts.net", "https://mac.example.ts.net/app"],
    SURFSENSE_PASSWORD: ["correct horse battery"],
  }
  for (const [name, values] of Object.entries(wrong)) {
    for (const value of values) assert.throws(() => signInMode({ ...GITHUB, [name]: value }), new RegExp(name))
  }
  // A test on this machine needs no certificate.
  assert.equal(signInMode({ ...GITHUB, SURFSENSE_ORIGIN: "http://localhost:4931" }).kind, "github")
})
