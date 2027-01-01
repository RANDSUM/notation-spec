import { LEVELS, requiredIds, sectionsOf, spellingClaimed } from './levels'
import type {
  ConformanceFile,
  ConformanceVector,
  ExpectedResult,
  RecordNode,
  RecordStep,
  RollRecordJson
} from './types'

/**
 * What the runner sends an implementation for one vector: the notation and the die
 * values to replay in place of its random number generator, in the order they are
 * consumed (`seedRolls`, then `rerollRolls`, `explodeRolls`, `compoundRolls`,
 * `penetrateRolls`, then `sequenceRolls`, each on its own sequence die).
 */
export interface VectorRequest {
  readonly id: number
  readonly notation: string
  readonly seedRolls?: readonly number[]
  readonly rerollRolls?: readonly number[]
  readonly explodeRolls?: readonly number[]
  readonly compoundRolls?: readonly number[]
  readonly penetrateRolls?: readonly number[]
  readonly sequenceRolls?: readonly number[]
  /**
   * Claim tests only: the size of the die each `seedRolls` value is drawn on, where
   * the notation's dice differ in size. Adapters that do not need it may ignore it.
   */
  readonly seedSides?: readonly number[]
  /** Claim tests only: roll with the implementation's own random source, replaying nothing. */
  readonly random?: true
  /**
   * Claim tests only, with `random`: a seed from 0 to 4294967295. An
   * implementation with the Seeded profile (Section 10.9.3) rolls from it; one
   * without ignores it.
   */
  readonly seed?: number
}

/**
 * What an implementation answers. Either `error` (it rejected the notation), or the
 * final `pool` and `total`, or for a repeated notation (`xN`) `results`: the pool
 * and total of each evaluation, in order. Set `seeded: false` when it could not
 * replay the request's rolls (custom faces, draw dice) and rolled at random instead.
 */
export interface AdapterResponse {
  readonly id?: number
  readonly pool?: readonly (number | string)[]
  readonly total?: number | null
  readonly results?: readonly {
    readonly pool?: readonly (number | string)[]
    readonly total?: number | null
    readonly record?: RollRecordJson
  }[]
  /** For the Records profile (Section 10.9): the roll record. */
  readonly record?: RollRecordJson
  readonly error?: string
  readonly seeded?: boolean
  /** Optional: how many values the implementation drew from its random source. */
  readonly draws?: number
}

/** Evaluates one vector. The CLI's version talks to an adapter process over stdio. */
export type Evaluate = (request: VectorRequest) => Promise<AdapterResponse> | AdapterResponse

export interface VectorOutcome {
  readonly id: number
  readonly notation: string
  readonly passed: boolean
  /** True when the vector passed on the `unseeded` checks, not an exact replay. */
  readonly unseeded?: boolean
  /** True when a vector that expects a result failed because the notation was rejected. */
  readonly rejected?: boolean
  readonly reason?: string
  /**
   * With the Records profile checked: whether the roll record matched the
   * vector's (Section 10.9). Absent where the vector has no record to check.
   */
  readonly record?: { readonly passed: boolean; readonly reason?: string }
  /**
   * With the Descriptions profile checked: whether each step's description
   * matched the vector's (Section 10.9.2). Absent where the vector has no record.
   */
  readonly description?: { readonly passed: boolean; readonly reason?: string }
}

/** A profile's outcome (Section 10.9): Records or Descriptions. */
export interface ProfileOutcome {
  /** The highest level reached whose every record matched: the profile may be claimed beside it. 0 for none. */
  readonly level: number
  /** How many vectors of the highest level reached carry a record. */
  readonly required: number
  /** Those whose record did not match. */
  readonly failing: readonly number[]
  /** True when the profile passes at the highest level reached. */
  readonly passed: boolean
}

/** What to check beyond the levels. */
export interface RunOptions {
  /** Check each vector's roll record, for the Records profile (Section 10.9). */
  readonly records?: boolean
  /**
   * Check each step's description too, for the Descriptions profile (Section
   * 10.9.2). It needs the Records profile, so it checks the records as well.
   */
  readonly descriptions?: boolean
  /**
   * The spelling profiles claimed (RDN Conformance 1.0.0 Section C3.4), such as
   * `foundry`: their vectors are required at their levels. A vector of a profile
   * not claimed is not required, but a wrong result on it still fails.
   */
  readonly spellings?: readonly string[]
}

