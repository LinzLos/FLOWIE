// Tests checking a built site from its folder: the private server hands out only that folder's files to this machine, and a page built by a script is read offline and checked. The browser tests are skipped on a machine with no browser.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { loadBuilt } from '../dist/checks/run.js'
import { findBrowser } from '../dist/page/browser.js'
import { find, serveFolder } from '../dist/page/serve.js'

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

test('with nothing named, it checks the built site it finds, and says which folder', async (t) => {
  if (!findBrowser()) return t.skip('no browser on this machine')
  // A project with its site in build/, the second place it looks, and a dist/ that holds no site.
  const project = mkdtempSync(join(tmpdir(), 'flowie-project-'))
  cpSync(SITE, join(project, 'build'), { recursive: true })
  mkdirSync(join(project, 'dist'))
  const run = spawnSync('node', [resolve('dist/cli.js'), '--out', 'out'], {
    cwd: project,
    encoding: 'utf8',
  })
  assert.match(run.stdout, /Checking the built site in build\//)
  assert.equal(run.status, 0, 'the home page has no problems')
  // Its hints leave the folder out too, since the person named none.
  assert.match(run.stdout, /npx flowie-check --review/)
  const report = JSON.parse(readFileSync(join(project, 'out', 'report.json'), 'utf8'))
  assert.equal(report.target, 'build')
  assert.equal(report.target_type, 'folder')

  // verify, with nothing named, looks in the same place.
  const verify = spawnSync('node', [resolve('dist/cli.js'), 'verify', '--out', 'out'], {
    cwd: project,
    encoding: 'utf8',
  })
  assert.match(verify.stdout, /Checking the built site in build\//)
})

test('with nothing named and no built site, it says what to type and checks nothing', () => {
  const empty = mkdtempSync(join(tmpdir(), 'flowie-empty-'))
  const run = spawnSync('node', [resolve('dist/cli.js')], { cwd: empty, encoding: 'utf8' })
  assert.equal(run.status, 2)
  assert.match(run.stdout, /No built site in dist\/, build\/, out\/\. Build your site first/)
})

test('since last run compares a page of a built site only with runs of that page', async (t) => {
  if (!findBrowser()) return t.skip('no browser on this machine')
  const out = mkdtempSync(join(tmpdir(), 'flowie-pages-'))
  const run = (...pages) => {
    spawnSync('node', ['dist/cli.js', SITE, ...pages, '--out', out], { encoding: 'utf8' })
    return JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'))
  }
  // /settings has one problem; the home page has none.
  assert.deepEqual(run('/settings').pages, ['/settings'])
  // The home page was never checked before, so nothing is "fixed" or "new" on it.
  assert.equal(run().since, undefined)
  // Both pages: the home page is compared with its last run, and /settings with its own.
  const both = run('/', '/settings').since
  assert.deepEqual([both.fixed.length, both.added.length], [0, 0])
  // /settings again, after a run of both pages: its problem is still open, not fixed and new.
  const again = run('/settings').since
  assert.deepEqual([again.fixed.length, again.added.length, again.still], [0, 0, 1])
})

/** A built site the way a static export writes it: about.html for /about, team/index.html for /team. */
function exported() {
  const site = mkdtempSync(join(tmpdir(), 'flowie-export-'))
  mkdirSync(join(site, 'team'))
  writeFileSync(join(site, 'index.html'), '<nav><a href="#a">A</a></nav><h2 id="a">A</h2>')
  writeFileSync(
    join(site, 'about.html'),
    '<nav><a href="#people">Team</a><a href="#jobs">Jobs</a></nav><h2 id="people">People</h2>',
  )
  writeFileSync(join(site, 'team', 'index.html'), '<nav><a href="#x">Missing</a></nav>')
  return site
}

test('a page is found the way a host finds it, and the app stands in only when nothing else is there', () => {
  // The server works on the folder's real path; a temporary folder on macOS sits behind a link.
  const site = realpathSync(exported())
  const root = find(site, '/').file
  assert.equal(find(site, '/about').file, join(site, 'about.html'), '/about is about.html')
  assert.deepEqual(find(site, '/team'), { redirect: '/team/' }, 'a folder is visited with its "/"')
  assert.equal(find(site, '/team/').file, join(site, 'team', 'index.html'))
  assert.deepEqual(find(site, '/settings'), { file: root, app: true }, 'an app page says so')
  assert.equal(find(site, '/typo.html'), undefined, 'a file that is not there is not the app')
})

test('a named page of a built site is the page itself, never the home page in its place', async (t) => {
  if (!findBrowser()) return t.skip('no browser on this machine')
  const site = exported()
  const out = mkdtempSync(join(tmpdir(), 'flowie-export-out-'))
  const about = spawnSync('node', ['dist/cli.js', site, '/about', '--out', out], {
    encoding: 'utf8',
  })
  assert.equal(about.status, 1, 'about.html has a wrong label and a missing section')
  assert.match(about.stdout, /Link "Team" opens "People"/)

  const app = spawnSync('node', ['dist/cli.js', site, '/settings', '--out', out], {
    encoding: 'utf8',
  })
  assert.match(app.stdout, /has no file of its own, so the app's index.html was read/)
})

test('a named page that is not in the built folder is said, and nothing is checked', () => {
  const site = exported()
  const out = mkdtempSync(join(tmpdir(), 'flowie-export-out-'))
  const run = spawnSync('node', ['dist/cli.js', site, '/typo.html', '--out', out], {
    encoding: 'utf8',
  })
  assert.equal(run.status, 2)
  assert.match(run.stderr, /answers \/typo\.html, so nothing was checked/)
})

test('with nothing named and two built sites, it names both and checks neither, so a stale one never passes', () => {
  const project = mkdtempSync(join(tmpdir(), 'flowie-project-'))
  cpSync(SITE, join(project, 'dist'), { recursive: true })
  cpSync(SITE, join(project, 'build'), { recursive: true })
  for (const verb of [[], ['verify'], ['map']]) {
    const run = spawnSync('node', [resolve('dist/cli.js'), ...verb], {
      cwd: project,
      encoding: 'utf8',
    })
    assert.equal(run.status, 2, verb.join(' '))
    // The command it suggests keeps what was asked: verify and map stay verify and map.
    const said = ['npx flowie-check', ...verb, 'dist/'].join(' ')
    assert.ok(run.stdout.includes(`Found dist/ and build/. Name the one to check: ${said}`))
    assert.match(run.stdout, /Nothing was checked/)
  }
})

test('every browser the "no browser" message names is looked for on every system', async () => {
  const { USUAL, noBrowser } = await import('../dist/page/browser.js')
  const said = noBrowser()
  for (const [system, paths] of Object.entries(USUAL))
    for (const name of ['Chrome', 'Chromium', 'Edge', 'Brave']) {
      assert.ok(said.includes(name), name)
      const look = name === 'Edge' ? /edge/i : name === 'Brave' ? /brave/i : new RegExp(name, 'i')
      assert.ok(
        paths.some((path) => look.test(path)),
        `${name} is not looked for on ${system}`,
      )
    }
})
