import type { ClaimsReport, TestOutcome } from './claims'
import type { ClaimsFile, ConformanceFile } from './types'
import { LEVELS, sectionsOf } from './levels'
import { LEXERS, type Lexer } from './lex'
import { badgeMarkdown, type ConformanceReport } from './runner'

/** Counts of one layer (a conformance level) of a run. */
export interface LayerSummary {
  readonly level: number
  readonly name: string
  /** True when the claimed level includes this one. */
  readonly required: boolean
  readonly vectors: { readonly total: number; readonly passed: number; readonly rejected: number }
  readonly tests: { readonly total: number; readonly passed: number; readonly rejected: number }
}

/**
 * One conformance profile's run: an add-on, such as roll records or
 * descriptions, that an implementation claims on top of any level. The runner
 * that checks a profile fills this in; `summarize` folds it into the verdict.
 */
export interface ProfileResult {
  /** The profile's name as a claim names it, such as `Records`. */
  readonly name: string
  /** True when the implementation claims the profile; its failures then fail the claim. */
  readonly claimed: boolean
  readonly vectors: { readonly total: number; readonly passed: number }
  readonly tests: { readonly total: number; readonly passed: number }
  /** Why the profile does not hold, one line each; empty when it does. */
  readonly problems: readonly string[]
}

/**
 * One feature of the lexicon, judged on the vectors and claim tests that use it
 * with nothing but Level 1 arithmetic on standard dice beside it (Section 10.6).
 */
export interface FeatureSummary {
  readonly feature: string
  /** The lowest level of the feature's tokens (Table 10.1). */
  readonly level: number
  readonly total: number
  readonly passed: number
  /** Rejected: the implementation does not support the notation. */
  readonly rejected: number
  /** A result that is not the specified one. */
  readonly wrong: number
  /** True when every one of them passes. */
  readonly supported: boolean
}

/** The run's verdict for the level an implementation claims (Section 10.6). */
export interface ConformanceSummary {
  readonly specVersion: string
  readonly level: number
  readonly name: string
  /** The claim in the form Section 10.6 gives, conformant or not. */
  readonly claim: string
  readonly conformant: boolean
  /** The highest level the vectors alone reach. */
  readonly highestLevel: number
  /** The profiles the spec version defines, claimed or not. */
  readonly profiles: readonly ProfileResult[]
  /** One entry per level, from Level 1, counting the vectors and tests that expect a result. */
  readonly layers: readonly LayerSummary[]
  /** Error vectors and claim tests that expect a rejection: required at every level. */
  readonly errors: Omit<LayerSummary, 'level' | 'name' | 'required'>
  /** Why the claim fails, one line each; empty when it holds. */
  readonly problems: readonly string[]
  /**
   * Claims only the implementation can state (`check: "declaration"`), for its
   * claim: all but those of a section whose vectors are all above the level.
   */
  readonly declarations: readonly { readonly id: string; readonly text: string }[]
  /** The badge for the level, when the claim holds (Section 10.7). */
  readonly badge?: string
  /**
   * Every feature of the lexicon with what the run shows of it; empty when the
   * vectors are for another spec version than the runner's lexicon.
   */
  readonly features: readonly FeatureSummary[]
  /**
   * When the claim does not hold: the partial conformance statement of Section
   * 10.6, naming the features the implementation fully supports.
   */
  readonly partial?: string
}

/** Lexicon features that are Level 1 arithmetic on standard dice: any feature may sit beside them. */
const BASE = new Set(['Standard', 'Plus', 'Minus', 'Multiply'])
const ALTERNATIVE = 'Alternative spellings'

/** The features a notation uses, or undefined when the lexicon cannot read it. */
function featuresOf(lexer: Lexer, notation: string): ReadonlySet<string> | undefined {
  const tokens = lexer.lex(notation)
  return typeof tokens === 'number'
    ? undefined
    : new Set(tokens.flatMap(t => (t.feature === undefined ? [] : [t.feature])))
}