export interface LevelOutcome {
  readonly level: number
  readonly name: string
  readonly required: number
  readonly failing: readonly number[]
  /**
   * Vectors of a higher level that gave a wrong result rather than an error: a
   * feature supported beyond a level MUST behave as specified (Section 10.6).
   */
  readonly wrongAbove: readonly number[]
  readonly passed: boolean
}

export interface ConformanceReport {
  readonly specVersion: string
  readonly outcomes: readonly VectorOutcome[]
  readonly levels: readonly LevelOutcome[]
  /** The highest level whose every vector, and every error vector, passed. 0 for none. */
  readonly highestLevel: number
  /** With records checked: the Records profile at `highestLevel`. */
  readonly records?: ProfileOutcome
  /** With descriptions checked: the Descriptions profile at `highestLevel`. */
  readonly descriptions?: ProfileOutcome
}

const ROLL_FIELDS = [
  'seedRolls',
  'rerollRolls',
  'explodeRolls',
  'compoundRolls',
  'penetrateRolls',
  'sequenceRolls'
] as const

/** The request for a vector: its id, notation and rolls, and nothing it expects. */
export function requestFor(vector: ConformanceVector): VectorRequest {
  const rolls = Object.fromEntries(
    ROLL_FIELDS.flatMap(field => {
      const values = vector[field]
      return values === undefined ? [] : [[field, values]]
    })
  )
  return { id: vector.id, notation: vector.notation, ...rolls }
}

const show = (value: unknown): string => JSON.stringify(value) ?? 'nothing'

function sameValues(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i])
}

/**
 * Why a pool is not the expected one. Order is part of a pool (Section 11.3), but an
 * implementation that rolls the right dice and orders them its own way is told so, to
 * tell that apart from rolling different dice.
 */
export function poolMismatch(expected: readonly unknown[], got: unknown): string {
  const reason = `expected pool ${show(expected)}, got ${show(got)}`
  if (!Array.isArray(got) || got.length !== expected.length) return reason
  const sorted = (values: readonly unknown[]): string => show([...values].map(show).sort())
  return sorted(got) === sorted(expected) ? `${reason}: the same dice in a different order` : reason
}

/** Why a response fails a repeat vector: each evaluation is held to its own pool and total. */
function repeatFailure(
  expected: readonly ExpectedResult[],
  response: AdapterResponse
): string | undefined {
  const { results } = response
  if (!Array.isArray(results)) {
    return `expected "results" with ${expected.length} evaluations, got ${show(results)}`
  }
  if (results.length !== expected.length) {
    return `expected ${expected.length} results, got ${results.length}`
  }
  const reasons = expected.flatMap((want, i) => {
    const got: AdapterResponse = results[i] ?? {}
    if (!Array.isArray(got.pool) || !sameValues(got.pool, want.pool)) {
      return [`result ${i + 1}: ${poolMismatch(want.pool, got.pool)}`]
    }
    return got.total === want.total
      ? []
      : [`result ${i + 1}: expected total ${show(want.total)}, got ${show(got.total)}`]
  })
  return reasons[0]
}

/** Why a response fails its vector, or undefined when it passes. */
function failure(vector: ConformanceVector, response: AdapterResponse): string | undefined {
  if (response.error !== undefined && typeof response.error !== 'string') {
    return `"error" must be a string, got ${show(response.error)}`
  }
  if (vector.expectedError) {
    if (response.error === undefined) {
      return `expected an error, got pool ${show(response.pool)} total ${show(response.total)}`
    }
    if (response.error === '') return 'expected an error message, got an empty string'
    // Rejected notation produces no result (spec Section 9.5)
    if (response.results !== undefined) {
      return `expected an error alone, got results ${show(response.results)} with it`
    }
    return response.pool === undefined && response.total === undefined
      ? undefined
      : `expected an error alone, got pool ${show(response.pool)} total ${show(response.total)} with it`
  }
  if (typeof response.error === 'string') return `expected a result, got error: ${response.error}`
  if (vector.expectedResults !== undefined) return repeatFailure(vector.expectedResults, response)
  if (!Array.isArray(response.pool)) return `expected a pool array, got ${show(response.pool)}`
  const pool: readonly unknown[] = response.pool
  const total = response.total ?? null
  const expectedPool = vector.expectedPool ?? null
  const expectedTotal = vector.expectedTotal ?? null

  if (response.seeded === false && vector.unseeded !== undefined) {
    const { faces, distinct } = vector.unseeded
    if (expectedPool !== null && pool.length !== expectedPool.length) {
      return `expected ${expectedPool.length} dice, got ${show(pool)}`
    }
    const stray = pool.find(value => !faces.includes(value as number | string))
    if (stray !== undefined) return `${show(stray)} is not one of the faces ${show(faces)}`
    if (distinct === true && new Set(pool).size !== pool.length) {
      return `expected distinct values, got ${show(pool)}`
    }
    if (typeof expectedTotal === 'number') {
      const sum = pool.reduce<number>((acc, value) => acc + Number(value), 0)
      if (total !== sum) return `expected the total to be the pool's sum ${sum}, got ${show(total)}`
    } else if (total !== null) {
      return `expected no total for string faces, got ${show(total)}`
    }
    return undefined
  }

  if (expectedPool !== null && !sameValues(pool, expectedPool)) {
    return poolMismatch(expectedPool, pool)
  }
  if (total !== expectedTotal) return `expected total ${show(expectedTotal)}, got ${show(total)}`
  return undefined
}

