// The pages' HTML as Markdown: FrostOS never shows HTML that it was handed.

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " " }
const TAG = /<(\/?)(a|b|strong|i|em|code|small|span|br)\b([^>]*)>/g

const decoded = (html) =>
  html
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&(\w+);/g, (whole, name) => ENTITIES[name] ?? whole)

/** Only what the pages use as tags is one: the rest is text, such as List<Object>. */
export const textOf = (html) => decoded(String(html ?? "").replace(TAG, " ")).replace(/\s+/g, " ").trim()

const escaped = (text) => text.replace(/[\\`*_[\]<]/g, "\\$&")

/** Text that is no markup, written so that it stays none. */
export const literal = (text) => escaped(String(text ?? "")).trim()

const fence = (code) => (code.includes("`") ? `\`\` ${code} \`\`` : `\`${code}\``)

export const linkTo = ({ title, url }) => `[${literal(title)}](${url})`

export function markdownOf(html) {
  const source = String(html ?? "")
  let [out, at, code, target] = ["", 0, null, null]
  const say = (piece) => {
    if (code === null) out += escaped(decoded(piece))
    else code += decoded(piece)
  }
  for (const { index, 0: whole, 1: closing, 2: name, 3: rest } of source.matchAll(TAG)) {
    say(source.slice(at, index))
    at = index + whole.length
    if (name === "code") {
      if (closing) out += fence(code ?? "")
      code = closing ? null : ""
    } else if (code !== null) continue
    else if (name === "b" || name === "strong") out += "**"
    else if (name === "i" || name === "em") out += "*"
    else if (name === "br" || (name === "small" && !closing)) out += "\n"
    else if (name === "a") {
      if (closing) out += target ? `](${target})` : ""
      else {
        target = /href="(https?:[^"]+)"/.exec(rest)?.[1]
        out += target ? "[" : ""
      }
    }
  }
  say(source.slice(at))
  return out.trim()
}

/** A page's own block of HTML: tables, code and text. */
export const blocksOf = (html) =>
  parts(
    ...html.split(/(<table[\s\S]*?<\/table>|<pre>[\s\S]*?<\/pre>)/).map((block) => {
      if (block.startsWith("<table")) return tableOf(block)
      if (block.startsWith("<pre")) return `\`\`\`\n${decoded(block.replace(/<\/?(pre|code)>/g, ""))}\n\`\`\``
      return markdownOf(block.replace(/<\/?div[^>]*>/g, "\n"))
    })
  )

function tableOf(html) {
  const rows = [...html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, row]) =>
    [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map(([, cell]) =>
      markdownOf(cell).replace(/\|/g, "\\|").replace(/\n/g, " ")
    )
  )
  const line = (cells) => `| ${cells.join(" | ")} |`
  return [line(rows[0]), line(rows[0].map(() => "---")), ...rows.slice(1).map(line)].join("\n")
}

export const listOf = (points) => points.map((point) => `- ${point}`).join("\n")

/** Parts that are there, each a paragraph. Nothing at all is undefined. */
export const parts = (...given) => given.filter(Boolean).join("\n\n") || undefined
