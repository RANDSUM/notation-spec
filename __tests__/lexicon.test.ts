import { describe, expect, test } from 'bun:test'
import lexicon from '../lexicon/v0.11.0.json'
import schema from '../schema/lexicon.schema.json'

// The lexicon restates the spec as data for other implementations to build on,
// so every fact in it is checked here against the spec text it comes from.
const SPEC = await Bun.file(new URL('../spec/v0.11.0.md', import.meta.url)).text()

interface Token {
  readonly rule: string
  readonly abnfRule?: string
  readonly kind: string
  readonly feature: string
  readonly literals: readonly string[]
  readonly operand: string
  readonly level: number
  readonly section: string
  readonly rdn?: Readonly<Record<string, string>>
}
const TOKENS = lexicon.tokens as readonly Token[]

/** The rows of the Markdown table under `heading`, as trimmed cells. */
function tableRows(heading: string): string[][] {
  const start = SPEC.indexOf(heading)
  expect(start, heading).toBeGreaterThanOrEqual(0)
  const lines = SPEC.slice(start).split('\n')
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

/** The ABNF block of Appendix F, with each rule's definition. */
const ABNF = ((): ReadonlyMap<string, string> => {
  const block = SPEC.slice(
    SPEC.indexOf('```abnf'),
    SPEC.indexOf('```', SPEC.indexOf('```abnf') + 7)
  )
  const rules = new Map<string, string>()
  const current = { name: '' }
  for (const line of block.split('\n')) {
    const m = /^([a-z][a-z0-9-]*)\s+=\s*(.*)$/.exec(line)
    if (m?.[1] !== undefined) {
      current.name = m[1]
      rules.set(m[1], m[2] ?? '')
    } else if (current.name !== '' && /^\s/.test(line)) {
      rules.set(current.name, `${rules.get(current.name)} ${line.replace(/;.*$/, '').trim()}`)
    }
  }
  return rules
})()

describe('lexicon/v0.11.0.json', () => {
  test('names the spec version it restates', () => {
    expect(lexicon.specVersion).toBe('0.11.0')
    expect(SPEC).toContain('RANDSUM Dice Notation (RDN) 0.11.0')
  })

  test('uses only the fields its schema allows', () => {
    for (const key of Object.keys(lexicon)) expect(schema.properties).toHaveProperty(key)
    const allowed = Object.keys(schema.$defs.token.properties)
    for (const t of TOKENS) for (const key of Object.keys(t)) expect(allowed).toContain(key)
    for (const t of TOKENS)
      for (const key of schema.$defs.token.required) expect(t).toHaveProperty(key)
  })

  test('its whitespace is the four characters of Section 8.2 and the grammar', () => {
    expect(ABNF.get('ows')).toContain('%x20 / %x09 / %x0A / %x0D')
    expect(lexicon.whitespace).toEqual([' ', '\t', '\n', '\r'])
  })

  test('every operand a token names is defined, and every defined operand is used', () => {
    for (const t of TOKENS) expect(Object.keys(lexicon.operands), t.rule).toContain(t.operand)
    for (const name of Object.keys(lexicon.operands))
      expect(TOKENS.map(t => t.operand)).toContain(name)
  })

  test('every operand pattern compiles in Unicode mode', () => {
    for (const { pattern } of Object.values(lexicon.operands))
      expect(() => new RegExp(pattern, 'iu')).not.toThrow()
  })

  test('every section a token cites is a heading of the spec', () => {
    for (const t of TOKENS) {
      expect(SPEC, `${t.rule} cites ${t.section}`).toMatch(
        new RegExp(`^#{2,4} ${t.section.replaceAll('.', '\\.')}\\.? `, 'm')
      )
    }
  })
})

describe('features match Appendix C', () => {
  const rows = tableRows('## Appendix C: Full Faceted Records')

  test('one feature for each row, and no others', () => {
    expect(lexicon.features.map(f => f.name).sort()).toEqual(rows.map(r => r[0] ?? '').sort())
  })

  test.each(rows.map(r => [r[0] ?? '', r] as const))('%s', (name, row) => {
    const feature = lexicon.features.find(f => f.name === name)
    expect(feature).toBeDefined()
    const [, , status = '', stage = '', verb = '', channel = '', priority = ''] = row
    expect(String(feature?.stage)).toBe(stage)
    expect(feature?.verb).toBe(verb)
    expect(feature?.priority).toBe(Number(priority))
    expect(channel.toLowerCase()).toStartWith(feature?.channel ?? '-')
    const kind = status.startsWith('Alias')
      ? 'alias'
      : status.startsWith('Presentation')
        ? 'directive'
        : status.toLowerCase()
    expect(feature?.status).toBe(kind)
    const of = /^Alias \(([^,)]+)/.exec(status)?.[1]
    if (of !== undefined)
      expect(feature && 'aliasOf' in feature ? feature.aliasOf : undefined).toBe(of)
  })
})

describe('tokens match Appendix F', () => {
  const rulesNamed = (prefix: string): string[] =>
    [...ABNF.keys()].filter(r => r.startsWith(prefix))

  test('every modifier, alternative spelling and die rule of the grammar has a token', () => {
    const covered = new Set(TOKENS.flatMap(t => [t.rule, t.abnfRule ?? t.rule]))
    const wanted = [
      ...rulesNamed('mod-').filter(r => r !== 'mod-alt'),
      ...rulesNamed('alt-').filter(r => r !== 'alt-count-group'),
      ...[...ABNF.keys()].filter(r => r.endsWith('-die'))
    ]
    for (const rule of wanted) expect(covered, rule).toContain(rule)
  })

  test('every token rule exists in the grammar', () => {
    for (const t of TOKENS) expect(ABNF.has(t.abnfRule ?? t.rule), t.rule).toBe(true)
  })

  test('every literal appears in its rule', () => {
    for (const t of TOKENS) {
      const body = (ABNF.get(t.abnfRule ?? t.rule) ?? '').toLowerCase()
      for (const literal of t.literals) {
        // A rule may spell a literal across two quoted parts: `"!" %i"o"`.
        const joined = body.replaceAll(/"\s+\[?(%i)?"/g, '')
        expect(
          body.includes(`"${literal.toLowerCase()}`) ||
            joined.includes(`"${literal.toLowerCase()}`),
          `${t.rule} literal ${literal}`
        ).toBe(true)
      }
    }
  })
})

describe('levels match Table 10.1', () => {
  const rows = tableRows('| Feature                          | Notation')
  const levelOf = (feature: string): number | undefined => {
    const row = rows.find(r => r[0] === feature)
    return row ? Number(row[3]) : undefined
  }

  test.each([
    ['Standard', 'Standard dice'],
    ['Custom Faces', 'Custom Faces dice'],
    ['Geometric', 'Geometric dice'],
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
    ['Multiply Total', 'Multiply Total'],
    ['Integer Divide', 'Integer Divide'],
    ['Modulo', 'Modulo'],
    ['Plus', 'Plus'],
    ['Minus', 'Minus'],
    ['Multiply', 'Multiply'],
    ['Pool Group', 'Pool groups'],
    ['Parentheses', 'Parentheses, unary minus']
  ])('%s is at the level of "%s"', (feature, row) => {
    const level = levelOf(row)
    expect(level, row).toBeDefined()
    const tokens = TOKENS.filter(t => t.feature === feature && t.kind !== 'alternative')
    expect(tokens.length, feature).toBeGreaterThan(0)
    expect(Math.min(...tokens.map(t => t.level))).toBe(level ?? -1)
  })

  test('conditional compound and penetrate are at their own row', () => {
    const conditional = TOKENS.filter(
      t =>
        (t.rule === 'mod-compound' || t.rule === 'mod-penetrate') && t.operand === 'condition-block'
    )
    expect(conditional).toHaveLength(2)
    for (const t of conditional)
      expect(t.level).toBe(levelOf('Conditional compound / penetrate') ?? -1)
  })

  test('the drop and keep tokens follow their rows', () => {
    const level = (rule: string): number | undefined => TOKENS.find(t => t.rule === rule)?.level
    expect(level('mod-drop-lowest')).toBe(levelOf('Drop lowest / highest'))
    expect(level('mod-drop-conditional')).toBe(levelOf('Conditional drop'))
    expect(level('mod-keep')).toBe(levelOf('Keep highest / lowest'))
  })

  test('every alternative spelling is at the level of its row', () => {
    for (const t of TOKENS.filter(t => t.kind === 'alternative')) {
      expect(t.level, t.rule).toBe(levelOf('Alternative spellings') ?? -1)
    }
  })
})

describe('alternative spellings match Table 8.9', () => {
  const rows = tableRows('**Table 8.9: Alternative spellings**')
  const literals = new Set(TOKENS.filter(t => t.kind === 'alternative').flatMap(t => t.literals))
  // Each spelling's letters, up to its operand (`dlN`, `ms>=N`): a trailing `c`
  // stands for a condition (`rc`, `csc`), not for a letter of the spelling.
  const spellings = rows.flatMap(r =>
    [...(r[0] ?? '').matchAll(/`([a-z]+)/g)].map(m => {
      const s = m[1] ?? ''
      return !literals.has(s) && s.endsWith('c') && literals.has(s.slice(0, -1))
        ? s.slice(0, -1)
        : s
    })
  )

  test('every spelling in the table has a token', () => {
    for (const s of spellings) expect(literals, s).toContain(s)
  })

  test('every alternative literal is in the table', () => {
    for (const t of TOKENS.filter(t => t.kind === 'alternative')) {
      for (const literal of t.literals) expect(spellings, literal).toContain(literal)
    }
  })
})

// A lexer built from nothing but the lexicon: if every valid vector tokenizes,
// the lexicon carries enough for another implementation to generate its own.
import vectorsFile from '../vectors/v0.11.0.json'

interface Lexed {
  readonly rule: string
  readonly text: string
}

const PATTERNS = new Map(
  Object.entries(lexicon.operands).map(([k, v]) => [k, new RegExp(`^(?:${v.pattern})`, 'iu')])
)
const AFTER_DIE = new Set(['modifier', 'alternative', 'directive', 'annotation'])

/** The token at `at`: the longest match, the first listed on a tie. */
function matchAt(
  input: string,
  at: number,
  allowed: (t: Token) => boolean,
  die: string
): Lexed | undefined {
  const rest = input.slice(at)
  const lower = rest.toLowerCase()
  const best = { len: 0, lexed: undefined as Lexed | undefined }
  for (const t of TOKENS as readonly (Token & {
    notBefore?: readonly string[]
    rejectBefore?: readonly string[]
    after?: readonly string[]
    trailing?: boolean
  })[]) {
    if (!allowed(t)) continue
    if (t.after !== undefined && !t.after.includes(die)) continue
    for (const literal of t.literals) {
      if (!lower.startsWith(literal.toLowerCase())) continue
      const tail = lower.slice(literal.length)
      if (t.notBefore?.some(n => tail.startsWith(n.toLowerCase()))) continue
      const operand = PATTERNS.get(t.operand)?.exec(rest.slice(literal.length))?.[0] ?? undefined
      if (operand === undefined) continue
      const len = literal.length + operand.length
      if (t.trailing === true && !/^(\s*x[1-9][0-9]*)*\s*$/i.test(rest.slice(len))) continue
      // A committed literal with no operand before text it reads two ways (P3).
      const blocked =
        operand === '' && t.rejectBefore?.some(r => lower.slice(len).startsWith(r)) === true
      if (len > best.len) {
        best.len = len
        best.lexed = blocked ? undefined : { rule: t.rule, text: rest.slice(0, len) }
      }
    }
  }
  return best.lexed
}

/** Tokens of `input`, or the index where no token matches. */
function lex(input: string): readonly Lexed[] | number {
  const out: Lexed[] = []
  const state = { at: 0, expectOperand: true, die: '' }
  while (state.at < input.length) {
    if (lexicon.whitespace.includes(input[state.at] ?? '')) {
      state.at += 1
      continue
    }
    const rest = input.slice(state.at)
    const quantity = state.expectOperand ? (/^[1-9][0-9]*/.exec(rest)?.[0] ?? '') : ''
    const lexed = state.expectOperand
      ? (matchAt(input, state.at + quantity.length, t => t.kind === 'die', '') ??
        (/^[0-9]+/.exec(rest)
          ? { rule: 'number', text: /^[0-9]+/.exec(rest)?.[0] ?? '' }
          : undefined) ??
        matchAt(input, state.at, t => t.kind === 'group' || t.rule === 'add-op', ''))
      : matchAt(
          input,
          state.at,
          t => AFTER_DIE.has(t.kind) || t.kind === 'operator' || t.kind === 'group',
          state.die
        )
    if (lexed === undefined) return state.at
    const text =
      state.expectOperand && lexed.rule.endsWith('-die') ? quantity + lexed.text : lexed.text
    out.push({ rule: lexed.rule, text })
    state.at += text.length
    const opensOperand =
      lexed.rule === 'add-op' ||
      lexed.rule === 'mul-op' ||
      text === '(' ||
      text === '{' ||
      text === ','
    state.expectOperand = opensOperand
    if (lexed.rule.endsWith('-die')) state.die = lexed.rule
    else if (opensOperand || lexed.rule === 'number') state.die = ''
  }
  return out
}

describe('a lexer generated from the lexicon', () => {
  const valid = vectorsFile.vectors.filter(v => !('expectedError' in v))

  test.each(valid.map(v => [v.id, v.notation] as const))(
    'tokenizes vector %i, %s',
    (_, notation) => {
      const tokens = lex(notation)
      expect(
        typeof tokens === 'number' ? `stuck at ${tokens}: ${notation.slice(tokens)}` : 'ok'
      ).toBe('ok')
    }
  )

  test('rejects the text characters the grammar excludes (P7, Section 8)', () => {
    for (const notation of [
      '2d6[a\nb]',
      '2d6[a\tb]',
      '2d6[\u0000]',
      '2d6[a\u2028b]',
      '2d6[\uFFFE]',
      '2d{ ,a}',
      '2d{a,\u0007}'
    ]) {
      expect(typeof lex(notation), JSON.stringify(notation)).toBe('number')
    }
    expect(typeof lex('2d6[fire é 🔥]')).not.toBe('number')
    expect(typeof lex('2d{ a , b c }')).not.toBe('number')
  })

  test('settles the overlaps the grammar names (P3, P9, P10)', () => {
    const rules = (n: string): string[] => {
      const t = lex(n)
      return typeof t === 'number' ? [`stuck at ${t}`] : t.map(x => `${x.rule}:${x.text}`)
    }
    expect(rules('4d6!!!')).toEqual(['standard-die:4d6', 'mod-compound:!!', 'mod-explode:!'])
    expect(rules('4d6!R{<3}')).toEqual(['standard-die:4d6', 'mod-explode:!', 'mod-reroll:R{<3}'])
    expect(rules('1d20!RR{<3}')).toEqual([
      'standard-die:1d20',
      'mod-reduction:!R',
      'mod-reroll:R{<3}'
    ])
    expect(rules('4d6dl')).toEqual(['standard-die:4d6', 'alt-drop:dl'])
    expect(rules('4d6kh')).toEqual(['standard-die:4d6', 'mod-keep:kh'])
    expect(rules('4d6kms{3}')).toEqual([
      'standard-die:4d6',
      'mod-keep-middle:km',
      'mod-count-successes:s{3}'
    ])
    expect(rules('4d6dF{3}')).toEqual(['standard-die:4d6', 'mod-deduct-failures:dF{3}'])
    expect(rules('4d6!!s{3}')).toEqual(['stuck at 3'])
    expect(rules('4d6!s{0}')).toEqual(['stuck at 3'])
    expect(rules('4d6!{>5}s{3}')).toEqual([
      'standard-die:4d6',
      'mod-explode:!{>5}',
      'mod-count-successes:s{3}'
    ])
    expect(rules('4d6!sa')).toEqual(['standard-die:4d6', 'mod-explode:!', 'mod-sort:sa'])
    expect(rules('4d6Lx6')).toEqual(['standard-die:4d6', 'mod-drop-lowest:L', 'repeat:x6'])
    expect(rules('5d10x10cs>=8')).toEqual(['standard-die:5d10', 'alt-x:x10', 'alt-count:cs>=8'])
    expect(rules('6d10x5=10')).toEqual(['standard-die:6d10', 'alt-x-limit:x5=10'])
    expect(rules('2d6+3**2')).toEqual([
      'standard-die:2d6',
      'add-op:+',
      'number:3',
      'mod-multiply-total:**2'
    ])
    expect(rules('3dcc1')).toEqual(['coin-die:3dc', 'mod-coin-call:c1'])
    expect(rules('{4d6,3d8}kh')).toEqual([
      'pool-group:{',
      'standard-die:4d6',
      'pool-group:,',
      'standard-die:3d8',
      'pool-group:}',
      'mod-keep:kh'
    ])
  })
})
