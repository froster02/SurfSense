// What the preview could not settle, as questions the owner answers in a file.

const shown = (value) => (typeof value === "string" ? value : JSON.stringify(value))
const same = (one, other) => JSON.stringify(one) === JSON.stringify(other)
const NONE = { none: { label: "leave it out" } }

/**
 * Question id to { about, choices, unsettles? }. A choice is { label, take? }, where `take`
 * is the record to keep. `unsettles` names a record the question puts in doubt.
 */
export function questionsOf({ pages }) {
  const questions = new Map()
  for (const { page, rows, holders, broken } of pages) {
    for (const { id, kind, title, outcome, values } of rows) {
      // The pages wrote settings for themselves; README.md says they stay behind.
      if (kind === "setting" || outcome === "same" || outcome === "add") continue
      const choices = { ...NONE }
      values.forEach(({ source, value }, at) => {
        choices[at + 1] = { label: `${source}: ${shown(value)}`, take: { id, kind, title, value } }
      })
      questions.set(id, { about: `${title} (${kind})`, choices })
    }
    for (const { label, ambiguous, unmatched, unreadable } of holders) {
      for (const { kind, key, value, alsoSaved, meanings } of ambiguous) {
        const twice = alsoSaved !== undefined
        const id = `${page}/key:${key}/${kind}`
        const question = questions.get(id) ?? { about: `saved as "${key}" (${kind})`, choices: { ...NONE } }
        if (twice) question.unsettles = `${meanings[0].id}/${kind}`
        for (const meaning of meanings) {
          for (const taken of twice ? [value, alsoSaved] : [value]) {
            const text = `${meaning.title}: ${shown(taken)}`
            if (Object.values(question.choices).some((choice) => choice.label === text)) continue
            question.choices[Object.keys(question.choices).length] = {
              label: text,
              take: { id: `${meaning.id}/${kind}`, kind, title: meaning.title, value: taken },
            }
          }
        }
        questions.set(id, question)
      }
      for (const { key, value } of [...unmatched, ...unreadable]) {
        questions.set(`${page}/lost:${label}/${key}`, {
          about: `not understood, in ${label}: ${key} = ${shown(value)}`,
          choices: NONE,
        })
      }
    }
    for (const label of broken) {
      questions.set(`${page}/broken:${label}`, {
        about: `the whole page ${page} in ${label} cannot be read`,
        choices: NONE,
      })
    }
  }
  return questions
}

/** The file to fill in. An answer stays only while its question reads as it did. */
export function toAnswer(questions, answered = {}) {
  return Object.fromEntries(
    [...questions].map(([id, { about, choices }]) => {
      const labels = Object.fromEntries(Object.entries(choices).map(([name, { label }]) => [name, label]))
      const before = answered[id]
      const holds =
        before?.about === about && same(before.choices, labels) && Object.hasOwn(choices, before.choose ?? "")
      return [id, { about, choices: labels, choose: holds ? before.choose : null }]
    })
  )
}

/** { taken, doubted, open }: records chosen, records no longer settled, and questions left. */
export function settle(questions, answered) {
  const answers = toAnswer(questions, answered)
  const taken = []
  const doubted = new Set()
  let open = 0
  for (const [id, { choices, unsettles }] of questions) {
    const { choose } = answers[id]
    if (unsettles) doubted.add(unsettles)
    if (choose === null) open++
    else if (choices[choose].take) taken.push({ ...choices[choose].take, from: id })
  }
  return { taken, doubted, open }
}
