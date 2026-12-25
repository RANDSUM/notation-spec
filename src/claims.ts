import {
  type AdapterResponse,
  type Evaluate,
  hasDescriptions,
  recordDifference,
  type VectorRequest
} from './runner'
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
    return `expected pool ${show(test.expectPool)}, got ${show(pool)}`
  }
  if (test.expectPoolSize !== undefined && pool.length !== test.expectPoolSize) {
    return `expected ${test.expectPoolSize} dice, got ${show(pool)}`
  }
  const total = response.total ?? null
  if (test.expectTotal !== undefined && total !== test.expectTotal) {
    return `expected total ${show(test.expectTotal)}, got ${show(total)}`
  }
  return undefined
}

/** The comparable part of an answer, for `same` tests. */
function answerOf(response: AdapterResponse): string {
  if (typeof response.error === 'string') return 'an error'
  if (response.results !== undefined) return `results ${show(response.results)}`
  return `pool ${show(response.pool)} total ${show(response.total ?? null)}`
}

/** Whether `level` requires `test`: rejections at every level, the rest from their own. */
export function requiredAt(test: ClaimTest, level: number): boolean {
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
  described = true
): TestOutcome {
  const required = requiredAt(test, level)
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
    // A Descriptions test expects a record, so it is a Records test as well
    const profile = {
      ...(records ? { records: true as const } : {}),
      ...(descriptions ? { descriptions: true as const } : {})
    }
    const checked = descriptions ? options.descriptions === true : !records || recordsRun
    const unchecked = {
      id: test.id,
      kind: test.kind,
      notation: notationOf(test),
      claims: test.claims,
      level: test.conformanceLevel ?? 1,
      required: false,
      status: 'skip' as const,
      reason: descriptions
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
        ? judgeTest(test, responses, level, described)
        : {
            id: test.id,
            kind: test.kind,
            notation: notationOf(test),
            claims: test.claims,
            level: test.conformanceLevel ?? 1,
            ...(test.expectRejected === true ? { expectRejected: true as const } : {}),
            required: requiredAt(test, level),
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
  const unchecked = (profile: 'records' | 'descriptions'): number =>
    report.tests.filter(
      t =>
        t.unchecked === true &&
        (profile === 'descriptions'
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
  return `${lines.join('\n')}\n`
}