/** Each lexicon feature's vectors and claim tests, alone beside Level 1 arithmetic. */
function featureSummaries(
  file: ConformanceFile,
  report: ConformanceReport,
  claims: ClaimsReport | undefined
): readonly FeatureSummary[] {
  const lexer = LEXERS.find(l => l.version === file.specVersion)
  if (lexer === undefined) return []
  type Item = {
    readonly features: ReadonlySet<string>
    readonly status: 'pass' | 'rejected' | 'wrong'
  }
  const outcome = new Map(report.outcomes.map(o => [o.id, o]))
  const items: Item[] = []
  for (const v of file.vectors) {
    const o = outcome.get(v.id)
    const features = featuresOf(lexer, v.notation)
    if (v.expectedError === true || o === undefined || features === undefined) continue
    items.push({ features, status: o.passed ? 'pass' : o.rejected === true ? 'rejected' : 'wrong' })
  }
  for (const t of claims?.tests ?? []) {
    if (isRejection(t) || t.status === 'skip' || t.unchecked === true) continue
    const each = t.notation.split(' = ').map(n => featuresOf(lexer, n))
    if (each.some(f => f === undefined)) continue
    const features = new Set(each.flatMap(f => [...(f ?? [])]))
    const reason = t.reason ?? ''
    const rejected =
      t.status === 'unsupported' ||
      reason.startsWith('expected a result, got error') ||
      reason.includes('gave an error')
    items.push({ features, status: t.status === 'pass' ? 'pass' : rejected ? 'rejected' : 'wrong' })
  }
  const levels = new Map<string, number>()
  for (const t of lexer.tokens) {
    const name = t.kind === 'alternative' ? ALTERNATIVE : t.feature
    levels.set(name, Math.min(levels.get(name) ?? t.level, t.level))
  }
  return [...levels]
    .sort(([, a], [, b]) => a - b)
    .flatMap(([feature, level]) => {
      const own = items.filter(
        i => i.features.has(feature) && [...i.features].every(f => f === feature || BASE.has(f))
      )
      if (own.length === 0) return []
      const count = (status: Item['status']): number => own.filter(i => i.status === status).length
      const passed = count('pass')
      return [
        {
          feature,
          level,
          total: own.length,
          passed,
          rejected: count('rejected'),
          wrong: count('wrong'),
          supported: passed === own.length
        }
      ]
    })
}

/**
 * Sum up a run for the level an implementation claims: every level's vectors and
 * claim tests, what fails the claim, and what the implementation must declare.
 * Without claim tests, the claim rests on the vectors alone.
 */
