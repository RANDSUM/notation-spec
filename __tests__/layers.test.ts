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
import { summarize } from '../src/report'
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
