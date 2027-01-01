import {
  type AdapterResponse,
  type Evaluate,
  hasDescriptions,
  poolMismatch,
  recordDifference,
  type VectorRequest
} from './runner'
import { chiSquared, LOWER_TAIL_DF, MIN_EXPECTED, SIGNIFICANCE } from './stats'
import { spellingClaimed } from './levels'
import type { Claim, ClaimTest, ClaimsFile, ExpectedResult } from './types'

/**
 * pass, fail, skipped (it needs `draws`, which the adapter does not report), or
 * unsupported: above the claimed level, the implementation rejected the notation,
 * which Section 10.6 allows for a feature it does not support.
 */
export type TestStatus = 'pass' | 'fail' | 'skip' | 'unsupported'

export interface TestOutcome {
  readonly id: number
  readonly kind: ClaimTest['kind']
  readonly notation: string
  readonly claims: readonly string[]
  /** The test's `conformanceLevel`. */
  readonly level: number
  /** A `same` test's `expectRejected`. */
  readonly expectRejected?: true
  /** True when the claimed level requires the test (Section 10.6). */
  readonly required: boolean
  readonly status: TestStatus
  readonly reason?: string
  /**
   * True on a test of a profile the run does not check (a Records test without
   * `--records`, a Descriptions test without `--descriptions`): skipped, and not
   * required for the claims to pass.
   */
  readonly unchecked?: true
  /** True on a test of the Records profile (it has `expectRecord` or records in `expectResults`). */
  readonly records?: true
  /** True on a test of the Descriptions profile (a step of its expected records has a `description`). */
  readonly descriptions?: true
  /** True on a test of the Seeded profile (a `seeded` test, or a distribution test with `seeds`). */
  readonly seeded?: true
  /**
   * On a Descriptions test run for the Records profile: its outcome with each
   * step's description left out, which the Records profile counts (Section
   * 10.9.1), and whether the claimed level requires it. A Descriptions test is
   * a Records test too, so a run with `--records` alone still checks its record.
   */
  readonly recordsCheck?: {
    readonly status: TestStatus
    readonly required: boolean
    readonly reason?: string
  }
}

/** What a claims run checks beyond the levels. */
export interface ClaimsOptions {
  /** Run the Records profile's tests (Section 10.9.1). */
  readonly records?: boolean
  /** Run the Descriptions profile's tests, and the Records profile's (Section 10.9.2). */
  readonly descriptions?: boolean
  /** Run the Seeded profile's tests (Section 10.9.3). */
  readonly seeded?: boolean
  /** The spelling profiles claimed, whose tests are then required (Section C3.4). */
  readonly spellings?: readonly string[]
}

/**
 * A claim's result: `pass` when every test that cites it passes, `fail` when any
 * fails, `skip` when none fails but one the claimed level requires was skipped,
 * `beyond` when the claimed level requires none of its tests, `unchecked` when
 * every test that cites it belongs to a profile the run does not check, and for a
 * claim no test can check, its `check` (`declaration` or `document`).
 */
export type ClaimStatus =
  'pass' | 'fail' | 'skip' | 'beyond' | 'unchecked' | 'declaration' | 'document'

export interface ClaimOutcome {
  readonly id: string
  readonly status: ClaimStatus
  /** The failing or skipped tests that cite it. */
  readonly tests: readonly number[]
}

export interface ClaimsReport {
  readonly specVersion: string
  /** The level the run checked the claims for (Section 10.6). */
  readonly level: number
  readonly tests: readonly TestOutcome[]
  readonly claims: readonly ClaimOutcome[]
  /**
   * True when every test the level requires passed, none was skipped, and no test
   * above the level gave a wrong result: a feature an implementation supports
   * beyond its level MUST behave as specified (Section 10.6). Tests of a profile
   * the run does not check are left out.
   */
  readonly passed: boolean
}

/** JSON for a message, with long arrays cut short: a limit test's pool can hold 1001 dice. */
const show = (value: unknown): string => {
  if (Array.isArray(value) && value.length > 12) {
    return `[${value
      .slice(0, 10)
      .map(v => JSON.stringify(v))
      .join(',')},... ${value.length} values]`
  }
  return JSON.stringify(value) ?? 'nothing'
}