export function summarize(
  file: ConformanceFile,
  report: ConformanceReport,
  claimsFile: ClaimsFile | undefined,
  claims: ClaimsReport | undefined,
  level: number,
  profiles: readonly ProfileResult[] = []
): ConformanceSummary {
  const levelInfo = LEVELS[level - 1]
  if (levelInfo === undefined) throw new RangeError(`There is no conformance level ${level}`)
  const outcome = new Map(report.outcomes.map(o => [o.id, o]))
  const layers = LEVELS.map(({ level: l, name }): LayerSummary => {
    const vectors = file.vectors.filter(v => !v.expectedError && v.conformanceLevel === l)
    const tests = (claims?.tests ?? []).filter(t => t.level === l && !isRejection(t))
    return {
      level: l,
      name,
      required: l <= level,
      vectors: {
        total: vectors.length,
        passed: vectors.filter(v => outcome.get(v.id)?.passed === true).length,
        rejected: vectors.filter(v => outcome.get(v.id)?.rejected === true).length
      },
      tests: {
        total: tests.length,
        passed: tests.filter(t => t.status === 'pass').length,
        rejected: tests.filter(t => t.status === 'unsupported').length
      }
    }
  })
  const errorVectors = file.vectors.filter(v => v.expectedError === true)
  const errorTests = (claims?.tests ?? []).filter(isRejection)
  const errors = {
    vectors: {
      total: errorVectors.length,
      passed: errorVectors.filter(v => outcome.get(v.id)?.passed === true).length,
      rejected: 0
    },
    tests: {
      total: errorTests.length,
      passed: errorTests.filter(t => t.status === 'pass').length,
      rejected: 0
    }
  }
  // A feature's section, such as 4.4 for draw dice, takes the level of its vectors.
  const sectionLevel = new Map<string, number>()
  for (const v of file.vectors) {
    if (v.expectedError === true) continue
    sectionLevel.set(v.section, Math.min(sectionLevel.get(v.section) ?? 4, v.conformanceLevel))
  }
  const vectorLevel = report.levels[level - 1]
  const problems = [
    ...(vectorLevel === undefined || vectorLevel.failing.length === 0
      ? []
      : [`${vectorLevel.failing.length} required vectors fail: ${idList(vectorLevel.failing)}`]),
    ...(vectorLevel === undefined || vectorLevel.wrongAbove.length === 0
      ? []
      : [
          `${vectorLevel.wrongAbove.length} vectors above Level ${level} give a wrong result instead of an error: ${idList(vectorLevel.wrongAbove)}`
        ]),
    ...(claims === undefined ? [] : claimProblems(claims)),
    ...profiles.filter(p => p.claimed).flatMap(p => p.problems.map(why => `${p.name}: ${why}`))
  ]
  const conformant = problems.length === 0
  const claimed = profiles.filter(p => p.claimed).map(p => p.name)
  const withProfiles =
    claimed.length === 0
      ? ''
      : `, with ${claimed.length === 1 ? claimed[0] : `${claimed.slice(0, -1).join(', ')} and ${claimed.at(-1)}`}`
  const name = `RDN ${report.specVersion} Level ${level} (${levelInfo.name})`
  const features = featureSummaries(file, report, claims)
  const supported = features.filter(f => f.supported).map(f => f.feature)
  const partial =
    conformant || supported.length === 0
      ? undefined
      : `RDN ${report.specVersion} partially conformant: ${supported.join(', ')}`
  return {
    features,
    ...(partial === undefined ? {} : { partial }),
    specVersion: report.specVersion,
    level,
    name: levelInfo.name,
    claim: `${name} conformant${withProfiles}`,
    conformant,
    highestLevel: report.highestLevel,
    profiles,
    layers,
    errors,
    problems,
    declarations: (claimsFile?.claims ?? [])
      .filter(c => c.check === 'declaration' && (sectionLevel.get(sectionOf(c.id)) ?? 1) <= level)
      .map(c => ({ id: c.id, text: c.text })),
    ...(conformant ? { badge: badgeMarkdown(report.specVersion, level) } : {})
  }
}

/**
 * The Records profile (Section 10.9.1) for an implementation that claims `level`:
 * the record of every vector and claim test the level requires must match.
 * Unclaimed and unchecked, it counts nothing.
 */
export function recordsProfile(
  file: ConformanceFile,
  report: ConformanceReport,
  claims: ClaimsReport | undefined,
  level: number,
  claimed: boolean
): ProfileResult {
  return profileResult(file, report, claims, level, claimed, 'Records')
}

/**
 * The Descriptions profile (Section 10.9.2) for an implementation that claims
 * `level`: every step's description, on the records the level requires, must
 * match. It needs the Records profile, which a claim names too.
 */
export function descriptionsProfile(
  file: ConformanceFile,
  report: ConformanceReport,
  claims: ClaimsReport | undefined,
  level: number,
  claimed: boolean
): ProfileResult {
  return profileResult(file, report, claims, level, claimed, 'Descriptions')
}

