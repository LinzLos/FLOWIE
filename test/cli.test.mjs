// Tests the command's own words, outside any check: --version, and how a mistake is shown.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

const PAGE = 'test/pages/clean.html'

const run = (...args) => spawnSync('node', ['dist/cli.js', ...args], { encoding: 'utf8' })

test('--version prints the version alone, the one in package.json', () => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
  const result = run('--version')
  assert.equal(result.status, 0)
  assert.equal(result.stdout, `${version}\n`)
})

test('a mistake is set apart and indented like every other message, and checks nothing', () => {
  const result = run('--nope')
  assert.equal(result.status, 2)
  assert.equal(result.stderr, '\n  Unknown option --nope. Run flowie-check --help.\n\n')

  const out = mkdtempSync(join(tmpdir(), 'flowie-cli-'))
  const verify = run('verify', 'test/pages/clean.html', '--out', out)
  assert.equal(verify.status, 2)
  assert.match(
    verify.stderr,
    /^\n {2}No earlier AI review of test\/pages\/clean\.html is saved here/,
  )
})

test('a page that is only words passes, and says that only its text was checked', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flowie-cli-'))
  const words = join(dir, 'words.html')
  writeFileSync(words, '<p>Just words.</p><p>More words.</p>')
  const result = run(words, '--out', join(dir, 'out'))
  assert.equal(result.status, 0, 'the text was checked and is fine')
  assert.match(result.stdout, /Rules: 1 passed · 6 nothing to check/)
  assert.match(result.stdout, /! Only the text was checked: no menus, links or headings here\./)
  assert.match(result.stdout, /✓ Passed/)
  const page = readFileSync(join(dir, 'out', 'report.html'), 'utf8')
  assert.match(page, /Only the text was checked: no menus, links or headings here\./)
  // A page with a menu says nothing of the kind.
  const full = run('test/pages/clean.html', '--out', join(dir, 'out2'))
  assert.doesNotMatch(full.stdout, /Only the text was checked/)
})

test('a run that checked nothing on one page never says "Passed", warnings or not', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flowie-cli-'))
  const empty = join(dir, 'empty.html')
  writeFileSync(empty, '<main><img src="hero.png" alt=""></main>')
  const result = run('test/pages/close-label.html', empty, '--out', join(dir, 'out'))
  assert.equal(result.status, 2, 'one page had nothing to check')
  assert.doesNotMatch(result.stdout, /Passed/)
  assert.match(result.stdout, /– /)
  const page = readFileSync(join(dir, 'out', 'report.html'), 'utf8')
  assert.match(page, /Nothing to check on 1 of 2/)

  const allowed = run(
    'test/pages/close-label.html',
    empty,
    '--allow-empty',
    '--out',
    join(dir, 'out2'),
  )
  assert.equal(allowed.status, 0)
  assert.match(allowed.stdout, /Passed with 1 warning/)
})

test('a FLOWIE_BROWSER that points nowhere is named, not taken for no browser at all', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flowie-cli-'))
  const result = spawnSync('node', ['dist/cli.js', 'test/built', '--out', join(dir, 'o')], {
    encoding: 'utf8',
    env: { ...process.env, FLOWIE_BROWSER: '/nowhere/chrome' },
  })
  assert.equal(result.status, 2)
  assert.match(
    result.stderr,
    /FLOWIE_BROWSER is set to \/nowhere\/chrome, and there is no browser there/,
  )
})

test('options are read the usual ways, and a missing value is said plainly', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flowie-cli-'))
  const equals = run('test/pages/clean.html', `--out=${join(dir, 'o')}`)
  assert.equal(equals.status, 0)
  assert.ok(
    readFileSync(join(dir, 'o', 'report.json'), 'utf8'),
    '--out=folder works like --out folder',
  )
  assert.equal(run('test/pages/clean.html', '--out').stderr, '\n  --out needs a value.\n\n')
  assert.equal(
    run('test/pages/clean.html', '--out', '--review').stderr,
    '\n  --out needs a value.\n\n',
  )
  assert.equal(run('-x').stderr, '\n  Unknown option -x. Run flowie-check --help.\n\n')
})