/**
 * The vector's expected roll records: one, or one for each evaluation of a repeat,
 * in place (an evaluation without one is undefined). Empty when it has none.
 */
function expectedRecords(vector: ConformanceVector): readonly (RollRecordJson | undefined)[] {
  if (vector.expectedRecord !== undefined) return [vector.expectedRecord]
  const records = (vector.expectedResults ?? []).map(result => result.record)
  return records.some(record => record !== undefined) ? records : []
}

/** True when the vectors file's records describe their steps, so the Descriptions profile can be checked. */
export function hasDescriptionsIn(file: ConformanceFile): boolean {
  return file.vectors.some(vector =>
    expectedRecords(vector).some(record => record !== undefined && hasDescriptions(record))
  )
}

/** True when the vectors file carries roll records, so the Records profile can be checked. */
export function hasRecords(file: ConformanceFile): boolean {
  return file.vectors.some(vector => expectedRecords(vector).length > 0)
}

const STEP_FIELDS = ['modifier', 'pool', 'origins', 'total'] as const
const DESCRIBED_STEP_FIELDS = [...STEP_FIELDS, 'description'] as const
const NODE_FIELDS: Readonly<Record<string, readonly string[]>> = {
  dice: ['pool', 'value'],
  number: ['value'],
  negate: ['operand', 'value'],
  parenthesis: ['operand', 'value'],
  operation: ['operator', 'left', 'right', 'value'],
  multiplyTotal: ['factor', 'operand', 'value'],
  function: ['name', 'operand', 'value'],
  group: ['members', 'steps', 'value']
}

/**
 * A record as Section 10.9.1 defines it: the fields it names, and no others; with
 * `described`, each step's `description` as well (Section 10.9.2).
 */
function canonical(value: unknown, as: 'record' | 'node' | 'step', described: boolean): unknown {
  if (typeof value !== 'object' || value === null) return value
  const field = (key: string): unknown => (value as Record<string, unknown>)[key]
  const pick = (keys: readonly string[], each: (key: string, v: unknown) => unknown) =>
    Object.fromEntries(
      keys.flatMap(key => (field(key) === undefined ? [] : [[key, each(key, field(key))]]))
    )
  const list = (v: unknown, of: 'node' | 'step'): unknown =>
    Array.isArray(v) ? v.map(item => canonical(item, of, described)) : v
  if (as === 'step') return pick(described ? DESCRIBED_STEP_FIELDS : STEP_FIELDS, (_, v) => v)
  if (as === 'record') {
    const pools = field('pools')
    return {
      expression: canonical(field('expression'), 'node', described),
      pools: Array.isArray(pools)
        ? pools.map(pool =>
            typeof pool === 'object' && pool !== null
              ? { steps: list((pool as Record<string, unknown>)['steps'], 'step') }
              : pool
          )
        : pools
    }
  }
  const kind = field('kind')
  const keys = typeof kind === 'string' ? (NODE_FIELDS[kind] ?? []) : []
  return {
    kind,
    ...pick(keys, (key, v) =>
      key === 'members'
        ? list(v, 'node')
        : key === 'steps'
          ? list(v, 'step')
          : ['operand', 'left', 'right'].includes(key)
            ? canonical(v, 'node', described)
            : v
    )
  }
}

