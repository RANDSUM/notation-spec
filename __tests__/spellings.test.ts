/**
 * Spelling profiles (RDN Conformance 1.0.0 Section C3.4): a vector or claim test
 * that uses another tool's spelling is required only of an implementation that
 * claims its profile, and a spelling an implementation does accept must still
 * behave as Table 9 says.
 */
import { describe, expect, test } from 'bun:test'
import { judgeTest, requiredAt } from '../src/claims'
import { levelsOf, requiredIds } from '../src/levels'
import { type Evaluate, runConformance } from '../src/runner'
import type { ClaimsFile, ConformanceFile, ConformanceVector } from '../src/types'
import claimsJson from '../claims/v1.0.0.json'
import vectorsJson from '../vectors/v1.0.0.json'

const FILE = vectorsJson as ConformanceFile
const CLAIMS = claimsJson as unknown as ClaimsFile
const spelled = FILE.vectors.filter(v => v.profiles !== undefined)

/** The vectors' own answers, with `change` applied to each one first. */
const oracle =
  (change: (v: ConformanceVector) => 'reject' | 'wrong' | 'right'): Evaluate =>
  request => {
    const v = FILE.vectors.find(x => x.id === request.id)
    if (v === undefined || v.expectedError === true) return { id: request.id, error: 'invalid' }
    const how = change(v)
    if (how === 'reject') return { id: request.id, error: 'not supported' }
    if (v.expectedResults !== undefined) return { id: request.id, results: v.expectedResults }
    const total =
      typeof v.expectedTotal === 'number' && how === 'wrong' ? v.expectedTotal + 1 : v.expectedTotal
    return {
      id: request.id,
      pool: v.expectedPool ?? [],
      total: total ?? null,
      ...(v.unseeded === undefined ? {} : { seeded: true })
    }
  }

describe('spelling profiles', () => {
  test('the 1.0.0 vectors tag spellings with profiles, and no level lists them', () => {
    expect(spelled.length).toBeGreaterThan(5)
    const levels = levelsOf(FILE.vectors)
    spelled.forEach(v => expect(levels.level4_full).not.toContain(v.id))
    expect(requiredIds(FILE, 4, ['foundry']).length).toBeGreaterThan(levels.level4_full.length)
  })

  test('an implementation that rejects every spelling still reaches Level 4 without a profile', async () => {
    const report = await runConformance(
      FILE,
      oracle(v => (v.profiles === undefined ? 'right' : 'reject'))
    )
    expect(report.highestLevel).toBe(4)
  })

  test('claiming a profile requires its vectors', async () => {
    const rejects = oracle(v => (v.profiles?.includes('foundry') === true ? 'reject' : 'right'))
    const report = await runConformance(FILE, rejects, { spellings: ['foundry'] })
    expect(report.highestLevel).toBeLessThan(4)
    const other = await runConformance(FILE, rejects, { spellings: ['roll20'] })
    const foundryOnly = spelled.every(
      v => v.profiles?.includes('foundry') !== true || v.profiles.includes('roll20') !== true
    )
    if (foundryOnly) expect(other.highestLevel).toBe(4)
  })

  test('a spelling that is accepted but wrong fails, claimed or not', async () => {
    const report = await runConformance(
      FILE,
      oracle(v => (v.profiles === undefined ? 'right' : 'wrong'))
    )
    expect(report.highestLevel).toBe(0)
  })

  test('a claim test of a spelling is required only with its profile', () => {
    const t = CLAIMS.tests.find(x => x.profiles !== undefined && x.kind !== 'reject')
    if (t === undefined) throw new Error('no claim test with a spelling')
    expect(requiredAt(t, 4)).toBe(false)
    expect(requiredAt(t, 4, t.profiles)).toBe(true)
    const rejected = judgeTest(t, [{ id: t.id, error: 'not supported' }], 4)
    expect(rejected.status).toBe('unsupported')
  })
})