const notationOf = (test: ClaimTest): string => test.notation ?? test.notations?.join(' = ') ?? ''

/**
 * The requests for a test: one per notation. The rolls go in `seedRolls`, in the
 * order they are drawn, so an adapter that reads only the vector fields replays
 * them; `seedSides` gives each one's die size where the notation mixes sizes.
 */
export function requestsFor(test: ClaimTest): readonly VectorRequest[] {
  if (test.kind === 'distribution' || test.kind === 'seeded') return randomRequests(test)
  const notations = test.notations ?? (test.notation === undefined ? [] : [test.notation])
  const rolls = test.rolls ?? []
  const values = rolls.map(roll => (typeof roll === 'number' ? roll : roll[0]))
  const mixed = rolls.some(roll => typeof roll !== 'number')
  const sides = mixed
    ? { seedSides: rolls.map(roll => (typeof roll === 'number' ? 0 : roll[1])) }
    : {}
  return notations.map(notation => {
    if (test.kind === 'accept') return { id: test.id, notation, random: true }
    if (test.kind === 'reject' && test.rolls === undefined) return { id: test.id, notation }
    return { id: test.id, notation, seedRolls: values, ...sides }
  })
}

/**
 * The requests of a `distribution` or `seeded` test, each rolled with the
 * implementation's own random source. With `seeds`, one per seed from 1 (and
 * seed 1 again last, on a `seeded` test); otherwise `samples` of them with no
 * seed, so that they check the source an unseeded roll uses.
 */
function randomRequests(test: ClaimTest): readonly VectorRequest[] {
  const notation = test.notation ?? ''
  if (test.seeds !== undefined) {
    const seeds = Array.from({ length: test.seeds }, (_, i) => i + 1)
    return (test.kind === 'seeded' ? [...seeds, 1] : seeds).map(
      (seed): VectorRequest => ({ id: test.id, notation, random: true, seed })
    )
  }
  return Array.from(
    { length: test.samples ?? 1 },
    (): VectorRequest => ({ id: test.id, notation, random: true })
  )
}

/** A test of the Seeded profile (Section 10.9.3): a `seeded` test, or a distribution test across seeds. */
export function isSeededTest(test: ClaimTest): boolean {
  return test.kind === 'seeded' || test.seeds !== undefined
}

/** Each response's pools, a repeat's evaluations one after another, or why there are none. */
function poolsOf(
  responses: readonly AdapterResponse[]
): readonly (readonly (number | string)[])[] | string {
  const pools: (readonly (number | string)[])[] = []
  for (const response of responses) {
    if (typeof response.error === 'string') return `expected a result, got error: ${response.error}`
    const found = Array.isArray(response.results)
      ? response.results.map(result => result.pool)
      : [response.pool]
    for (const pool of found) {
      if (!Array.isArray(pool)) return `expected a pool array, got ${show(pool)}`
      pools.push(pool)
    }
  }
  return pools
}

/** Every ordered selection of `size` distinct items of `items`, joined as keys. */
function orderings(items: readonly string[], size: number): readonly string[] {
  if (size === 0) return ['']
  return items.flatMap(item =>
    orderings(
      items.filter(other => other !== item),
      size - 1
    ).map(rest => (rest === '' ? item : `${item},${rest}`))
  )
}

/** The outcomes a distribution test counts, each with its probability, keyed as `tally` writes them. */
function outcomesOf(test: ClaimTest): ReadonlyMap<string, number> {
  const faces = (test.expectFaces ?? []).map(face => JSON.stringify(face))
  const weights = test.expectWeights ?? faces.map(() => 1)
  const sum = weights.reduce((a, b) => a + b, 0)
  const p = new Map(faces.map((face, i) => [face, (weights[i] ?? 0) / sum]))
  if (test.tally === 'pairs') {
    return new Map(
      faces.flatMap(a => faces.map(b => [`${a},${b}`, (p.get(a) ?? 0) * (p.get(b) ?? 0)] as const))
    )
  }
  if (test.tally === 'passes') {
    const keys = orderings(faces, test.passSize ?? faces.length)
    return new Map(keys.map(key => [key, 1 / keys.length]))
  }
  return p
}