function profileResult(
  file: ConformanceFile,
  report: ConformanceReport,
  claims: ClaimsReport | undefined,
  level: number,
  claimed: boolean,
  name: 'Records' | 'Descriptions'
): ProfileResult {
  const check = name === 'Records' ? 'record' : 'description'
  const flag = name === 'Records' ? '--records' : '--descriptions'
  const levelOf = new Map(file.vectors.map(v => [v.id, v.conformanceLevel]))
  const checked = report.outcomes.filter(o => o[check] !== undefined)
  const vectors = checked.filter(o => (levelOf.get(o.id) ?? 1) <= level)
  const failing = vectors.filter(o => o[check]?.passed !== true).map(o => o.id)
  // The Records profile counts a Descriptions test by its record alone (recordsCheck)
  const counted = (claims?.tests ?? []).flatMap(t =>
    name === 'Records'
      ? t.records !== true
        ? []
        : t.recordsCheck !== undefined
          ? [{ id: t.id, ...t.recordsCheck }]
          : t.unchecked === true
            ? []
            : [t]
      : t.descriptions === true && t.unchecked !== true
        ? [t]
        : []
  )
  const required = counted.filter(t => t.required)
  const failingTests = required.filter(t => t.status !== 'pass').map(t => t.id)
  const what = name === 'Records' ? 'records' : 'descriptions'
  return {
    name,
    claimed,
    vectors: { total: vectors.length, passed: vectors.length - failing.length },
    tests: { total: required.length, passed: required.length - failingTests.length },
    problems: [
      ...(claimed && checked.length === 0 ? [`no ${what} checked: run with ${flag}`] : []),
      ...(failing.length === 0
        ? []
        : [`${failing.length} ${what} do not match: ${idList(failing)}`]),
      ...(failingTests.length === 0
        ? []
        : [`${failingTests.length} claim tests fail: ${idList(failingTests)}`])
    ]
  }
}

/**
 * The Seeded profile (Section 10.9.3) for an implementation that claims `level`:
 * every Seeded claim test the level requires must pass. It has no vectors.
 */
export function seededProfile(claims: ClaimsReport | undefined, claimed: boolean): ProfileResult {
  const tests = (claims?.tests ?? []).filter(t => t.seeded === true && t.unchecked !== true)
  const required = tests.filter(t => t.required)
  const failing = required.filter(t => t.status !== 'pass').map(t => t.id)
  return {
    name: 'Seeded',
    claimed,
    vectors: { total: 0, passed: 0 },
    tests: { total: required.length, passed: required.length - failing.length },
    problems: [
      ...(claimed && tests.length === 0 ? ['no seeded rolls checked: run with --seeded'] : []),
      ...(failing.length === 0 ? [] : [`${failing.length} claim tests fail: ${idList(failing)}`])
    ]
  }
}

/** A test whose every notation must be rejected: required at every level. */
const isRejection = (t: TestOutcome): boolean =>
  t.kind === 'reject' || (t.kind === 'same' && t.expectRejected === true)

function claimProblems(claims: ClaimsReport): string[] {
  const ids = (status: string, required: boolean): number[] =>
    claims.tests.filter(t => t.status === status && t.required === required).map(t => t.id)
  const failing = ids('fail', true)
  const wrong = ids('fail', false)
  const skipped = ids('skip', true)
  return [
    ...(failing.length === 0
      ? []
      : [`${failing.length} required claim tests fail: ${idList(failing)}`]),
    ...(wrong.length === 0
      ? []
      : [
          `${wrong.length} claim tests above Level ${claims.level} give a wrong result instead of an error: ${idList(wrong)}`
        ]),
    ...(skipped.length === 0
      ? []
      : [`${skipped.length} required claim tests skipped: the adapter does not report "draws"`])
  ]
}

/** Ids as `#1, #2, …`, the first 12 and a count of the rest. */
const idList = (ids: readonly number[]): string => {
  const shown = ids
    .slice(0, 12)
    .map(id => `#${id}`)
    .join(', ')
  return ids.length > 12 ? `${shown} and ${ids.length - 12} more` : shown
}

const sectionOf = (id: string): string => id.slice(0, id.lastIndexOf('#'))

const cut = (text: string, max: number): string =>
  text.length <= max ? text : `${text.slice(0, max - 1)}…`

