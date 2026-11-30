// Builds RULES.md, the public rules page, from the rule list, the code checks and the critique script, so the page cannot drift from the tool.
import { codeChecks } from '../checks/run.js'
import { LIMITS, RULES, type Rule } from './rules.js'

/** What the critique script says each rule applies to, by rule name. */
function appliesTo(scriptXml: string): Map<string, string> {
  const found = new Map<string, string>()
  for (const [tag] of scriptXml.matchAll(/<invariant\s[^>]*>/g)) {
    const name = /\bname="([^"]+)"/.exec(tag)?.[1]
    const applies = /\bapplies-to="([^"]+)"/.exec(tag)?.[1]
    if (name && applies) found.set(name, applies)
  }
  return found
}

/** Who checks the rule, in a few words. */
function checkedBy(rule: Rule): string {
  if (!codeChecks(rule.name)) return 'AI review'
  return rule.code ? 'Code, in part; the AI review, all of it' : 'Code'
}

function entry(rule: Rule, applies: string | undefined): string[] {
  const lines = [`## \`${rule.name}\``, '', `**${rule.holds}.**`, '']
  if (applies) lines.push(`Applies to: ${applies}.`, '')
  lines.push(`A problem it catches: ${rule.example}`, '')
  if (!codeChecks(rule.name)) {
    lines.push('Checked by: the AI review (`--review`). It never fails the run.', '')
  } else if (rule.code) {
    lines.push(
      `Code checks: ${rule.code.holds.toLowerCase()}.`,
      '',
      `The AI review checks the whole rule: ${rule.holds.toLowerCase()}.`,
      '',
    )
  } else lines.push('Checked by: code.', '')
  if (codeChecks(rule.name)) lines.push(rule.warning ?? 'Every problem code finds is an error.', '')
  if (rule.limits?.length)
    lines.push('Limits:', '', ...rule.limits.map((limit) => `- ${limit}`), '')
  return lines
}

/** The whole page, in Markdown. `scriptXml` is the current critique script. */
export function rulesPage(scriptXml: string): string {
  const applies = appliesTo(scriptXml)
  const byCode = RULES.filter((rule) => codeChecks(rule.name)).length
  const lines = [
    '# FLOWIE rules',
    '',
    '<!-- Made by `npm run rules-page` from src/report/rules.ts and the critique script. Do not edit by hand. -->',
    '',
    `FLOWIE checks that the parts of a page agree with each other. It has ${RULES.length} rules. Code checks ${byCode} of them, for free and with the same result every run. An AI review, which you switch on with \`--review\`, checks the rest, and the parts of a rule code cannot see.`,
    '',
    '- An **error** fails the run.',
    '- A **warning** is shown and fails the run only with `--strict`.',
    '- What the AI review finds never fails the run.',
    '',
    '| Rule | What it checks | Checked by |',
    '| --- | --- | --- |',
    ...RULES.map(
      (rule) => `| [\`${rule.name}\`](#${rule.name}) | ${rule.holds} | ${checkedBy(rule)} |`,
    ),
    '',
    ...RULES.flatMap((rule) => entry(rule, applies.get(rule.name))),
    '## Limits of the code checks, on every rule',
    '',
    ...LIMITS.map((limit) => `- ${limit}`),
    '',
  ]
  return lines.join('\n')
}