/** The outcomes `test.tally` reads from `pools`, or why a pool cannot be read. */
function tallyOf(
  test: ClaimTest,
  pools: readonly (readonly (number | string)[])[]
): readonly string[] | string {
  const keys = pools.map(pool => pool.map(value => JSON.stringify(value)))
  if (test.tally === 'passes') {
    const size = test.passSize ?? test.expectFaces?.length ?? 1
    const passes: string[] = []
    for (const pool of keys) {
      if (pool.length % size !== 0) {
        return `expected passes of ${size} dice, got a pool of ${pool.length}`
      }
      for (const start of Array.from({ length: pool.length / size }, (_, i) => i * size)) {
        const pass = pool.slice(start, start + size)
        if (new Set(pass).size !== size) return `a pass repeats a value: [${pass.join(',')}]`
        passes.push(pass.join(','))
      }
    }
    return passes
  }
  const dice = keys.flat()
  if (test.tally !== 'pairs') return dice
  return Array.from(
    { length: Math.floor(dice.length / 2) },
    (_, i) => `${dice[2 * i]},${dice[2 * i + 1]}`
  )
}

/** Why the dice of a `distribution` test do not fit its expected probabilities, or undefined. */
function distributionFailure(
  test: ClaimTest,
  responses: readonly AdapterResponse[]
): string | undefined {
  const pools = poolsOf(responses)
  if (typeof pools === 'string') return pools
  const faces = test.expectFaces ?? []
  const stray = pools.flat().find(value => !faces.includes(value))
  if (stray !== undefined) return `${show(stray)} is not one of the faces ${show(faces)}`
  const tally = tallyOf(test, pools)
  if (typeof tally === 'string') return tally
  const probabilities = outcomesOf(test)
  const counts = new Map([...probabilities.keys()].map(key => [key, 0]))
  for (const outcome of tally) counts.set(outcome, (counts.get(outcome) ?? 0) + 1)
  const keys = [...probabilities.keys()]
  const expected = keys.map(key => (probabilities.get(key) ?? 0) * tally.length)
  const fewest = Math.min(...expected)
  if (fewest < MIN_EXPECTED) {
    return `${tally.length} outcomes are too few: each is expected at least ${MIN_EXPECTED} times, one only ${fewest.toFixed(1)}`
  }
  const observed = keys.map(key => counts.get(key) ?? 0)
  const fit = chiSquared(observed, expected)
  const tooEven = fit.df >= LOWER_TAIL_DF && fit.lower < SIGNIFICANCE
  if (fit.upper >= SIGNIFICANCE && !tooEven) return undefined
  // Name the outcome furthest from its expected count
  const worst = keys.reduce(
    (best, key, i) => {
      const z = Math.abs((observed[i] ?? 0) - (expected[i] ?? 0)) / Math.sqrt(expected[i] ?? 1)
      return z > best.z ? { key, z, i } : best
    },
    { key: '', z: -1, i: 0 }
  )
  const what = test.tally ?? 'faces'
  const stat = `chi-squared ${fit.statistic.toFixed(1)} on ${fit.df} degrees of freedom`
  return fit.upper < SIGNIFICANCE
    ? `the ${tally.length} ${what} are too far from the expected counts to be random (${stat}, p = ${fit.upper.toExponential(1)}); [${worst.key}] came up ${observed[worst.i]} times, expected ${(expected[worst.i] ?? 0).toFixed(0)}`
    : `the ${tally.length} ${what} are too close to the expected counts to be random (${stat}, lower tail p = ${fit.lower.toExponential(1)})`
}

/** What a seeded roll gave, for comparing two: its pool, total, repeated results and record. */
const seededAnswer = (response: AdapterResponse): string =>
  JSON.stringify([
    response.pool ?? null,
    response.total ?? null,
    response.results ?? null,
    response.record ?? null
  ])

/** Why the rolls of a `seeded` test break Section 10.9.3, or undefined. */
function seededFailure(test: ClaimTest, responses: readonly AdapterResponse[]): string | undefined {
  const failed = responses.find(r => typeof r.error === 'string')
  if (failed !== undefined) return `expected a result, got error: ${failed.error}`
  const answers = responses.map(seededAnswer)
  const [first] = responses
  const again = responses.at(-1)
  if (first !== undefined && again !== undefined && answers[0] !== answers.at(-1)) {
    return `seed 1 gave ${answerOf(first)}, and after ${responses.length - 2} other seeds ${answerOf(again)}`
  }
  const seen = new Map<string, number>()
  const perSeed = answers.slice(0, test.seeds ?? answers.length - 1)
  for (const [i, answer] of perSeed.entries()) {
    const earlier = seen.get(answer)
    if (earlier !== undefined) {
      return `seeds ${earlier + 1} and ${i + 1} gave the same result, ${answerOf(responses[i] ?? {})}`
    }
    seen.set(answer, i)
  }
  return undefined
}

