/**
 * A lexer built from nothing but the lexicon (`lexicon/v<version>.json`). The
 * lexicon's tests use it to show the lexicon carries enough for another
 * implementation to generate its own lexer; the claims file uses it to give each
 * claim test the conformance level of the features it exercises.
 */
import previous from '../lexicon/v0.15.0.json'
import current from '../lexicon/v1.0.0.json'

/** The shape of a lexicon file that a lexer is built from. */
export interface Lexicon {
  readonly specVersion: string
  readonly whitespace: readonly string[]
  readonly operands: Readonly<Record<string, { readonly pattern: string }>>
  readonly tokens: readonly unknown[]
}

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
  readonly retired?: string
  readonly origins?: Readonly<Record<string, readonly string[]>>
}

/** One token of a notation: its lexicon rule, its text and its feature's level. */
export interface Lexed {
  readonly rule: string
  readonly text: string
  readonly level: number
  /** The lexicon feature it belongs to; `Alternative spellings` for an alternative. */
  readonly feature?: string
  /** For an alternative spelling, the spelling profiles its literal belongs to. */
  readonly origins?: readonly string[]
}

/** A lexer generated from one lexicon, and what it derives from a notation. */
export interface Lexer {
  /** The spec version the lexicon is for. */
  readonly version: string
  readonly tokens: readonly LexiconToken[]
  /** Tokens of `input`, or the index where no token matches. */
  readonly lex: (input: string) => readonly Lexed[] | number
  /**
   * The conformance level a notation needs: the highest level of its tokens,
   * or undefined when the lexicon cannot tokenize it.
   */
  readonly levelOf: (notation: string) => number | undefined
  /**
   * A claim test's `conformanceLevel`: the highest level of any of its
   * notations. For a notation the lexicon cannot tokenize (a `reject` test),
   * the level of the tokens before the point where it stops.
   */
  readonly testLevel: (test: {
    readonly notation?: string
    readonly notations?: readonly string[]
  }) => number
  /**
   * The spelling profiles that cover every alternative spelling a notation
   * uses, or undefined when it uses none (RDN 1.0.0 Section 9).
   */
  readonly profilesOf: (notation: string) => readonly string[] | undefined
}

/** A lexer generated from `lexicon`. */
export function createLexer(lexicon: Lexicon): Lexer {
  const TOKENS = lexicon.tokens as readonly LexiconToken[]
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
      if (t.retired !== undefined) continue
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
                feature: t.kind === 'alternative' ? 'Alternative spellings' : t.feature,
                ...(t.origins?.[literal] === undefined ? {} : { origins: t.origins[literal] })
              }
        }
      }
    }
    return best.lexed
  }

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
      const number = /^[0-9]+/.exec(rest)?.[0]
      const lexed = state.expectOperand
        ? (matchAt(input, state.at + quantity.length, t => t.kind === 'die', '') ??
          (number === undefined ? undefined : { rule: 'number', text: number, level: 1 }) ??
          matchAt(
            input,
            state.at,
            t => t.kind === 'group' || t.kind === 'function' || t.rule === 'add-op',
            ''
          ))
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
        lexed.rule === 'div-op' ||
        lexed.rule.endsWith('-fn') ||
        text === '(' ||
        text === '{' ||
        text === ','
      state.expectOperand = opensOperand
      if (lexed.rule.endsWith('-die')) state.die = lexed.rule
      else if (opensOperand || lexed.rule === 'number') state.die = ''
    }
    return out
  }

  function levelOf(notation: string): number | undefined {
    const tokens = lex(notation)
    return typeof tokens === 'number' ? undefined : Math.max(1, ...tokens.map(t => t.level))
  }

  function testLevel(test: {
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

  function profilesOf(notation: string): readonly string[] | undefined {
    const tokens = lex(notation)
    if (typeof tokens === 'number') return undefined
    const sets = tokens.flatMap(t => (t.origins === undefined ? [] : [t.origins]))
    const [first, ...rest] = sets
    if (first === undefined) return undefined
    return first.filter(p => rest.every(s => s.includes(p)))
  }

  return { version: lexicon.specVersion, tokens: TOKENS, lex, levelOf, testLevel, profilesOf }
}

/** The lexer of the newest spec version, RDN 1.0.0. */
export const LEXER: Lexer = createLexer(current)
/** The lexer of RDN 0.15.0, for its vectors and claims files. */
export const LEXER_0_15: Lexer = createLexer(previous)
/** Every lexer, newest first: a file is read with the one for its `specVersion`. */
export const LEXERS: readonly Lexer[] = [LEXER, LEXER_0_15]

/** The spec version the lexicon is for. */
export const LEXICON_VERSION: string = LEXER.version
export const TOKENS: readonly LexiconToken[] = LEXER.tokens
export const lex: Lexer['lex'] = LEXER.lex
export const levelOf: Lexer['levelOf'] = LEXER.levelOf
export const testLevel: Lexer['testLevel'] = LEXER.testLevel
