// What a Study page shows with each item: the heading it stands under, its
// written answer, links, labels, day and minutes. Which item is which, and
// which saved answer is about it, is content.mjs's alone.

import { linkTo, listOf, literal, markdownOf, parts, textOf } from "./markdown.mjs"
import { run } from "./page-code.mjs"

const DIFFICULTY = { E: "Easy", M: "Medium", H: "Hard" }
export const TIER = { official: "Official", reported: "Reported", custom: "Yours" }
const SOURCE = { F: "Faced", H: "Hot", R: "Reported", C: "Curated" }

export const points = (list) => listOf((list ?? []).map(markdownOf))
export const web = ({ url }) => /^https?:/.test(url)

/** One link is the item's own. Several are part of its text. */
export const linked = (body, links) => {
  const kept = links.filter(web)
  return kept.length === 1
    ? { body: parts(body), link: kept[0].url }
    : { body: parts(body, listOf(kept.map(linkTo))) }
}

/** Without empty labels, and without a link that is no web address. */
export function labelled({ tags = [], link, ...shown }) {
  const kept = tags.filter(Boolean).map(String)
  return {
    ...shown,
    ...(kept.length && { tags: kept }),
    ...(link && web({ url: link }) && { link }),
  }
}

const isoDay = (date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-")

// Each page gives [saved key, what is shown with it], keys as in content.mjs.
// `under` is the heading: a title, and what the page says about all of it.
// `answers` only where the items of a section differ: see answersTo in records.mjs.
const PAGES = {
  *dossier(read) {
    let position = 0
    for (const { name, pct, items } of read("patterns")) {
      const under = { title: textOf(name), body: pct }
      for (const { q, d, f, must } of items) {
        const often = f === undefined || f === "—" ? undefined : `Frequency ${f}`
        yield [`:${position++}`, { title: textOf(q), under, tags: [DIFFICULTY[d], must && "Must do", often] }]
      }
    }
  },

  *decsprint(read) {
    const days = new Map(read("ALL").map((day) => [day.d, day]))
    for (const week of read("WEEKS")) {
      const under = { title: `${textOf(week.n)}: ${textOf(week.t)}`, body: markdownOf(week.goal) }
      for (const { d } of week.days) {
        const { items, light } = days.get(d)
        for (const { id, html, star } of items) {
          // The page builds one line for an item: a label, the text, links, a remark.
          const chip = /<span class="chip[^>]*>([^<]*)<\/span>/.exec(html)
          const rest = html.replace(chip?.[0] ?? "", "")
          const [line, remark] = rest.split("<small>")
          const links = [...line.matchAll(/<a href="([^"]+)"[^>]*>(.*?)<\/a>/g)].map(([, url, title]) => ({
            title: textOf(title).replace(/ ↗$/, ""),
            url,
          }))
          const title = links.length > 1 ? line.slice(0, line.indexOf("<a ")).replace(/\s*·\s*$/, "") : line
          yield [`:${id}`, {
            title: textOf(title),
            under,
            day: d,
            answers: star ? ["done", "star"] : ["done"],
            tags: [chip && textOf(chip[1]), light && "Light day"],
            ...linked(markdownOf(remark), links),
          }]
        }
      }
    }
  },

  *leave(read) {
    const names = read("BLOCKS")
    for (const [index, { name, goal, date, blocks, check }] of read("PLAN").entries()) {
      const under = { title: `Day ${index + 1}: ${name}`, body: literal(goal) || undefined }
      const own = `d${index + 1}`
      const common = { under, day: date }
      yield [`day:${own}`, { ...common, title: name }]
      yield [`block:${own}check`, {
        ...common,
        title: "Closing check",
        minutes: check?.mins,
        body: check && parts(literal(check.ask), listOf(check.rubric.map(literal))),
      }]
      for (const [block, { mins, topics }] of Object.entries(blocks)) {
        yield [`block:${own}${block}`, { ...common, title: names[block], minutes: mins }]
        for (const { id, title, k, links = [], diff, opt, deal, redo } of topics) {
          yield [`topic:${id}`, {
            ...common,
            title,
            tags: [names[block], diff, opt && "Optional"],
            answers: ["done", ...(redo ? [] : ["rating"]), ...(deal ? ["problem"] : [])],
            ...linked(literal(k), links.map(([name, url]) => ({ title: name, url }))),
          }]
        }
      }
    }
  },

  *phase2(read) {
    for (const [b, { name, tier, items }] of read("BANKS").entries()) {
      for (const [i, { q, d, off, a }] of items.entries()) {
        yield [`q:${read(`bankId(${b},${i})`)}`, {
          title: textOf(q),
          under: { title: textOf(name) },
          tags: [DIFFICULTY[d], off ? "Official" : TIER[tier]],
          body: parts(points(a)),
        }]
      }
    }
    for (const [w, { name, tier, round, note, blocks }] of read("WORKED").entries()) {
      yield [`q:${read(`workedId(${w})`)}`, {
        title: textOf(name),
        under: { title: "Worked examples" },
        tags: [TIER[tier], round],
        body: parts(markdownOf(note), ...blocks.map(({ h, items }) => `### ${markdownOf(h)}\n\n${points(items)}`)),
      }]
    }
    for (const [p, { n, date, focus, tasks }] of read("PLAN").entries()) {
      const under = { title: `${textOf(n)}: ${textOf(focus)}`, body: date }
      for (const [t, { t: title, tag }] of tasks.entries()) {
        yield [`day:${read(`taskId(${p},${t})`)}`, { title: textOf(title), under, tags: [tag] }]
      }
    }
    for (const [s, { t, p, prompt }] of read("STORIES").entries()) {
      const under = { title: textOf(t), body: markdownOf(prompt) }
      for (const { k, label, hint } of read("STAR_FIELDS")) {
        yield [`notes:${read(`storyId(${s},${JSON.stringify(k)})`)}`, {
          title: textOf(label), under, tags: [p], body: parts(markdownOf(hint)),
        }]
      }
    }
    for (const { k, label, hint, ph } of read("DOMAIN_FIELDS")) {
      yield [`notes:${read(`domainId(${JSON.stringify(k)})`)}`, {
        title: textOf(label),
        under: { title: "Domain narrative" },
        body: parts(markdownOf(hint), markdownOf(ph)),
      }]
    }
  },

  *sde2(read) {
    for (const [w, { w: week, title, focus, tasks }] of read("PLAN").entries()) {
      const under = { title: `${textOf(week)}: ${textOf(title)}`, body: markdownOf(focus) }
      for (const [t, { d, t: text }] of tasks.entries()) {
        yield [`tasks:${w}-${t}`, { title: textOf(text), under, tags: [d] }]
      }
    }
    for (const [g, { p, items }] of read("DSA").entries()) {
      for (const [i, [title, d]] of items.entries()) {
        yield [`dsa:${g}-${i}`, { title: textOf(title), under: { title: textOf(p) }, tags: [DIFFICULTY[d]] }]
      }
    }
    for (const [i, { c, s, q }] of read("QUESTIONS").entries()) {
      yield [`q:${i}`, { title: textOf(q), under: { title: textOf(c) }, tags: [SOURCE[s]] }]
    }
  },

  *studyplan(read) {
    for (const [w, { n, t: name, goal, tasks }] of read("PLAN").entries()) {
      const under = { title: `${textOf(n)}: ${textOf(name)}`, body: markdownOf(goal) }
      for (const [t, { x, s, trap }] of tasks.entries()) {
        yield [`:${w}-${t}`, { title: textOf(x), under, tags: [trap && "Trap"], body: parts(markdownOf(s)) }]
      }
    }
  },

  *superjava(read) {
    for (const [t, { name, links = [], items }] of read("TOPICS").entries()) {
      const reading = links.map(({ t: title, url }) => ({ title, url })).filter(web)
      const under = { title: textOf(name), body: parts(listOf(reading.map(linkTo))) }
      for (const [i, { q, d, a, iv, url }] of items.entries()) {
        yield [`q:${t}-${i}`, {
          title: textOf(q),
          under,
          tags: [DIFFICULTY[d], iv && "Interview"],
          body: parts(points(a)),
          link: url,
        }]
      }
    }
  },

  // Written as HTML: a day's heading, a section's heading, then its boxes.
  *sysdesign(_, html) {
    const parts = /<h2>(.*?)<\/h2>|<h3 class="sec">(.*?)<\/h3>|<input type="checkbox" data-id="([^"]+)"[^>]*>([\s\S]*?)<\/label>/g
    let [day, section] = ["", ""]
    for (const [, h2, h3, id, label] of html.matchAll(parts)) {
      if (h2 !== undefined) [day, section] = [textOf(h2), ""]
      else if (h3 !== undefined) section = textOf(h3)
      else {
        const [title, remark] = label.split("<small>")
        yield [`:${id}`, {
          title: textOf(title.replace(/<a .*/s, "")) || textOf(title),
          under: { title: day },
          tags: [section],
          ...linked(markdownOf(remark), [...title.matchAll(/<a href="([^"]+)"[^>]*>(.*?)<\/a>/g)].map(
            ([, url, name]) => ({ title: textOf(name), url })
          )),
        }]
      }
    }
  },

  *vd(read) {
    const [problems, types] = [read("P"), read("TYPE")]
    const urlOf = (slug) => read(`LC(${JSON.stringify(slug)})`)
    for (const { W, w, days } of read("SCHEDULE")) {
      const under = {
        title: `Week ${w + 1}: ${W.name}`,
        body: parts(listOf([W.dsa, W.hld, W.lld, W.java].filter(Boolean).map(literal))),
      }
      for (const { date, tasks } of days) {
        for (const { id, type, mins, title, desc, probs, links = [] } of tasks) {
          const all = probs
            ? probs.map((slug) => ({ title: problems[slug].title, url: urlOf(slug) }))
            : links.map(([name, url]) => ({ title: name, url }))
          yield [`task:${id}`, {
            title, under, day: isoDay(date), minutes: mins, tags: [types[type]],
            ...linked(literal(desc), all),
          }]
        }
      }
    }
    for (const [slug, { n, title, d, pat, co }] of Object.entries(problems)) {
      yield [`problem:${slug}`, {
        title: `${n}. ${title}`,
        under: { title: pat },
        tags: [DIFFICULTY[d], ...(co ?? "").split(", ")],
        link: urlOf(slug),
      }]
    }
    for (const [m, [when, name, about]] of read("MOCKS").entries()) {
      const under = { title: `Mock ${m + 1}: ${name}`, body: parts(literal(when), literal(about)) }
      for (const [r, row] of read("RUBRIC").entries()) yield [`rubric:rb${m}_${r}`, { title: row, under }]
    }
  },
}

/** Saved key to what the page shows with that item. */
export function detailsOf(page, html) {
  return new Map([...PAGES[page](run(html), html)].map(([key, shown]) => [key, labelled(shown)]))
}