/** The report a run ends with: the verdict for the claimed level, layer by layer. */
export function formatSummary(summary: ConformanceSummary): string {
  const ratio = (c: { total: number; passed: number; rejected: number }): string => {
    if (c.total === 0) return '-'.padEnd(22)
    const rejected = c.rejected > 0 ? ` (${c.rejected} rejected)` : ''
    return `${c.passed}/${c.total}${rejected}`.padEnd(22)
  }
  const lines = [
    `Conformance report: ${summary.claim.replace(' conformant', '')}`,
    '',
    `  ${'Level'.padEnd(26)}${'Status'.padEnd(10)}${'Vectors'.padEnd(22)}Claim tests`,
    ...summary.layers.map(layer =>
      [
        '  ',
        `${layer.level} ${layer.name}`.padEnd(26),
        (layer.required ? 'required' : 'beyond').padEnd(10),
        ratio(layer.vectors),
        ratio(layer.tests).trimEnd()
      ].join('')
    ),
    `  ${'Errors'.padEnd(26)}${'required'.padEnd(10)}${ratio(summary.errors.vectors)}${ratio(summary.errors.tests).trimEnd()}`,
    '',
    '  Errors (notation that MUST be rejected) are required at every level. Above',
    `  the claimed level a rejection is allowed; a wrong result is not (${sectionsOf(summary.specVersion).claiming}).`
  ]
  lines.push('')
  if (summary.profiles.length === 0) {
    lines.push(`  Profiles: RDN ${summary.specVersion} defines none.`)
  } else {
    lines.push(
      `  ${'Profile'.padEnd(26)}${'Status'.padEnd(10)}${'Vectors'.padEnd(22)}Claim tests`,
      ...summary.profiles.map(p =>
        [
          '  ',
          p.name.padEnd(26),
          (p.claimed ? 'claimed' : 'optional').padEnd(10),
          ratio({ ...p.vectors, rejected: 0 }),
          ratio({ ...p.tests, rejected: 0 }).trimEnd()
        ].join('')
      ),
      '',
      '  A profile adds to any level; claim it beside the level once its row passes.'
    )
  }
  if (summary.declarations.length > 0) {
    lines.push(
      '',
      `  ${summary.declarations.length} claims no test can check; state them in your conformance claim:`,
      ...summary.declarations.map(d => `    ${d.id.padEnd(8)} ${cut(d.text, 90)}`)
    )
  }
  lines.push('')
  if (summary.conformant) {
    lines.push(`${summary.claim}.`, '', 'Badge:', `  ${summary.badge ?? ''}`)
  } else {
    lines.push(
      `Not ${summary.claim}:`,
      ...summary.problems.map(p => `  - ${p}`),
      ...(summary.highestLevel > 0 && summary.highestLevel < summary.level
        ? [
            '',
            `The vectors reach Level ${summary.highestLevel}; try --level ${summary.highestLevel}.`
          ]
        : [])
    )
  }
  if (!summary.conformant && summary.features.length > 0) {
    lines.push(
      '',
      `  ${'Feature'.padEnd(26)}${'Level'.padEnd(7)}${'Passed'.padEnd(10)}Not passed`,
      ...summary.features.map(f =>
        [
          '  ',
          f.feature.padEnd(26),
          String(f.level).padEnd(7),
          `${f.passed}/${f.total}`.padEnd(10),
          [
            ...(f.rejected > 0 ? [`${f.rejected} rejected`] : []),
            ...(f.wrong > 0 ? [`${f.wrong} wrong`] : [])
          ].join(', ')
        ]
          .join('')
          .trimEnd()
      ),
      '',
      '  Each feature counts the vectors and claim tests that use it with nothing but',
      '  Level 1 arithmetic on standard dice beside it.',
      '',
      summary.partial === undefined
        ? 'No feature is fully supported, so there is no partial conformance to state.'
        : `${summary.partial}.`
    )
  }
  return `${lines.join('\n')}\n`
}
