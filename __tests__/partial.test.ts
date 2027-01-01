/**
 * Partial conformance (Section 10.6): an implementation that conforms at no level
 * still learns which features it supports. Each feature is judged on the vectors
 * and claim tests that use it with nothing but Level 1 arithmetic on standard dice
 * beside it, so a failure is the feature's own.
 */
import { describe, expect, test } from 'bun:test'
import { evaluate } from '../examples/randsum-roller/evaluate'
import { LEXER_1_0, lex } from '../src/lex'
import { runClaims } from '../src/claims'
import { formatSummary, summarize } from '../src/report'
import { type Evaluate, runConformance } from '../src/runner'
import type { ClaimsFile, ConformanceFile } from '../src/types'
import claimsJson from '../claims/v0.15.0.json'
import vectorsJson from '../vectors/v0.15.0.json'
import vectors1 from '../vectors/v1.0.0.json'

const VECTORS = vectorsJson as ConformanceFile
const CLAIMS = claimsJson as ClaimsFile

/** The reference roller, refusing every notation that uses a feature outside `keep`. */
const only =
  (keep: readonly string[]): Evaluate =>
  request => {
    const tokens = lex(request.notation)
    const outside =
      typeof tokens === 'number' ||
      tokens.some(t => t.feature !== undefined && !keep.includes(t.feature))
    return outside ? { id: request.id, error: 'not supported' } : evaluate(request)
  }

/** The reference roller, adding one to every total that uses Modulo. */
const wrongModulo: Evaluate = request => {
  const answer = evaluate(request)
  return request.notation.includes('%') && 'total' in answer && typeof answer.total === 'number'
    ? { ...answer, total: answer.total + 1 }
    : answer
}

describe('partial conformance', () => {
  test('lists the features an implementation below Level 1 fully supports', async () => {
    const roller = only(['Standard', 'Plus', 'Minus', 'Multiply', 'Integer Divide', 'Modulo'])
    const report = await runConformance(VECTORS, roller)
    const claims = await runClaims(CLAIMS, roller, 1)
    const summary = summarize(VECTORS, report, CLAIMS, claims, 1)
    expect(summary.conformant).toBe(false)
    const supported = summary.features.filter(f => f.supported).map(f => f.feature)
    expect(supported).toEqual(
      expect.arrayContaining(['Plus', 'Minus', 'Multiply', 'Integer Divide', 'Modulo'])
    )
    expect(supported).not.toContain('Drop')
    const drop = summary.features.find(f => f.feature === 'Drop')
    expect(drop).toMatchObject({ supported: false, passed: 0, wrong: 0 })
    expect(drop?.rejected).toBeGreaterThan(0)
    expect(summary.partial).toBe(
      `RDN ${VECTORS.specVersion} partially conformant: ${supported.join(', ')}`
    )
    const text = formatSummary(summary)
    expect(text).toContain(`${summary.partial}.`)
    expect(text).toMatch(/Drop\s+1\s+0\/\d+\s+\d+ rejected/)
  }, 60_000)

  test('a feature that gives a wrong result is not supported, and the count says so', async () => {
    const report = await runConformance(VECTORS, wrongModulo)
    const claims = await runClaims(CLAIMS, wrongModulo, 1)
    const summary = summarize(VECTORS, report, CLAIMS, claims, 1)
    const modulo = summary.features.find(f => f.feature === 'Modulo')
    expect(modulo?.supported).toBe(false)
    expect(modulo?.wrong).toBeGreaterThan(0)
    expect(summary.features.find(f => f.feature === 'Keep')?.supported).toBe(true)
  }, 60_000)

  test('a conformant implementation makes no partial claim', async () => {
    const report = await runConformance(VECTORS, evaluate)
    const claims = await runClaims(CLAIMS, evaluate, 4)
    const summary = summarize(VECTORS, report, CLAIMS, claims, 4)
    expect(summary.conformant).toBe(true)
    expect(summary.partial).toBeUndefined()
    expect(summary.features.every(f => f.supported)).toBe(true)
  }, 60_000)

  test('RDN 1.0.0 vectors are judged by the 1.0.0 lexicon', async () => {
    const file = vectors1 as ConformanceFile
    // The vectors' own answers, refusing every notation that uses Keep.
    const oracle: Evaluate = request => {
      const v = file.vectors.find(x => x.id === request.id)
      const tokens = LEXER_1_0.lex(request.notation)
      if (v === undefined || v.expectedError === true) return { id: request.id, error: 'invalid' }
      if (typeof tokens === 'number' || tokens.some(t => t.feature === 'Keep'))
        return { id: request.id, error: 'not supported' }
      return v.expectedResults === undefined
        ? { id: request.id, pool: v.expectedPool ?? [], total: v.expectedTotal ?? null }
        : { id: request.id, results: v.expectedResults }
    }
    const summary = summarize(file, await runConformance(file, oracle), undefined, undefined, 4)
    expect(summary.highestLevel).toBe(0)
    expect(summary.features.find(f => f.feature === 'Keep')?.supported).toBe(false)
    expect(summary.features.find(f => f.feature === 'Drop')?.supported).toBe(true)
    expect(summary.partial).toMatch(/^RDN 1\.0\.0 partially conformant: .*Drop/)
  }, 60_000)
})
