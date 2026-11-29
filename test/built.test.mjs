// Tests checking a built site from its folder: the private server hands out only that folder's files to this machine, and a page built by a script is read offline and checked. The browser tests are skipped on a machine with no browser.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { loadBuilt } from '../dist/checks/run.js'
import { findBrowser } from '../dist/page/browser.js'
import { serveFolder } from '../dist/page/serve.js'

const SITE = 'test/built'

/** One raw request, so a path such as "/../x" reaches the server exactly as written. */
function ask(origin, path, options = {}) {
  const { hostname, port } = new URL(origin)
  return new Promise((resolve, reject) => {
    const sent = request({ hostname, port, path, method: 'GET', ...options }, (response) => {
      let body = ''
      response.on('data', (chunk) => (body += chunk))
      response.on('end', () =>
        resolve({ status: response.statusCode, body, type: response.headers['content-type'] }),
      )
    })
    sent.on('error', reject)
    sent.end()
  })
}

test('the server hands out the folder, and an app address with no file gets the app', async () => {
  const site = await serveFolder(SITE)
  try {
    assert.match(site.origin, /^http:\/\/127\.0\.0\.1:\d+$/)
    const home = await ask(site.origin, '/')
    assert.equal(home.status, 200)
    assert.match(home.type, /text\/html/)
    assert.match((await ask(site.origin, '/assets/app.js')).type, /javascript/)
    assert.equal((await ask(site.origin, '/settings')).body, home.body)
    assert.equal((await ask(site.origin, '/missing.png')).status, 404)
    // A folder is never listed: an address with no file ending gets the app, as on a host for a single-page app.
    assert.equal((await ask(site.origin, '/assets/')).body, home.body)
  } finally {
    await site.close()
  }
})

test('the server refuses anything outside the folder, anything but a read, and any other address', async () => {
  // A copy of the site with a link pointing out of it, next to a file that must stay out of reach.
  const outer = mkdtempSync(join(tmpdir(), 'flowie-built-'))
  writeFileSync(join(outer, 'secret.txt'), 'not for serving')
  cpSync(SITE, join(outer, 'site'), { recursive: true })
  symlinkSync(join(outer, 'secret.txt'), join(outer, 'site', 'link.txt'))

  const site = await serveFolder(join(outer, 'site'))
  try {
    for (const path of [
      '/../secret.txt',
      '/%2e%2e/secret.txt',
      '/assets/../../secret.txt',
      '/link.txt',
    ]) {
      const answer = await ask(site.origin, path)
      assert.equal(answer.status, 404, path)
      assert.doesNotMatch(answer.body, /not for serving/, path)
    }
    assert.equal((await ask(site.origin, '/', { method: 'POST' })).status, 405)
    assert.equal((await ask(site.origin, '/', { method: 'DELETE' })).status, 405)
    assert.equal((await ask(site.origin, '/', { headers: { host: 'evil.example' } })).status, 403)
  } finally {
    await site.close()
  }
})

test('a page built by a script is read from its folder, offline, and checked', async (t) => {
  if (!findBrowser()) return t.skip('no browser on this machine')
  const { pages, target, type } = await loadBuilt(SITE, ['/'])
  assert.equal(target, SITE)
  assert.equal(type, 'folder')
  assert.equal(pages[0].name, `${SITE}/`)
  assert.match(pages[0].html, /<h2>Plans<\/h2>/, 'the script ran and built the page')
  assert.match(pages[0].html, /net:offline/, 'the page could not reach the internet')

  const out = mkdtempSync(join(tmpdir(), 'flowie-built-'))
  const run = spawnSync('node', ['dist/cli.js', SITE, '/', '/settings', '--out', out], {
    encoding: 'utf8',
  })
  assert.equal(run.status, 1)
  const report = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'))
  assert.equal(report.target_type, 'folder')
  assert.deepEqual(report.pages, ['/', '/settings'])
  assert.deepEqual(
    report.findings.map((finding) => `${finding.page} ${finding.defect}`),
    ['/settings Tab "Billing" opens "Payments".'],
  )
  // Nothing about the run's own address (a port that changes every time) is in the report.
  assert.doesNotMatch(JSON.stringify(report), /127\.0\.0\.1/)
  assert.match(readFileSync(join(out, 'report.html'), 'utf8'), /Built site: test\/built/)
})

test('after a built folder, anything that is not a page path is a mistake', () => {
  const run = spawnSync('node', ['dist/cli.js', SITE, 'settings'], { encoding: 'utf8' })
  assert.equal(run.status, 2)
  assert.match(run.stderr, /name its pages as paths that start with "\/"/)
})