function sameValues(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i])
}

function resultsFailure(
  expected: readonly ExpectedResult[],
  response: AdapterResponse,
  described: boolean
): string | undefined {
  const { results } = response
  if (!Array.isArray(results)) return `expected "results", got ${show(results)}`
  if (results.length !== expected.length) {
    return `expected ${expected.length} results, got ${results.length}`
  }
  const index = expected.findIndex((want, i) => {
    const got = results[i] ?? {}
    return !Array.isArray(got.pool) || !sameValues(got.pool, want.pool) || got.total !== want.total
  })
  if (index !== -1) {
    const { record: _, ...want } = expected[index] ?? { pool: [], total: 0 }
    const { record: __, ...got } = results[index] ?? {}
    return `result ${index + 1}: expected ${show(want)}, got ${show(got)}`
  }
  const records = expected.map((want, i) =>
    want.record === undefined
      ? undefined
      : results[i]?.record === undefined
        ? 'expected a record, got none'
        : recordDifference(
            want.record,
            results[i]?.record,
            described && hasDescriptions(want.record)
          )
  )
  const wrong = records.findIndex(why => why !== undefined)
  return wrong === -1 ? undefined : `result ${wrong + 1}: ${records[wrong]}`
}

/** A test of the Records profile: it expects a roll record (Section 10.9.1). */
export function isRecordsTest(test: ClaimTest): boolean {
  return (
    test.expectRecord !== undefined || (test.expectResults ?? []).some(r => r.record !== undefined)
  )
}

/** A test of the Descriptions profile: a step of a record it expects has a description (Section 10.9.2). */
export function isDescriptionsTest(test: ClaimTest): boolean {
  return [test.expectRecord, ...(test.expectResults ?? []).map(r => r.record)].some(
    record => record !== undefined && hasDescriptions(record)
  )
}

/** Why a response fails a `roll` or `accept` test (draws aside), or undefined. */
function resultFailure(
  test: ClaimTest,
  response: AdapterResponse,
  described: boolean
): string | undefined {
  if (typeof response.error === 'string') return `expected a result, got error: ${response.error}`
  if (test.kind === 'roll' && response.seeded === false) {
    return 'expected the rolls to be replayed, got seeded: false'
  }
  if (test.expectResults !== undefined) {
    return resultsFailure(test.expectResults, response, described)
  }
  if (test.expectResultCount !== undefined) {
    if (!Array.isArray(response.results)) {
      return `expected ${test.expectResultCount} results, got ${show(response.results)}`
    }
    if (response.results.length !== test.expectResultCount) {
      return `expected ${test.expectResultCount} results, got ${response.results.length}`
    }
  }
  if (test.kind === 'accept' && Array.isArray(response.results)) {
    // A repeated notation rolled at random: each evaluation meets the expectations.
    const failures = response.results.map((result, i) => {
      const why = poolFailure(test, { pool: result.pool, total: result.total })
      return why === undefined ? undefined : `result ${i + 1}: ${why}`
    })
    return failures.find(why => why !== undefined)
  }
  return poolFailure(test, response)
}