/** Where two values first differ, as a path such as `pools[0].steps[1].origins`. */
function difference(want: unknown, got: unknown, path: string): string | undefined {
  if (Array.isArray(want)) {
    if (!Array.isArray(got) || got.length !== want.length) return path
    return want.map((w, i) => difference(w, got[i], `${path}[${i}]`)).find(d => d !== undefined)
  }
  if (typeof want === 'object' && want !== null) {
    if (typeof got !== 'object' || got === null || Array.isArray(got)) return path
    const keys = [...new Set([...Object.keys(want), ...Object.keys(got)])]
    return keys
      .map(key =>
        difference(
          (want as Record<string, unknown>)[key],
          (got as Record<string, unknown>)[key],
          path === '' ? key : `${path}.${key}`
        )
      )
      .find(d => d !== undefined)
  }
  return want === got ? undefined : path
}

/** True when a roll record gives a step's description (Section 10.9.2). */
export function hasDescriptions(record: RollRecordJson): boolean {
  const described = (steps: readonly RecordStep[]): boolean =>
    steps.some(step => step.description !== undefined)
  const inNode = (node: RecordNode): boolean => {
    switch (node.kind) {
      case 'group':
        return described(node.steps) || node.members.some(inNode)
      case 'negate':
      case 'parenthesis':
      case 'multiplyTotal':
      case 'function':
        return inNode(node.operand)
      case 'operation':
        return inNode(node.left) || inNode(node.right)
      default:
        return false
    }
  }
  return record.pools.some(pool => described(pool.steps)) || inNode(record.expression)
}

/**
 * Where a roll record differs from the expected one, comparing only the members
 * Section 10.9.1 defines, or undefined when they are equal (Section 11.3). Each
 * step's `description` is compared too when `described` is true, which it is by
 * default when the expected record gives descriptions (Section 10.9.2).
 */
export function recordDifference(
  want: RollRecordJson,
  record: unknown,
  described: boolean = hasDescriptions(want)
): string | undefined {
  const wanted = canonical(want, 'record', described)
  const given = canonical(record, 'record', described)
  const at = difference(wanted, given, '')
  if (at === undefined) return undefined
  const read = (value: unknown): unknown =>
    at
      .split(/[.[\]]+/)
      .filter(part => part !== '')
      .reduce<unknown>(
        (node, part) =>
          typeof node === 'object' && node !== null
            ? (node as Record<string, unknown>)[part]
            : undefined,
        value
      )
  return `record differs at ${at || 'the top'}: expected ${show(read(wanted))}, got ${show(read(given))}`
}

/** Why a response's roll record fails its vector's (Section 10.9.1), or undefined when it matches. */
function recordFailure(
  expected: readonly (RollRecordJson | undefined)[],
  vector: ConformanceVector,
  response: AdapterResponse,
  described: boolean
): string | undefined {
  const results: readonly unknown[] = Array.isArray(response.results) ? response.results : []
  const got =
    vector.expectedResults === undefined
      ? [response.record]
      : results.map(result =>
          typeof result === 'object' && result !== null
            ? (result as { readonly record?: unknown }).record
            : undefined
        )
  const reasons = expected.flatMap((want, i) => {
    if (want === undefined) return []
    const record = got[i]
    const where = expected.length > 1 ? `result ${i + 1}: ` : ''
    if (record === undefined) return [`${where}expected a record, got none`]
    const why = recordDifference(want, record, described)
    return why === undefined ? [] : [`${where}${why}`]
  })
  return reasons[0]
}

/**
 * Check one response against its vector; with `records`, its roll record too,
 * and with `descriptions`, each step's description.
 */
