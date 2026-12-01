// Makes the live example page: FLOWIE's report with a "GitHub repo" link at the top, styled like Tiny Wire's.
// Usage: node scripts/live_example.mjs <report.html> <out.html>
import { readFileSync, writeFileSync } from 'node:fs'

const [from, to] = process.argv.slice(2)
let html = readFileSync(from, 'utf8')

const STYLE = `<style>
  .repo-link { display: inline-flex; align-items: center; gap: var(--space-4); margin-bottom: var(--space-16);
    font-size: var(--text-md); color: var(--text-secondary); line-height: 1.4; text-decoration: none;
    transition: color var(--duration-fast); }
  .repo-link:hover { color: var(--brand); }
  .repo-link:focus-visible { outline: none; box-shadow: var(--shadow-focus); border-radius: var(--radius-xs); }
</style>
</head>`
const LINK = `<main class="report-page">
    <a class="repo-link" href="https://github.com/LinzLos/FLOWIE" target="_blank" rel="noopener">GitHub repo ↗</a>`

// Each place must be found exactly once, so a change to the report's markup stops the publish instead of
// quietly dropping the link.
for (const [find, put] of [
  ['</head>', STYLE],
  ['<main class="report-page">', LINK],
]) {
  if (html.split(find).length !== 2) throw new Error(`Expected "${find}" once in ${from}.`)
  html = html.replace(find, put)
}
writeFileSync(to, html)