/** Why one pool and total fail the test's `expect*` fields, or undefined. */
function poolFailure(test: ClaimTest, response: AdapterResponse): string | undefined {
  if (!Array.isArray(response.pool)) return `expected a pool array, got ${show(response.pool)}`
  const { pool } = response
  const faces = test.expectFaces
  const stray = faces === undefined ? undefined : pool.find(value => !faces.includes(value))
  if (stray !== undefined) return `${show(stray)} is not one of the faces ${show(faces)}`
  if (test.expectDistinct === true && new Set(pool).size !== pool.length) {
    return `expected distinct values, got ${show(pool)}`
  }
  if (test.expectPool !== undefined && !sameValues(pool, test.expectPool)) {
    return poolMismatch(test.expectPool, pool)
  }
  if (test.expectPoolSize !== undefined && pool.length !== test.expectPoolSize) {
    return `expected ${test.expectPoolSize} dice, got ${show(pool)}`
  }
  const sizes = test.expectPoolSizeRange
  if (sizes !== undefined && !within(pool.length, sizes)) {
    return `expected ${rangeText(sizes)} dice, got ${show(pool)}`
  }
  const total = response.total ?? null
  if (test.expectTotal !== undefined && total !== test.expectTotal) {
    return `expected total ${show(test.expectTotal)}, got ${show(total)}`
  }
  const range = test.expectTotalRange
  if (range !== undefined && (typeof total !== 'number' || !within(total, range))) {
    return `expected a total of ${rangeText(range)}, got ${show(total)}`
  }
  return undefined
}

/** Whether `value` lies in the inclusive range, a null bound being none. */
const within = (value: number, [min, max]: readonly [number | null, number | null]): boolean =>
  (min === null || value >= min) && (max === null || value <= max)

const rangeText = ([min, max]: readonly [number | null, number | null]): string =>
  min === null ? `at most ${max}` : max === null ? `at least ${min}` : `${min} to ${max}`

/** The comparable part of an answer, for `same` tests. */
function answerOf(response: AdapterResponse): string {
  if (typeof response.error === 'string') return 'an error'
  if (response.results !== undefined) return `results ${show(response.results)}`
  return `pool ${show(response.pool)} total ${show(response.total ?? null)}`
}

/** Whether `level` requires `test`: rejections at every level, the rest from their own. */
export function requiredAt(
  test: ClaimTest,
  level: number,
  spellings: readonly string[] = []
): boolean {
  // A test of a spelling profile not claimed is not required (Section C3.4)
  if (!spellingClaimed(test.profiles, spellings)) return false
  if (test.kind === 'reject' || test.expectRejected === true) return true
  return (test.conformanceLevel ?? 1) <= level
}

/**
 * Judge a test from the responses to `requestsFor(test)`, in order, for an
 * implementation that claims `level` (default 4: every test is required). A test
 * the level does not require is `unsupported` when the implementation rejected
 * its notation, and fails only on a wrong result. With `described` false, a
 * record's step descriptions are not compared, as for the Records profile alone.
 */
export function judgeTest(
  test: ClaimTest,
  responses: readonly AdapterResponse[],
  level = 4,
  described = true,
  spellings: readonly string[] = []
): TestOutcome {
  const required = requiredAt(test, level, spellings)
  const base = {
    id: test.id,
    kind: test.kind,
    notation: notationOf(test),
    claims: test.claims,
    level: test.conformanceLevel ?? 1,
    ...(test.expectRejected === true ? { expectRejected: true as const } : {}),
    required
  }
  const rejected = responses.find(r => typeof r.error === 'string')
  if (!required && rejected !== undefined) {
    return { ...base, status: 'unsupported', reason: `rejected: ${rejected.error}` }
  }
  const fail = (reason: string): TestOutcome => ({ ...base, status: 'fail', reason })
  const bad = responses.find(r => r.error !== undefined && typeof r.error !== 'string')
  if (bad !== undefined) return fail(`"error" must be a string, got ${show(bad.error)}`)
  const [first = {}] = responses
  if (test.kind === 'distribution' || test.kind === 'seeded') {
    const why =
      test.kind === 'distribution'
        ? distributionFailure(test, responses)
        : seededFailure(test, responses)
    return why === undefined ? { ...base, status: 'pass' } : fail(why)
  }
  if (test.kind === 'same') {
    const answers = responses.map(answerOf)
    const rejected = answers[0] === 'an error'
    if (rejected !== (test.expectRejected === true)) {
      return fail(
        rejected
          ? `${show(test.notations?.[0])} gave an error, so the test compares nothing`
          : `expected every notation to be rejected, ${show(test.notations?.[0])} gave ${answers[0]}`
      )
    }
    const differs = answers.findIndex(a => a !== answers[0])
    if (differs !== -1) {
      return fail(
        `${show(test.notations?.[0])} gave ${answers[0]}, ${show(test.notations?.[differs])} gave ${answers[differs]}`
      )
    }
    return { ...base, status: 'pass' }
  }
  const reason =
    test.kind === 'reject'
      ? typeof first.error === 'string' && first.error !== ''
        ? first.pool === undefined && first.total === undefined && first.results === undefined
          ? undefined
          : 'expected an error alone, got a result with it'
        : `expected an error, got ${answerOf(first)}`
      : resultFailure(test, first, described)
  if (reason !== undefined) return fail(reason)
  if (test.expectRecord !== undefined) {
    const why =
      first.record === undefined
        ? 'expected a record, got none'
        : recordDifference(
            test.expectRecord,
            first.record,
            described && hasDescriptions(test.expectRecord)
          )
    if (why !== undefined) return fail(why)
  }
  if (test.expectDraws === undefined) return { ...base, status: 'pass' }
  if (first.draws === undefined) {
    return { ...base, status: 'skip', reason: 'the adapter does not report "draws"' }
  }
  return first.draws === test.expectDraws
    ? { ...base, status: 'pass' }
    : fail(`expected ${test.expectDraws} values drawn, got ${show(first.draws)}`)
}