test('an option given an empty value is a mistake, so nothing is written where the command ran', () => {
  const folder = mkdtempSync(join(tmpdir(), 'flowie-cli-'))
  for (const option of ['--out=', '--agent=', '--answer=', '--lens=']) {
    const extra = option === '--out=' ? [] : ['--review']
    const run = spawnSync('node', [resolve('dist/cli.js'), resolve(PAGE), option, ...extra], {
      cwd: folder,
      encoding: 'utf8',
    })
    assert.equal(run.status, 2, option)
    assert.match(run.stderr, new RegExp(`${option.slice(0, -1)} needs a value`), option)
  }
  assert.deepEqual(readdirSync(folder), [])
})

test("the system's own messages are said in FLOWIE's words, and nothing was checked", () => {
  const folder = mkdtempSync(join(tmpdir(), 'flowie-cli-'))
  const page = join(folder, 'page.html')
  writeFileSync(page, '<p>Hi</p>')
  const said = (...args) => {
    const result = spawnSync('node', [resolve('dist/cli.js'), ...args], {
      cwd: folder,
      encoding: 'utf8',
    })
    assert.equal(result.status, 2, args.join(' '))
    assert.doesNotMatch(result.stderr, /ENOENT|EEXIST|ENOTDIR|EISDIR|EACCES/, args.join(' '))
    return result.stderr
  }
  assert.match(said('report', 'nope.json'), /Nothing at nope\.json\./)
  assert.match(said('validate', 'nope.json'), /Nothing at nope\.json\./)
  assert.match(said('page.html', '--review', '--answer', 'nope.md'), /Nothing at nope\.md\./)
  assert.match(said('page.html', '--out', 'page.html'), /page\.html is a file, not a folder/)
  assert.match(said('report', '.'), /is a folder, not a file/)
})

test('a problem FLOWIE did not expect says so, says nothing was checked, and says where to report it', async () => {
  const { inWords } = await import('../dist/mistakes.js')
  const words = inWords(new TypeError("Cannot read properties of undefined (reading 'x')"))
  assert.match(words, /FLOWIE hit a problem of its own, so nothing was checked/)
  assert.match(words, /Cannot read properties of undefined/)
  assert.match(words, /github\.com\/LinzLos\/FLOWIE\/issues/)
  // FLOWIE's own messages are passed on as they are.
  assert.equal(
    inWords(new Error('Give it the saved report to turn into a page.')),
    'Give it the saved report to turn into a page.',
  )
})

test('--lens goes with --review only: verify and map have no lens to use', () => {
  for (const verb of ['verify', 'map']) {
    const result = run(verb, PAGE, '--lens', 'a11y')
    assert.equal(result.status, 2, verb)
    assert.match(result.stderr, /--lens goes with --review\./, verb)
  }
  assert.match(run(PAGE, '--lens', 'a11y').stderr, /--lens goes with --review\./)
  assert.match(
    run('verify', PAGE, '--review', '--lens', 'a11y').stderr,
    /--lens goes with --review\./,
  )
  assert.match(run(PAGE, '--agent', 'x').stderr, /--agent goes with --review, verify or map\./)
})

test('the package ships the review scripts the tool reads, and not the copies for pasting', () => {
  const packed = spawnSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
  })
  const files = JSON.parse(packed.stdout)[0].files.map((file) => file.path)
  const scripts = files.filter((path) => path.startsWith('scripts/versions/'))
  const { script } = JSON.parse(readFileSync('manifest.json', 'utf8'))
  assert.ok(scripts.includes(script.xml), 'the current script')
  assert.ok(scripts.includes('scripts/versions/LICENSE'), "the script's licence")
  assert.deepEqual(
    scripts.filter((path) => !path.endsWith('.xml') && !path.endsWith('LICENSE')),
    [],
  )
})
