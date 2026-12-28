// What the pages show to read and no answer is about: cheat sheets, flash
// cards, scenarios, design lists, tips. Only lists in the pages' code; text
// written straight into a page is not read.

import { labelled, linked, points, TIER, web } from "./details.mjs"
import { blocksOf, linkTo, listOf, literal, markdownOf, parts, textOf } from "./markdown.mjs"
import { run } from "./page-code.mjs"

const linksOf = (list = []) => list.map(([title, url]) => ({ title, url }))

const PAGES = {
  *leave(read) {
    const under = { title: "Problems to deal" }
    for (const [n, title, slug] of read("DEALS")) {
      yield { under, title: `${n}. ${title}`, link: read(`LC(${JSON.stringify(slug)})`) }
    }
  },

  *phase2(read) {
    for (const { name, tier, tag, sub, steps } of read("FRAMEWORKS")) {
      yield {
        under: { title: "Frameworks" },
        title: textOf(name),
        tags: [TIER[tier], tag],
        body: parts(markdownOf(sub), points(steps)),
      }
    }
    for (const { name, tier, html } of read("CHEATS")) {
      yield { under: { title: "Cheat sheets" }, title: textOf(name), tags: [TIER[tier]], body: blocksOf(html) }
    }
    for (const { name, tier, items } of read("PITFALLS")) {
      yield { under: { title: "Pitfalls" }, title: textOf(name), tags: [TIER[tier]], body: points(items) }
    }
  },

  *vd(read) {
    for (const { q, h } of read("SCENARIOS")) {
      yield { under: { title: "Production scenarios" }, title: q, body: listOf(h.map(literal)) }
    }
    for (const [list, title] of [["HLD", "High-level design"], ["LLD", "Low-level design"]]) {
      for (const { t, co, u, k } of read(list)) {
        yield { under: { title }, title: t, tags: (co ?? "").split(", "), link: u, body: listOf(k.map(literal)) }
      }
    }
    for (const [about, question, answer] of read("FLASH")) {
      yield { under: { title: `Flash cards: ${about}` }, title: question, tags: ["Flash card"], body: literal(answer) }
    }
    for (const [about, links] of read("RESOURCES")) {
      yield { under: { title: "Resources" }, title: about, body: listOf(linksOf(links).filter(web).map(linkTo)) }
    }
    for (const [title, text] of read("TIPS")) {
      yield { under: { title: "Tips" }, title, body: literal(text) }
    }
    for (const { t, p, s } of read("PULSE")) {
      yield { under: { title: "Market" }, title: t, ...linked(literal(p), linksOf(s)) }
    }
  },
}

export const materialsOf = (page, html) =>
  PAGES[page] ? [...PAGES[page](run(html))].map(labelled) : []