export function judge(
  vector: ConformanceVector,
  response: AdapterResponse,
  options: RunOptions = {}
): VectorOutcome {
  const reason = failure(vector, response)
  const unseeded =
    reason === undefined && response.seeded === false && vector.unseeded !== undefined
  const rejected =
    reason !== undefined && vector.expectedError !== true && typeof response.error === 'string'
  const descriptions = options.descriptions === true
  const expected = options.records === true || descriptions ? expectedRecords(vector) : []
  // A record is checked only on a replayed roll: without the vector's rolls it cannot match
  const unreplayed =
    response.seeded === false
      ? 'rolled without replaying the vector, so its record cannot be checked'
      : undefined
  const recordReason =
    expected.length === 0
      ? undefined
      : (unreplayed ?? recordFailure(expected, vector, response, false))
  const descriptionReason =
    expected.length === 0 || !descriptions
      ? undefined
      : (unreplayed ?? recordFailure(expected, vector, response, true))
  return {
    id: vector.id,
    notation: vector.notation,
    passed: reason === undefined,
    ...(unseeded ? { unseeded: true } : {}),
    ...(rejected ? { rejected: true } : {}),
    ...(reason === undefined ? {} : { reason }),
    ...(expected.length === 0
      ? {}
      : {
          record: {
            passed: recordReason === undefined,
            ...(recordReason === undefined ? {} : { reason: recordReason })
          }
        }),
    ...(expected.length === 0 || !descriptions
      ? {}
      : {
          description: {
            passed: descriptionReason === undefined,
            ...(descriptionReason === undefined ? {} : { reason: descriptionReason })
          }
        })
  }
}

/** Score vector outcomes against the file's levels (Section 10.6, Appendix G.15). */
export function score(
  file: ConformanceFile,
  outcomes: readonly VectorOutcome[],
  spellings: readonly string[] = []
): ConformanceReport {
  const failed = new Set(outcomes.filter(o => !o.passed).map(o => o.id))
  const ran = new Set(outcomes.map(o => o.id))
  const errorIds = file.conformanceLevels.errorCases
  const levelOf = new Map(file.vectors.map(v => [v.id, v.conformanceLevel]))
  const unclaimed = new Set(
    file.vectors.filter(v => !spellingClaimed(v.profiles, spellings)).map(v => v.id)
  )
  const wrong = outcomes.filter(o => !o.passed && o.rejected !== true && !errorIds.includes(o.id))
  const levels = LEVELS.map(({ level, name }) => {
    const ids = [...requiredIds(file, level, spellings), ...errorIds]
    const failing = ids.filter(id => failed.has(id) || !ran.has(id))
    const wrongAbove = wrong
      .filter(o => (levelOf.get(o.id) ?? 1) > level || unclaimed.has(o.id))
      .map(o => o.id)
    return {
      level,
      name,
      required: ids.length,
      failing,
      wrongAbove,
      passed: failing.length === 0 && wrongAbove.length === 0
    }
  })
  const highestLevel = levels.reduce(
    (highest, l) => (l.passed && highest === l.level - 1 ? l.level : highest),
    0
  )
  const records = profileOutcome(file, outcomes, highestLevel, 'record', spellings)
  const descriptions = profileOutcome(file, outcomes, highestLevel, 'description', spellings)
  return {
    specVersion: file.specVersion,
    outcomes,
    levels,
    highestLevel,
    ...(records === undefined ? {} : { records }),
    ...(descriptions === undefined ? {} : { descriptions })
  }
}

/**
 * A profile's outcome: it is claimed beside a level the implementation reaches,
 * so every record that level's vectors carry has to match (Section 10.9).
 * Undefined when the run did not check it.
 */
function profileOutcome(
  file: ConformanceFile,
  outcomes: readonly VectorOutcome[],
  highestLevel: number,
  check: 'record' | 'description',
  spellings: readonly string[]
): ProfileOutcome | undefined {
  const checked = outcomes.filter(o => o[check] !== undefined)
  if (checked.length === 0) return undefined
  const atLevel = (level: number) => {
    const ids = new Set(level === 0 ? [] : requiredIds(file, level, spellings))
    const required = checked.filter(o => ids.has(o.id))
    return { required, failing: required.filter(o => o[check]?.passed !== true).map(o => o.id) }
  }
  const level = LEVELS.reduce(
    (best, l) =>
      l.level <= highestLevel && atLevel(l.level).failing.length === 0 ? l.level : best,
    0
  )
  const top = atLevel(highestLevel)
  return {
    level,
    required: top.required.length,
    failing: top.failing,
    passed: highestLevel > 0 && top.failing.length === 0
  }
}