/** Each claim's status from the outcomes of the tests that cite it. */
export function claimOutcomes(
  claims: readonly Claim[],
  outcomes: readonly TestOutcome[]
): readonly ClaimOutcome[] {
  const citing = new Map<string, TestOutcome[]>()
  outcomes.forEach(o => o.claims.forEach(id => citing.set(id, [...(citing.get(id) ?? []), o])))
  return claims.map(claim => {
    if (claim.check !== 'test') return { id: claim.id, status: claim.check, tests: [] }
    const citingTests = citing.get(claim.id) ?? []
    // Tests of a profile the run does not check neither pass nor skip a claim
    const all = citingTests.filter(t => t.unchecked !== true)
    if (citingTests.length > 0 && all.length === 0) {
      return { id: claim.id, status: 'unchecked', tests: [] }
    }
    const failing = all.filter(t => t.status === 'fail').map(t => t.id)
    if (failing.length > 0) return { id: claim.id, status: 'fail', tests: failing }
    const tests = all.filter(t => t.required)
    if (all.length > 0 && tests.length === 0) return { id: claim.id, status: 'beyond', tests: [] }
    const skipped = tests.filter(t => t.status === 'skip').map(t => t.id)
    if (skipped.length > 0 || tests.length === 0) {
      return { id: claim.id, status: 'skip', tests: skipped }
    }
    return { id: claim.id, status: 'pass', tests: [] }
  })
}

async function ask(evaluate: Evaluate, request: VectorRequest): Promise<AdapterResponse> {
  return Promise.resolve()
    .then(() => evaluate(request))
    .catch(
      (error: unknown): AdapterResponse => ({
        error: `adapter failed: ${error instanceof Error ? error.message : String(error)}`
      })
    )
}

/**
 * Run every claim test in `file` through `evaluate`, one request at a time, for an
 * implementation that claims `level` (default 4: every test is required). Tests
 * of the Records profile run only with `options.records`.
 */
