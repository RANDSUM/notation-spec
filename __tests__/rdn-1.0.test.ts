/**
 * RDN 1.0.0, drafted beside the published 0.15.0: the core document, RDN
 * Conformance, the Implementer's Guide, and the lexicon, dialect, vectors and
 * claims files that restate them. The runner still bundles 0.15.0 and the
 * reference roller does not implement 1.0.0 yet, so these tests hold the 1.0.0
 * files to the 1.0.0 text and to each other; they do not run them through the
 * reference adapter. Once roller implements 1.0.0 and `vendor/roller/` follows
 * it, the runner, runner.test.ts and claims.test.ts move to 1.0.0.
 */
import { describe, expect, test } from 'bun:test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { extractClaims } from '../scripts/claims-extract'
import { levelsOf } from '../src/levels'
import { LEXER_1_0 as L } from '../src/lex'
import type { ClaimsFile, ConformanceFile } from '../src/types'
import claimsJson from '../claims/v1.0.0.json'
import caith from '../dialects/caith/v1.0.0.json'
import lexicon from '../lexicon/v1.0.0.json'
import vectorsJson from '../vectors/v1.0.0.json'

const ROOT = join(import.meta.dir, '..')
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8')
const CORE = read('spec/v1.0.0.md')
const CONFORMANCE = read('spec/conformance/v1.0.0.md')
const GUIDE = read('spec/guide/v1.0.0.md')
const VECTORS = vectorsJson as unknown as ConformanceFile
const CLAIMS = claimsJson as unknown as ClaimsFile

interface Token {
  readonly rule: string
  readonly abnfRule?: string
  readonly kind: string
  readonly feature: string
  readonly literals: readonly string[]
  readonly level: number
  readonly section: string
  readonly since: string | Readonly<Record<string, string>>
  readonly retired?: string
  readonly origins?: Readonly<Record<string, readonly string[]>>
}
const TOKENS = lexicon.tokens as readonly Token[]
const LIVE = TOKENS.filter(t => t.retired === undefined)

/** The rows of the first Markdown table after `marker`, as trimmed cells. */
function tableRows(doc: string, marker: string): string[][] {
  const start = doc.indexOf(marker)
  expect(start, marker).toBeGreaterThanOrEqual(0)
  const lines = doc.slice(start).split('\n')
  const first = lines.findIndex(l => l.startsWith('|'))
  const body = lines.slice(first)
  const end = body.findIndex(l => !l.startsWith('|'))
  return body.slice(2, end).map(l =>
    l
      .slice(1, -1)
      .split(/(?<!\\)\|/)
      .map(c => c.trim())
  )
}

/** Appendix A's rules, each with its definition. */
const ABNF = ((): ReadonlyMap<string, string> => {
  const open = CORE.indexOf('```abnf')
  const block = CORE.slice(open, CORE.indexOf('```', open + 7))
  const rules = new Map<string, string>()
  const current = { name: '' }
  for (const line of block.split('\n')) {
    const m = /^([a-z][a-z0-9-]*)\s+=\s*(.*)$/.exec(line)
    if (m?.[1] !== undefined) {
      current.name = m[1]
      rules.set(m[1], (m[2] ?? '').replace(/;.*$/, ''))
    } else if (current.name !== '' && /^\s/.test(line)) {
      rules.set(current.name, `${rules.get(current.name)} ${line.replace(/;.*$/, '').trim()}`)
    }
  }
  return rules
})()

