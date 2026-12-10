// Tests on the review script itself: its two copies match, it is well-formed XML, and it names the same rules as the tool. Each check first proves it can see a break, so a passing run means the script is right, not that the check is blind.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { RULES } from '../dist/report/rules.js'

const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'))
const xml = readFileSync(manifest.script.xml, 'utf8')
const txt = readFileSync(manifest.script.txt, 'utf8')

/** The .txt copy opens with a usage preamble; its body is everything from its "<?xml" line on. */
function bodyOf(text) {
  const at = text.search(/^<\?xml/m)
  return at === -1 ? undefined : text.slice(at)
}

/**
 * Why the text is not well-formed XML, or nothing when it is. Enough XML to catch what drifts in a
 * hand-edited script: a lost or unclosed block, a tag closed in the wrong order, a bare "<" or "&" in
 * text. Written here rather than taken from a dependency, because the tool has no other use for an XML parser.
 */
function notWellFormed(text) {
  const open = []
  const line = (at) => text.slice(0, at).split('\n').length
  for (let at = 0; at < text.length;) {
    const char = text[at]
    if (char === '&') {
      if (!/^&(?:[A-Za-z]+|#\d+|#x[0-9A-Fa-f]+);/.test(text.slice(at, at + 12)))
        return `a bare "&" on line ${line(at)}`
      at += 1
    } else if (char !== '<') {
      at += 1
    } else if (text.startsWith('<!--', at)) {
      const end = text.indexOf('-->', at)
      if (end === -1) return `a comment that never closes, on line ${line(at)}`
      at = end + 3
    } else if (text.startsWith('<![CDATA[', at)) {
      const end = text.indexOf(']]>', at)
      if (end === -1) return `a CDATA section that never closes, on line ${line(at)}`
      at = end + 3
    } else if (text.startsWith('<?', at)) {
      const end = text.indexOf('?>', at)
      if (end === -1) return `a "<?" that never closes, on line ${line(at)}`
      at = end + 2
    } else {
      const tag = /^<(\/?)([A-Za-z_][\w.:-]*)/.exec(text.slice(at))
      if (!tag) return `a bare "<" on line ${line(at)}`
      let cursor = at + tag[0].length
      let selfClosing = false
      // Through the attributes to the ">", skipping over quoted values.
      for (;;) {
        if (cursor >= text.length) return `a tag that never closes, on line ${line(at)}`
        const c = text[cursor]
        if (c === '"' || c === "'") {
          const end = text.indexOf(c, cursor + 1)
          if (end === -1) return `an attribute value that never closes, on line ${line(at)}`
          cursor = end + 1
        } else if (c === '>') {
          selfClosing = text[cursor - 1] === '/'
          cursor += 1
          break
        } else cursor += 1
      }
      const [, closing, name] = tag
      if (closing) {
        const expected = open.pop()
        if (expected !== name)
          return `</${name}> on line ${line(at)} closes ${expected ? `<${expected}>` : 'nothing'}`
      } else if (!selfClosing) open.push(name)
      at = cursor
    }
  }
  return open.length ? `<${open[open.length - 1]}> is never closed` : undefined
}

const namesIn = (text) =>
  [...text.matchAll(/<invariant\s+name="([^"]+)"/g)].map((match) => match[1])

test('the parity check can see drift between the two copies of the script', () => {
  assert.equal(bodyOf('usage\nnotes\n<?xml version="1.0"?>\n<a/>'), '<?xml version="1.0"?>\n<a/>')
  assert.equal(bodyOf('no xml here'), undefined)
  assert.notEqual(bodyOf(txt.replace('</invariant>', '')), xml)
})

test('the .txt copy of the script holds the .xml exactly, after its usage preamble', () => {
  const body = bodyOf(txt)
  assert.ok(body, `${manifest.script.txt} has no "<?xml" line, so it holds no script`)
  assert.equal(
    body,
    xml,
    `${manifest.script.xml} and ${manifest.script.txt} have drifted: every script edit goes to both files`,
  )
})

test('the well-formedness check can see a lost tag, a wrong order, and a bare symbol', () => {
  assert.equal(notWellFormed('<a><b>text &amp; &lt;x&gt;</b><c/></a>'), undefined)
  assert.match(notWellFormed('<a><b>text</a>'), /<\/a> on line 1 closes <b>/)
  assert.match(notWellFormed('<a><b>text</b>'), /<a> is never closed/)
  assert.match(notWellFormed('<a>x < y</a>'), /bare "<"/)
  assert.match(notWellFormed('<a>x & y</a>'), /bare "&"/)
  // A ">" inside a quoted attribute value is not the end of the tag.
  assert.equal(notWellFormed('<a title="x>y">ok</a><!-- c -->'), undefined)
})

test('the current script is well-formed XML', () => {
  assert.equal(notWellFormed(xml), undefined)
})

test('the script and the tool name the same rules, each once', () => {
  const script = namesIn(xml)
  assert.deepEqual([...new Set(script)], script, 'a rule is named once in the script')
  const tool = RULES.map((rule) => rule.name)
  assert.deepEqual(
    [...script].sort(),
    [...tool].sort(),
    'every rule in src/report/rules.ts is in the script, and the reverse',
  )
})

/** The script's words for one rule: the text of its <invariant> block. */
function invariantText(text, name) {
  const block = new RegExp(`<invariant\\s+name="${name}"[^>]*>([\\s\\S]*?)</invariant>`).exec(text)
  return block?.[1]
}

/** What a rule's list says code catches that the script does not name. */
const unnamed = (text, rule) =>
  rule.catches.filter((item) => !invariantText(text, rule.name)?.includes(item))

test('the lockstep check can see a catch the script does not name', () => {
  const rule = { name: 'r', catches: ['NaN', 'TODO'] }
  assert.deepEqual(unnamed('<invariant name="r">Shows NaN.</invariant>', rule), ['TODO'])
  assert.deepEqual(unnamed('<invariant name="r">Shows NaN or TODO.</invariant>', rule), [])
})

test('the script names everything code catches, so the AI review and the code checks move in lockstep', () => {
  for (const rule of RULES.filter((rule) => rule.catches))
    assert.deepEqual(
      unnamed(xml, rule),
      [],
      `${rule.name} catches these in code, but ${manifest.script.xml} does not name them: ship a new script version in the same release`,
    )
})
