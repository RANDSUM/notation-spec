/**
 * A lexer built from nothing but the lexicon (`lexicon/v<version>.json`). The
 * lexicon's tests use it to show the lexicon carries enough for another
 * implementation to generate its own lexer; the claims file uses it to give each
 * claim test the conformance level of the features it exercises.
 */
import lexicon from '../lexicon/v0.14.0.json'

/** The spec version the lexicon is for. */
export const LEXICON_VERSION: string = lexicon.specVersion

export interface LexiconToken {
  readonly rule: string
  readonly abnfRule?: string
  readonly kind: string
  readonly feature: string
  readonly literals: readonly string[]
  readonly operand: string
  readonly level: number
  readonly section: string
  readonly rdn?: Readonly<Record<string, string>>
  readonly notBefore?: readonly string[]
  readonly rejectBefore?: readonly string[]
  readonly after?: readonly string[]
  readonly trailing?: boolean
}

export const TOKENS = lexicon.tokens as readonly LexiconToken[]

/** One token of a notation: its lexicon rule, its text and its feature's level. */
export interface Lexed {
  readonly rule: string
  readonly text: string
  readonly level: number
  /** The lexicon feature it belongs to; `Alternative spellings` for an alternative. */
  readonly feature?: string
}

const PATTERNS = new Map(
  Object.entries(lexicon.operands).map(([k, v]) => [k, new RegExp(`^(?:${v.pattern})`, 'iu')])
)
const AFTER_DIE = new Set(['modifier', 'alternative', 'directive', 'annotation'])

/** The token at `at`: the longest match, the first listed on a tie. */
function matchAt(
  input: string,
  at: number,
  allowed: (t: LexiconToken) => boolean,
  die: string
): Lexed | undefined {
  const rest = input.slice(at)
  const lower = rest.toLowerCase()
  const best = { len: 0, lexed: undefined as Lexed | undefined }
  for (const t of TOKENS) {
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
        best.lexed = blocked
          ? undefined
          : {
              rule: t.rule,
              text: rest.slice(0, len),
              level: t.level,
              feature: t.kind === 'alternative' ? 'Alternative spellings' : t.feature
            }
      }
    }
  }
  return best.lexed
}

/** Tokens of `input`, or the index where no token matches. */
export function lex(input: string): readonly Lexed[] | number {
  const out: Lexed[] = []
  const state = { at: 0, expectOperand: true, die: '' }
  while (state.at < input.length) {
    if (lexicon.whitespace.includes(input[state.at] ?? '')) {
      state.at += 1
      continue
    }
    const rest = input.slice(state.at)
    const quantity = state.expectOperand ? (/^[1-9][0-9]*/.exec(rest)?.[0] ?? '') : ''
    const number = /^[0-9]+/.exec(rest)?.[0]
    const lexed = state.expectOperand
      ? (matchAt(input, state.at + quantity.length, t => t.kind === 'die', '') ??
        (number === undefined ? undefined : { rule: 'number', text: number, level: 1 }) ??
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
    out.push({ ...lexed, text })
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

/**
 * The conformance level a notation needs: the highest level of its tokens
 * (Table 10.1), or undefined when the lexicon cannot tokenize it.
 */
export function levelOf(notation: string): number | undefined {
  const tokens = lex(notation)
  return typeof tokens === 'number' ? undefined : Math.max(1, ...tokens.map(t => t.level))
}

/**
 * A claim test's `conformanceLevel`: the highest level of any of its notations.
 * For a notation the lexicon cannot tokenize (a `reject` test), the level of the
 * tokens before the point where it stops.
 */
export function testLevel(test: {
  readonly notation?: string
  readonly notations?: readonly string[]
}): number {
  const notations = test.notations ?? (test.notation === undefined ? [] : [test.notation])
  const levels = notations.map(notation => {
    const tokens = lex(notation)
    const known = typeof tokens === 'number' ? lex(notation.slice(0, tokens)) : tokens
    return typeof known === 'number' ? 1 : Math.max(1, ...known.map(t => t.level))
  })
  return Math.max(1, ...levels)
}