const headings = (doc: string): ReadonlySet<string> =>
  new Set(
    [...doc.matchAll(/^#{2,4} (?:Appendix )?([A-Z]{1,2}|C?\d+(?:\.\d+)*|[A-Z]\.\d+)[.:]? /gm)].map(
      m => m[1] ?? ''
    )
  )

describe('the three documents', () => {
  test('each is version 1.0.0, revision 1', () => {
    for (const doc of [CORE, CONFORMANCE, GUIDE]) {
      expect(doc).toContain('\nversion: 1.0.0\n')
      expect(doc).toContain('\nrevision: 1\n')
    }
  })

  test('the guide is informative', () => {
    expect(GUIDE).toContain('\nstatus: Informative\n')
  })

  test("every section the core names is one of its headings (Section 1.3's completeness)", () => {
    const own = headings(CORE)
    const refs = [
      ...CORE.matchAll(/Sections? ((?:\d+(?:\.\d+)*)(?:(?:, | and | to | or )\d+(?:\.\d+)*)*)/g)
    ]
      .flatMap(m => (m[1] ?? '').split(/, | and | to | or /))
      .filter(r => !/^\d+\.\d+\.\d+$/.test(r) || own.has(r))
    expect(refs.filter(r => !own.has(r))).toEqual([])
  })

  test('every section of RDN Conformance it names is one of its headings', () => {
    const own = headings(CONFORMANCE)
    const refs = [...CONFORMANCE.matchAll(/Sections? (C\d+(?:\.\d+)*)/g)].map(m => m[1] ?? '')
    expect(refs.filter(r => !own.has(r))).toEqual([])
  })

  test('every section of the core that RDN Conformance names is a heading of the core', () => {
    const core = headings(CORE)
    const refs = [
      ...CONFORMANCE.matchAll(/Sections? (\d+(?:\.\d+)*) of \[RDN\]/g),
      ...CONFORMANCE.matchAll(/Table (\d+)(?:\.\d+)? of \[RDN\]/g)
    ].map(m => m[1] ?? '')
    expect(refs.filter(r => !core.has(r) && !core.has(r.split('.')[0] ?? ''))).toEqual([])
  })

  test('no document names a retired feature as current', () => {
    for (const doc of [CORE.slice(0, CORE.indexOf('## Appendix D')), CONFORMANCE, GUIDE]) {
      expect(/Multiply Total|Geometric dice|`g6` rolls/.exec(doc)?.[0]).toBeUndefined()
    }
  })
})

describe('lexicon/v1.0.0.json', () => {
  test('is for 1.0.0', () => {
    expect(lexicon.specVersion).toBe('1.0.0')
    expect(lexicon.$id).toBe('https://notation.randsum.dev/conformance/lexicon-v1.0.0.json')
  })

  test("its whitespace is the grammar's", () => {
    expect(ABNF.get('ows')).toContain('%x20 / %x09 / %x0A / %x0D')
    expect(lexicon.whitespace).toEqual([' ', '\t', '\n', '\r'])
  })

  test('every operand a token names is defined, every one is used, and each compiles', () => {
    const operands = lexicon.operands as Record<string, { pattern: string }>
    const used = new Set(TOKENS.map(t => (t as unknown as { operand: string }).operand))
    expect([...used].filter(o => !(o in operands))).toEqual([])
    expect(Object.keys(operands).filter(o => !used.has(o))).toEqual([])
    for (const { pattern } of Object.values(operands))
      expect(() => new RegExp(pattern, 'iu')).not.toThrow()
  })

  test('every section a token cites is a heading of the core', () => {
    const own = headings(CORE)
    expect(TOKENS.filter(t => !own.has(t.section)).map(t => `${t.rule} ${t.section}`)).toEqual([])
  })

  test('every token arrived in a published version, or in 1.0.0', () => {
    const versions = new Set(
      readdirSync(join(ROOT, 'spec'))
        .map(f => /^v(\d+\.\d+\.\d+)\.md$/.exec(f)?.[1])
        .filter(v => v !== undefined)
    )
    for (const t of TOKENS) {
      const since = typeof t.since === 'string' ? [t.since] : Object.values(t.since)
      for (const v of since) expect(versions, `${t.rule} since ${v}`).toContain(v)
      if (typeof t.since !== 'string') expect(Object.keys(t.since)).toEqual([...t.literals])
    }
  })
})

describe('features match Appendix B', () => {
  const rows = tableRows(CORE, '## Appendix B')

  test('one feature for each row, and Sort', () => {
    expect(lexicon.features.map(f => f.name).sort()).toEqual(
      [...rows.map(r => r[0] ?? ''), 'Sort'].sort()
    )
  })

  test.each(rows.map(r => [r[0] ?? '', r] as const))('%s', (name, row) => {
    const feature = lexicon.features.find(f => f.name === name)
    const [, , status = '', stage = '', verb = '', dealias = '', section = ''] = row
    expect(feature?.status).toBe(status.toLowerCase())
    expect(String(feature?.stage)).toBe(stage)
    expect(verb.startsWith('(') ? 'Dispatch' : verb).toBe(feature?.verb ?? '')
    expect(feature?.section).toBe(section)
    if (status === 'Alias') {
      expect(feature && 'aliasOf' in feature).toBe(true)
      expect(dealias).toContain(
        feature && 'aliasOf' in feature && feature.aliasOf === 'Count'
          ? '#{'
          : String(feature && 'aliasOf' in feature ? feature.aliasOf : '')
      )
    }
  })
})

describe('tokens match Appendix A', () => {
  test('every modifier, alternative spelling, die and function rule has a live token', () => {
    const covered = new Set(LIVE.flatMap(t => [t.rule, t.abnfRule ?? t.rule]))
    const wanted = [...ABNF.keys()].filter(
      r =>
        (r.startsWith('mod-') && r !== 'mod-alt') ||
        (r.startsWith('alt-') && r !== 'alt-count-group') ||
        r.endsWith('-die') ||
        r.endsWith('-fn') ||
        r === 'div-op'
    )
    expect(wanted.filter(r => !covered.has(r))).toEqual([])
  })

  test('every live token is a rule of the grammar, and every retired one is not', () => {
    expect(LIVE.filter(t => !ABNF.has(t.abnfRule ?? t.rule)).map(t => t.rule)).toEqual([])
    const retired = TOKENS.filter(t => t.retired !== undefined)
    expect(retired.map(t => t.rule).sort()).toEqual(['geometric-die', 'mod-multiply-total'])
    for (const t of retired) expect(ABNF.has(t.rule), t.rule).toBe(false)
  })

  test('every literal appears in its rule', () => {
    for (const t of LIVE) {
      const body = (ABNF.get(t.abnfRule ?? t.rule) ?? '').toLowerCase()
      const joined = body.replaceAll(/"\s+\[?(%i)?"/g, '')
      for (const literal of t.literals)
        expect(
          body.includes(`"${literal.toLowerCase()}`) ||
            joined.includes(`"${literal.toLowerCase()}`),
          `${t.rule} ${literal}`
        ).toBe(true)
    }
  })
})

describe('levels match Table 11.1', () => {
  const rows = tableRows(CORE, '**Table 11.1')
  const levelOf = (row: string): number => {
    const found = rows.find(r => r[0] === row)
    expect(found, row).toBeDefined()
    return Number(found?.[3])
  }

  test.each([
    ['Standard', 'Standard dice'],
    ['Custom Faces', 'Custom Faces dice'],
    ['Draw', 'Draw dice'],
    ['Percentile', 'Percentile dice'],
    ['Fate', 'Fate and Extended Fudge dice'],
    ['Zero-Bias', 'Zero-Bias dice'],
    ['Coin', 'Coins'],
    ['Cap', 'Cap'],
    ['Replace', 'Replace'],
    ['Reroll', 'Reroll'],
    ['Reroll Once', 'Reroll Once'],
    ['Explode', 'Explode'],
    ['Explode Once', 'Explode Once'],
    ['Explode Limit', 'Explode Limit'],
    ['Compound', 'Compound'],
    ['Penetrate', 'Penetrate'],
    ['Explode Sequence', 'Explode Sequence'],
    ['Inflation', 'Inflation'],
    ['Reduction', 'Reduction'],
    ['Wild Die', 'Wild Die'],
    ['Unique', 'Unique'],
    ['Keep Middle', 'Keep Middle'],
    ['Count', 'Count'],
    ['Count Successes', 'Count Successes'],
    ['Count Failures', 'Count Failures'],
    ['Subtract Failures', 'Subtract Failures'],
    ['Deduct Failures', 'Deduct Failures'],
    ['Margin of Success', 'Margin of Success'],
    ['Margin Below', 'Margin Below'],
    ['Sort', 'Sort'],
    ['Annotation', 'Annotations'],
    ['Repeat', 'Repeat'],
    ['Integer Divide', 'Integer Divide'],
    ['Modulo', 'Modulo'],
    ['Plus', 'Plus'],
    ['Minus', 'Minus'],
    ['Multiply', 'Multiply'],
    ['Pool Group', 'Pool groups'],
    ['Parentheses', 'Parentheses'],
    ['Rounding functions', 'Rounding functions']
  ])('%s is at the level of "%s"', (feature, row) => {
    const tokens = LIVE.filter(t => t.feature === feature && t.kind !== 'alternative')
    expect(tokens.length, feature).toBeGreaterThan(0)
    expect(Math.min(...tokens.map(t => t.level))).toBe(levelOf(row))
  })

  test('the rows that name part of a feature', () => {
    const level = (rule: string, operand?: string): number | undefined =>
      LIVE.find(
        t =>
          t.rule === rule &&
          (operand === undefined || (t as unknown as { operand: string }).operand === operand)
      )?.level
    expect(level('mod-drop-lowest')).toBe(levelOf('Drop lowest / highest'))
    expect(level('mod-drop-conditional')).toBe(levelOf('Conditional drop'))
    expect(level('mod-keep')).toBe(levelOf('Keep highest / lowest'))
    expect(level('mod-keep-lowest')).toBe(levelOf('Keep highest / lowest'))
    expect(level('mod-compound', 'condition-block')).toBe(
      levelOf('Conditional compound / penetrate')
    )
    expect(level('mod-count', 'weighted-condition-block')).toBe(levelOf('Weighted count'))
  })

  test('no row is for alternative spellings: they are profiles beside a level', () => {
    expect(rows.some(r => /alternative/i.test(r[0] ?? ''))).toBe(false)
  })
})

describe('alternative spellings match Table 9', () => {
  const rows = tableRows(CORE, '**Table 9: Alternative spellings**')
  const alternatives = LIVE.filter(t => t.kind === 'alternative')
  const literals = new Set(alternatives.flatMap(t => t.literals))
  // Each spelling's letters or symbols up to its operand: a trailing `c` is a condition.
  const spelled = rows.flatMap(r =>
    [...(r[0] ?? '').matchAll(/`([a-z]+|!!|!p|!|>=|<=|>|<|=)/g)].map(m => {
      const s = m[1] ?? ''
      const literal =
        !literals.has(s) && s.endsWith('c') && literals.has(s.slice(0, -1)) ? s.slice(0, -1) : s
      return { literal, origins: (r[3] ?? '').split(/,\s*/).map(o => o.trim()) }
    })
  )

  test('every spelling in the table has a token, and every token is in the table', () => {
    expect(spelled.map(s => s.literal).filter(s => !literals.has(s))).toEqual([])
    const inTable = new Set(spelled.map(s => s.literal))
    expect([...literals].filter(l => !inTable.has(l))).toEqual([])
  })

  test("every literal's origins are the profiles the table names for it", () => {
    for (const t of alternatives)
      for (const literal of t.literals) {
        const named = new Set(spelled.filter(s => s.literal === literal).flatMap(s => s.origins))
        expect([...(t.origins?.[literal] ?? [])].sort(), `${t.rule} ${literal}`).toEqual(
          [...named].sort()
        )
      }
  })
})

describe('reserved characters and names (Section 4.5)', () => {
  const section = CORE.slice(CORE.indexOf('### 4.5'), CORE.indexOf('## 5.'))

  test('the lexicon lists what the section reserves', () => {
    for (const letter of lexicon.reserved.letters) expect(section).toContain(`\`${letter}\``)
    for (const symbol of lexicon.reserved.symbols) expect(section).toContain(`\`${symbol}\``)
    expect(section).toContain('`**`')
    expect(section).toContain('`g`')
  })

  test('no live modifier or spelling begins with a reserved letter', () => {
    const starts = LIVE.filter(t => ['modifier', 'alternative', 'directive'].includes(t.kind))
      .flatMap(t => t.literals)
      .filter(l => lexicon.reserved.letters.includes((l[0] ?? '').toLowerCase()))
    expect(starts).toEqual([])
  })

  test('no live literal holds a reserved symbol', () => {
    const held = LIVE.flatMap(t => t.literals).filter(l =>
      lexicon.reserved.symbols.some(s => l.includes(s))
    )
    expect(held).toEqual([])
  })

  test('a lexer generated from the lexicon stops at each', () => {
    for (const notation of [
      '4d6a',
      '4d6t2',
      '1d20+@str',
      '1d6|1d8',
      'caith:4d6k3',
      'g6',
      '2d6**2',
      'max(1d6,3)'
    ])
      expect(typeof L.lex(notation), notation).toBe('number')
  })
})

describe('dialects (Appendix C.2)', () => {
  const forms = tableRows(CORE, '**Table 9.1').map(r => (r[0] ?? '').replaceAll('`', ''))

  test('every registered dialect has its overlay file', () => {
    for (const d of lexicon.dialects) {
      expect(existsSync(join(ROOT, d.overlay)), d.overlay).toBe(true)
      expect(d.overlay).toBe(`dialects/${d.name}/v${lexicon.specVersion}.json`)
    }
    expect(caith.dialect).toBe('caith')
    expect(caith.specVersion).toBe('1.0.0')
  })

  test('an overlay changes only forms that other tools read another way (Table 9.1)', () => {
    for (const s of caith.spellings) expect(forms, s.form).toContain(s.form)
  })

  test('each example declares the dialect, and rewrites to valid RDN that reads the text another way', () => {
    for (const s of caith.spellings) {
      expect(s.example.notation).toStartWith('caith:')
      expect(typeof L.lex(s.example.rdn), s.example.rdn).not.toBe('number')
      const bare = s.example.notation.slice('caith:'.length)
      expect(typeof L.lex(bare), bare).not.toBe('number')
      expect(bare).not.toBe(s.example.rdn)
    }
  })
})

describe('vectors/v1.0.0.json', () => {
  const { vectors } = VECTORS

  test('is for 1.0.0, where notation.randsum.dev serves it', () => {
    expect(VECTORS.specVersion).toBe('1.0.0')
    expect(VECTORS.$id).toBe('https://notation.randsum.dev/conformance/v1.0.0.json')
  })

  test('ids are unique, and conformanceLevels is what the vectors derive', () => {
    expect(new Set(vectors.map(v => v.id)).size).toBe(vectors.length)
    expect(VECTORS.conformanceLevels).toEqual(levelsOf(vectors))
  })

  test('every section a vector cites is a heading of the core', () => {
    const own = headings(CORE)
    expect(vectors.filter(v => !own.has(v.section)).map(v => `${v.id} ${v.section}`)).toEqual([])
  })

  test('no result vector uses a retired feature', () => {
    for (const v of vectors.filter(v => !v.expectedError))
      expect(v.notation, String(v.id)).not.toMatch(/\*\*|(^|[^a-z])\d*g\d/i)
  })

  test("each result vector's level and profiles are what the lexicon gives its notation", () => {
    for (const v of vectors.filter(v => !v.expectedError)) {
      expect(L.levelOf(v.notation), `${v.id} ${v.notation}`).toBe(v.conformanceLevel)
      expect(L.profilesOf(v.notation), `${v.id} ${v.notation}`).toEqual(
        (v as { profiles?: readonly string[] }).profiles
      )
    }
  })

  test('the lexer reads every result vector, and stops at every reserved one', () => {
    for (const v of vectors.filter(v => !v.expectedError))
      expect(typeof L.lex(v.notation), v.notation).not.toBe('number')
    for (const v of vectors.filter(v => v.expectedError && v.section === '4.5'))
      expect(typeof L.lex(v.notation), v.notation).toBe('number')
  })

  test('a fraction appears only within the argument of floor, ceil or round', () => {
    const walk = (node: Record<string, unknown>, inside: boolean): string[] => {
      const value = node['value']
      const here =
        typeof value === 'object' && value !== null && !inside ? [JSON.stringify(node)] : []
      const round =
        node['kind'] === 'function' && ['floor', 'ceil', 'round'].includes(String(node['name']))
      const children = ['operand', 'left', 'right']
        .map(k => node[k])
        .concat((node['members'] as unknown[] | undefined) ?? [])
        .filter((c): c is Record<string, unknown> => typeof c === 'object' && c !== null)
      const stays = inside && node['kind'] !== 'function'
      return [...here, ...children.flatMap(c => walk(c, round || stays))]
    }
    for (const v of vectors) {
      const record = (v as { expectedRecord?: { expression: Record<string, unknown> } })
        .expectedRecord
      if (record !== undefined) expect(walk(record.expression, false), String(v.id)).toEqual([])
    }
  })
})

describe('claims/v1.0.0.json', () => {
  const ids = new Set(CLAIMS.claims.map(c => c.id))
  const cited = new Set(CLAIMS.tests.flatMap(t => t.claims))

  test('the claims are the text of the core and RDN Conformance, in order', () => {
    expect(CLAIMS.spec).toEqual(['spec/v1.0.0.md', 'spec/conformance/v1.0.0.md'])
    const fromSpec = [...extractClaims(CORE), ...extractClaims(CONFORMANCE, 'conformance-')].map(
      c => `${c.section}  ${c.text}`
    )
    const fromFile = CLAIMS.claims.map(c => `${c.id.slice(0, c.id.lastIndexOf('#'))}  ${c.text}`)
    expect(
      fromFile,
      'The spec text changed: run bun scripts/claims-sync.ts claims/v1.0.0.json'
    ).toEqual(fromSpec)
  })

  test('claim ids are unique', () => {
    expect(ids.size).toBe(CLAIMS.claims.length)
  })

  test('every claim marked "test" is cited, and every cited claim is marked "test"', () => {
    expect(
      CLAIMS.claims.filter(c => c.check === 'test' && !cited.has(c.id)).map(c => c.id)
    ).toEqual([])
    expect(CLAIMS.claims.filter(c => c.check !== 'test' && cited.has(c.id)).map(c => c.id)).toEqual(
      []
    )
    expect([...cited].filter(id => !ids.has(id))).toEqual([])
  })

  test('every claim with no test says why, and only those do', () => {
    for (const c of CLAIMS.claims) expect(c.reason === undefined, c.id).toBe(c.check === 'test')
  })

  test('test ids are unique and start at 10001', () => {
    const testIds = CLAIMS.tests.map(t => t.id)
    expect(new Set(testIds).size).toBe(testIds.length)
    for (const id of testIds) expect(id).toBeGreaterThanOrEqual(10001)
  })

  test("each test's level is the highest the lexicon gives its notations", () => {
    const off = CLAIMS.tests
      .filter(t => L.testLevel(t) !== t.conformanceLevel)
      .map(t => `${t.id} ${t.notation ?? t.notations?.join(' ')}: ${t.conformanceLevel}`)
    expect(off).toEqual([])
  })

  test('a test names the spelling profiles of its notations, and a reject test names none', () => {
    for (const t of CLAIMS.tests) {
      const profiles = (t as { profiles?: readonly string[] }).profiles
      if (t.kind === 'reject') {
        expect(profiles, String(t.id)).toBeUndefined()
        continue
      }
      const notations = t.notations ?? (t.notation === undefined ? [] : [t.notation])
      const sets = notations
        .map(n => L.profilesOf(n))
        .filter((p): p is readonly string[] => p !== undefined)
      const [first, ...rest] = sets
      const common = first?.filter(p => rest.every(s => s.includes(p)))
      expect(profiles, String(t.id)).toEqual(common)
    }
  })

  test('no test that expects a result uses a retired feature', () => {
    for (const t of CLAIMS.tests.filter(t => t.kind !== 'reject')) {
      const notations = t.notations ?? (t.notation === undefined ? [] : [t.notation])
      for (const n of notations) expect(n, String(t.id)).not.toMatch(/\*\*|(^|[^a-z])\d*g\d/i)
    }
  })
})