export async function runClaims(
  file: ClaimsFile,
  evaluate: Evaluate,
  level = 4,
  options: ClaimsOptions = {}
): Promise<ClaimsReport> {
  const tests: TestOutcome[] = []
  const recordsRun = options.records === true || options.descriptions === true
  for (const test of file.tests) {
    const descriptions = isDescriptionsTest(test)
    const records = isRecordsTest(test)
    const seeded = isSeededTest(test)
    // A Descriptions test expects a record, so it is a Records test as well
    const profile = {
      ...(records ? { records: true as const } : {}),
      ...(descriptions ? { descriptions: true as const } : {}),
      ...(seeded ? { seeded: true as const } : {})
    }
    const checked = seeded
      ? options.seeded === true
      : descriptions
        ? options.descriptions === true
        : !records || recordsRun
    const unchecked = {
      id: test.id,
      kind: test.kind,
      notation: notationOf(test),
      claims: test.claims,
      level: test.conformanceLevel ?? 1,
      required: false,
      status: 'skip' as const,
      reason: seeded
        ? 'a Seeded profile test: run with --seeded to check it'
        : descriptions
          ? 'a Descriptions profile test: run with --descriptions to check it'
          : 'a Records profile test: run with --records to check it',
      unchecked: true as const,
      ...profile
    }
    if (!checked && !(descriptions && recordsRun)) {
      tests.push(unchecked)
      continue
    }
    const responses: AdapterResponse[] = []
    for (const request of requestsFor(test)) responses.push(await ask(evaluate, request))
    const crashed = responses.find(r => r.error?.startsWith('adapter failed:') === true)
    const judged = (described: boolean): TestOutcome =>
      crashed === undefined
        ? judgeTest(test, responses, level, described, options.spellings)
        : {
            id: test.id,
            kind: test.kind,
            notation: notationOf(test),
            claims: test.claims,
            level: test.conformanceLevel ?? 1,
            ...(test.expectRejected === true ? { expectRejected: true as const } : {}),
            required: requiredAt(test, level, options.spellings),
            status: 'fail',
            reason: crashed.error ?? 'adapter failed'
          }
    if (!descriptions) {
      tests.push({ ...judged(true), ...profile })
      continue
    }
    // The record alone, for the Records profile; descriptions too, when checked
    const record = judged(false)
    const recordsCheck = {
      status: record.status,
      required: record.required,
      ...(record.reason === undefined ? {} : { reason: record.reason })
    }
    tests.push(
      checked ? { ...judged(true), ...profile, recordsCheck } : { ...unchecked, recordsCheck }
    )
  }
  const claims = claimOutcomes(file.claims, tests)
  return {
    specVersion: file.specVersion,
    level,
    tests,
    claims,
    passed: tests.every(t =>
      t.unchecked === true ? true : t.required ? t.status === 'pass' : t.status !== 'fail'
    )
  }
}

/** A plain-text summary of a claims report. */
export function formatClaimsReport(report: ClaimsReport): string {
  const count = (status: ClaimStatus): number =>
    report.claims.filter(c => c.status === status).length
  const tested = report.claims.filter(c => ['pass', 'fail', 'skip'].includes(c.status)).length
  const required = report.tests.filter(t => t.required).length
  const beyond = count('beyond')
  const lines = [
    `RDN ${report.specVersion} claims at Level ${report.level}: ${count('pass')}/${tested} tested claims pass (${required} of ${report.tests.length} tests required)`,
    `  ${count('fail')} failing, ${count('skip')} skipped, ${count('declaration')} for the implementation to declare, ${count('document')} about the document${beyond > 0 ? `, ${beyond} above Level ${report.level}` : ''}`
  ]
  if (count('unchecked') > 0) {
    lines.push(`  ${count('unchecked')} of a profile the run does not check`)
  }
  const failing = report.tests.filter(t => t.status === 'fail')
  if (failing.length > 0) {
    lines.push('', 'Failing claim tests:')
    failing.forEach(t =>
      lines.push(
        `  #${t.id}${t.required ? '' : ` (Level ${t.level}, beyond the claim: a wrong result)`} [${t.claims.join(' ')}] ${t.notation}: ${t.reason ?? 'failed'}`
      )
    )
  }
  const skipped = report.tests
    .filter(t => t.status === 'skip' && t.required && t.unchecked !== true)
    .map(t => `#${t.id}`)
  if (skipped.length > 0) {
    lines.push('', `Skipped (report "draws" to run them): ${skipped.join(', ')}`)
  }
  const unchecked = (profile: 'records' | 'descriptions' | 'seeded'): number =>
    report.tests.filter(
      t =>
        t.unchecked === true &&
        (profile === 'seeded'
          ? t.seeded === true
          : profile === 'descriptions'
            ? t.descriptions === true
            : t.descriptions !== true && t.records === true)
    ).length
  if (unchecked('records') > 0) {
    lines.push(
      '',
      `Not checked: ${unchecked('records')} Records profile tests (run with --records to check them)`
    )
  }
  if (unchecked('descriptions') > 0) {
    lines.push(
      '',
      `Not checked: ${unchecked('descriptions')} Descriptions profile tests (run with --descriptions to check them)`
    )
  }
  if (unchecked('seeded') > 0) {
    lines.push(
      '',
      `Not checked: ${unchecked('seeded')} Seeded profile tests (run with --seeded to check them)`
    )
  }
  return `${lines.join('\n')}\n`
}
