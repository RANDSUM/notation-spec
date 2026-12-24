/**
 * The conformance layers hold together: an implementation that supports exactly
 * the features of Levels 1 to N (here the reference roller, refusing every
 * notation the lexicon puts above N) reaches Level N on the vectors, passes every
 * claim test Level N requires, and is conformant at Level N and at no higher one.
 * So no Level N vector or claim test leans on a feature of a higher level.
 */
import { describe, expect, test } from 'bun:test'
import { evaluate } from '../examples/randsum-roller/evaluate'
import { levelOf } from '../scripts/lex'
import { runClaims } from '../src/claims'
import { formatSummary, summarize } from '../src/report'
import { type Evaluate, runConformance } from '../src/runner'
import type { ClaimsFile, ConformanceFile } from '../src/types'
import claimsJson from '../claims/v0.11.0.json'
import vectorsJson from '../vectors/v0.11.0.json'

const VECTORS = vectorsJson as ConformanceFile
const CLAIMS = claimsJson as ClaimsFile

/** The reference roller, supporting only the features of Levels 1 to `level`. */
const upTo =
  (level: number): Evaluate =>
  request => {
    const needs = levelOf(request.notation)
    return needs !== undefined && needs > level
      ? { id: request.id, error: `Level ${needs} feature not supported` }
      : evaluate(request)
  }

describe.each([1, 2, 3, 4])('an implementation of exactly Level %i', level => {
  test('reaches that level on the vectors, passes the claim tests it requires, and conforms there alone', async () => {
    const report = await runConformance(VECTORS, upTo(level))
    expect(report.highestLevel).toBe(level)
    const claims = await runClaims(CLAIMS, upTo(level), level)
    const failing = claims.tests
      .filter(t => t.status === 'fail' || (t.required && t.status !== 'pass'))
      .map(t => `#${t.id} ${t.notation}: ${t.reason}`)
    expect(failing).toEqual([])
    expect(claims.passed).toBe(true)
    const summary = summarize(VECTORS, report, CLAIMS, claims, level)
    expect(summary.problems).toEqual([])
    expect(summary.conformant).toBe(true)
    if (level < 4) {
      const above = await runClaims(CLAIMS, upTo(level), level + 1)
      expect(summarize(VECTORS, report, CLAIMS, above, level + 1).conformant).toBe(false)
    }
  }, 60_000)
})

describe('profiles in the conformance report', () => {
  const profile = (name: string, claimed: boolean, problems: readonly string[] = []) => ({
    name,
    claimed,
    vectors: { total: 10, passed: problems.length === 0 ? 10 : 9 },
    tests: { total: 4, passed: 4 },
    problems
  })

  test('claimed profiles that hold join the claim; one that fails fails it; unclaimed ones only report', async () => {
    const report = await runConformance(VECTORS, upTo(2))
    const claims = await runClaims(CLAIMS, upTo(2), 2)
    const held = summarize(VECTORS, report, CLAIMS, claims, 2, [
      profile('Records', true),
      profile('Descriptions', true),
      profile('Other', false, ['vector 1 differs'])
    ])
    expect(held.conformant).toBe(true)
    expect(held.claim).toBe(
      'RDN 0.11.0 Level 2 (VTT Baseline) conformant, with Records and Descriptions'
    )
    const text = formatSummary(held)
    expect(text).toStartWith(
      'Conformance report: RDN 0.11.0 Level 2 (VTT Baseline), with Records and Descriptions'
    )
    expect(text).toMatch(/Records\s+claimed\s+10\/10\s+4\/4/)
    expect(text).toMatch(/Other\s+optional\s+9\/10/)
    const failed = summarize(VECTORS, report, CLAIMS, claims, 2, [
      profile('Records', true, ['vector 1 differs'])
    ])
    expect(failed.conformant).toBe(false)
    expect(failed.problems).toEqual(['Records: vector 1 differs'])
    expect(formatSummary(summarize(VECTORS, report, CLAIMS, claims, 2))).toContain(
      'Profiles: RDN 0.11.0 defines none.'
    )
  })
})