/** Run every vector in `file` through `evaluate`, one at a time, and score the results. */
export async function runConformance(
  file: ConformanceFile,
  evaluate: Evaluate,
  options: RunOptions = {}
): Promise<ConformanceReport> {
  const outcomes: VectorOutcome[] = []
  for (const vector of file.vectors) {
    const response = await Promise.resolve()
      .then(() => evaluate(requestFor(vector)))
      .catch(
        (error: unknown): AdapterResponse => ({
          error: `adapter failed: ${error instanceof Error ? error.message : String(error)}`
        })
      )
    const outcome =
      vector.expectedError && response.error?.startsWith('adapter failed:') === true
        ? { id: vector.id, notation: vector.notation, passed: false, reason: response.error }
        : judge(vector, response, options)
    outcomes.push(outcome)
  }
  return score(file, outcomes, options.spellings)
}

/** The Markdown badge for a level, as `/spec/conformance/` gives it. */
export function badgeMarkdown(specVersion: string, level: number): string {
  const name = LEVELS[level - 1]?.name
  if (name === undefined) throw new RangeError(`There is no conformance level ${level}`)
  const src = `https://notation.randsum.dev/badges/v${specVersion}/level-${level}.svg`
  const alt = `RDN ${specVersion} Level ${level}: ${name}`
  // Linked to this version's conformance levels, as the spec asks.
  return `[![${alt}](${src})](https://notation.randsum.dev/v/${specVersion}/${sectionsOf(specVersion).levelsAnchor})`
}

/**
 * One line of the adapter protocol: `value` as JSON, then a line feed. JSON
 * leaves U+2028 and U+2029 unescaped, and Node's readline ends a line at them,
 * so they are written as `\u2028` and `\u2029`: a notation holding one (vector
 * 133) then arrives whole.
 */
export function jsonLine(value: unknown): string {
  return `${JSON.stringify(value)
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029')}\n`
}

/** A plain-text summary of a report. */
export function formatReport(report: ConformanceReport): string {
  const passedCount = report.outcomes.filter(o => o.passed).length
  const lines = [
    `RDN ${report.specVersion} conformance: ${passedCount}/${report.outcomes.length} vectors pass`,
    '',
    ...report.levels.map(l => {
      const label = `Level ${l.level} (${l.name})`.padEnd(24)
      if (l.passed) return `  ${label} pass   ${l.required} vectors`
      return l.failing.length > 0
        ? `  ${label} FAIL   ${l.failing.length} of ${l.required} failing`
        : `  ${label} FAIL   ${l.wrongAbove.length} wrong results above this level`
    }),
    ''
  ]
  const profiles = [
    ['Records profile', report.records],
    ['Descriptions profile', report.descriptions]
  ] as const
  const profileLines = profiles.flatMap(([name, profile]) =>
    profile === undefined
      ? []
      : [
          profile.passed
            ? `  ${name.padEnd(24)} pass   ${profile.required} records`
            : `  ${name.padEnd(24)} FAIL   ${profile.failing.length} of ${profile.required} failing`
        ]
  )
  if (profileLines.length > 0) lines.push(...profileLines, '')
  const top = LEVELS[report.highestLevel - 1]
  lines.push(
    top === undefined
      ? 'No level reached: Level 1 needs every Core vector and every error vector.'
      : `The vectors reach Level ${top.level} (${top.name}).`
  )
  const failures = report.outcomes.filter(o => !o.passed)
  if (failures.length > 0) {
    lines.push('', 'Failing vectors:')
    for (const o of failures) lines.push(`  #${o.id} ${o.notation}: ${o.reason ?? 'failed'}`)
  }
  const wrongRecords = report.outcomes.filter(o => o.record !== undefined && !o.record.passed)
  if (wrongRecords.length > 0) {
    lines.push('', 'Failing records:')
    for (const o of wrongRecords)
      lines.push(`  #${o.id} ${o.notation}: ${o.record?.reason ?? 'failed'}`)
  }
  const wrongDescriptions = report.outcomes.filter(
    o => o.description !== undefined && !o.description.passed && o.record?.passed === true
  )
  if (wrongDescriptions.length > 0) {
    lines.push('', 'Failing descriptions:')
    for (const o of wrongDescriptions)
      lines.push(`  #${o.id} ${o.notation}: ${o.description?.reason ?? 'failed'}`)
  }
  const relaxed = report.outcomes.filter(o => o.unseeded === true).map(o => `#${o.id}`)
  if (relaxed.length > 0) {
    lines.push(
      '',
      `Passed without replaying the seed (${sectionsOf(report.specVersion).comparing}): ${relaxed.join(', ')}`
    )
  }
  return `${lines.join('\n')}\n`
}
