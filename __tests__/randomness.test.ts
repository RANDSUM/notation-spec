/**
 * The randomness claim tests (spec Sections 10.9.3 and 11.3.3): the chi-squared
 * test they rest on, and how a `distribution` or `seeded` test judges an
 * implementation's random source, including sources that fail it.
 */
import { describe, expect, test } from 'bun:test'
import { judgeTest, requestsFor, runClaims } from '../src/claims'
import { chiSquared, chiSquaredTails, MIN_EXPECTED, SIGNIFICANCE } from '../src/stats'
import type { AdapterResponse, VectorRequest } from '../src/runner'
import type { ClaimTest, ClaimsFile } from '../src/types'
import file from '../claims/v0.15.0.json'

const CLAIMS = file as ClaimsFile

/** A small seeded generator for the tests' own sources (SplitMix32). */
function random(seed: number): () => number {
  const state = { s: seed >>> 0 }
  return () => {
    state.s = (state.s + 0x9e3779b9) >>> 0
    const a = Math.imul(state.s ^ (state.s >>> 16), 0x21f0aaad)
    const b = Math.imul(a ^ (a >>> 15), 0x735a2d97)
    return ((b ^ (b >>> 15)) >>> 0) / 2 ** 32
  }
}

const dice = (n: number, faces: readonly number[], next: () => number): number[] =>
  Array.from({ length: n }, () => faces[Math.floor(next() * faces.length)] ?? 0)

const D6 = [1, 2, 3, 4, 5, 6]
const faces = (overrides: Partial<ClaimTest> = {}): ClaimTest => ({
  id: 30001,
  claims: ['4.1#6'],
  kind: 'distribution',
  notation: '10000d6',
  samples: 2,
  tally: 'faces',
  expectFaces: D6,
  ...overrides
})
const pooled = (pools: readonly (readonly number[])[]): AdapterResponse[] =>
  pools.map(pool => ({ pool, total: pool.reduce((a, b) => a + b, 0) }))

describe('chi-squared tails', () => {
  test('match published critical values', () => {
    // 95th percentiles: df 1 3.8415, df 5 11.0705, df 35 49.8018; 99.9th of df 99 148.23
    expect(chiSquaredTails(3.8415, 1).upper).toBeCloseTo(0.05, 5)
    expect(chiSquaredTails(11.0705, 5).upper).toBeCloseTo(0.05, 5)
    expect(chiSquaredTails(49.8018, 35).upper).toBeCloseTo(0.05, 5)
    expect(chiSquaredTails(148.23, 99).upper).toBeCloseTo(0.001, 5)
    // 1st percentile of df 5 is 0.554
    expect(chiSquaredTails(0.554, 5).lower).toBeCloseTo(0.01, 4)
  })

  test('the two tails add to 1, and a statistic of 0 is all lower tail', () => {
    for (const [x, df] of [
      [2, 3],
      [30, 10],
      [400, 300]
    ] as const) {
      const { upper, lower } = chiSquaredTails(x, df)
      expect(upper + lower).toBeCloseTo(1, 12)
    }
    expect(chiSquaredTails(0, 5)).toEqual({ upper: 1, lower: 0 })
  })

  test('counts that match exactly give a statistic of 0', () => {
    expect(chiSquared([10, 10, 10], [10, 10, 10]).statistic).toBe(0)
  })
})

describe('a distribution test', () => {
  test('rolls `samples` times from the unseeded random source', () => {
    expect(requestsFor(faces())).toEqual([
      { id: 30001, notation: '10000d6', random: true },
      { id: 30001, notation: '10000d6', random: true }
    ])
  })

  test('with `seeds`, rolls once with each seed from 1', () => {
    const { samples: _, ...once } = faces()
    const requests = requestsFor({ ...once, seeds: 3 })
    expect(requests.map(r => r.seed)).toEqual([1, 2, 3])
  })

  test('passes a fair source', () => {
    const next = random(1)
    const outcome = judgeTest(faces(), pooled([dice(10000, D6, next), dice(10000, D6, next)]))
    expect(outcome.status).toBe('pass')
  })

  test('fails a source that favors the low faces, as `r mod S` on a small range does', () => {
    // Six faces from a range of 8: faces 1 and 2 come up twice as often
    const next = random(2)
    const biased = (): number[] =>
      Array.from({ length: 10000 }, () => (Math.floor(next() * 8) % 6) + 1)
    const outcome = judgeTest(faces(), pooled([biased(), biased()]))
    expect(outcome.status).toBe('fail')
    expect(outcome.reason).toMatch(/too far from the expected counts/)
  })

  test('fails a source that cycles through the faces, as too even to be random', () => {
    const cycle = Array.from({ length: 10000 }, (_, i) => (i % 6) + 1)
    const outcome = judgeTest(faces(), pooled([cycle, cycle]))
    expect(outcome.status).toBe('fail')
    expect(outcome.reason).toMatch(/too close to the expected counts/)
  })

  test('passes a coin that splits exactly evenly, which a fair coin does about one run in a hundred', () => {
    const even = Array.from({ length: 1000 }, (_, i) => i % 2)
    const coin = faces({ notation: '1000dc', samples: 6, expectFaces: [0, 1] })
    expect(judgeTest(coin, pooled(Array.from({ length: 6 }, () => even))).status).toBe('pass')
  })

  test('a pairs tally fails dice that depend on the die before them', () => {
    // Each die repeats the last one half the time: every face is still uniform
    const next = random(3)
    const sticky = (): number[] => {
      const out: number[] = []
      for (const _ of Array.from({ length: 10000 })) {
        const last = out.at(-1)
        out.push(last !== undefined && next() < 0.5 ? last : (dice(1, D6, next)[0] ?? 1))
      }
      return out
    }
    const pools = [sticky(), sticky()]
    expect(judgeTest(faces(), pooled(pools)).status).toBe('pass')
    const outcome = judgeTest(faces({ tally: 'pairs' }), pooled(pools))
    expect(outcome.status).toBe('fail')
  })

  test('weights the faces by `expectWeights`', () => {
    const next = random(4)
    const pool = Array.from({ length: 9000 }, () => (next() < 2 / 3 ? 1 : 2))
    const test12 = faces({ notation: '9000d{1,1,2}', samples: 1, expectFaces: [1, 2] })
    expect(judgeTest({ ...test12, expectWeights: [2, 1] }, pooled([pool])).status).toBe('pass')
    expect(judgeTest(test12, pooled([pool])).status).toBe('fail')
  })

  test('a passes tally fails a biased shuffle, and a pass that repeats a value', () => {
    const passes = (shuffle: () => number[]): number[] =>
      Array.from({ length: 3333 }, shuffle).flat()
    const next = random(5)
    // The naive swap-with-any shuffle makes some orderings of [1..3] likelier
    const naive = (): number[] => {
      const a = [1, 2, 3]
      for (const i of [0, 1, 2]) {
        const j = Math.floor(next() * 3)
        const t = a[i] ?? 0
        a[i] = a[j] ?? 0
        a[j] = t
      }
      return a
    }
    const fisherYates = (): number[] => {
      const a = [1, 2, 3]
      for (const i of [2, 1]) {
        const j = Math.floor(next() * (i + 1))
        const t = a[i] ?? 0
        a[i] = a[j] ?? 0
        a[j] = t
      }
      return a
    }
    const draw = faces({
      notation: '9999DD3',
      tally: 'passes',
      passSize: 3,
      expectFaces: [1, 2, 3]
    })
    expect(judgeTest(draw, pooled([passes(fisherYates), passes(fisherYates)])).status).toBe('pass')
    const biased = judgeTest(draw, pooled([passes(naive), passes(naive)]))
    expect(biased.status).toBe('fail')
    const repeated = judgeTest(draw, pooled([[1, 1, 2, ...passes(fisherYates).slice(3)]]))
    expect(repeated.reason).toMatch(/a pass repeats a value/)
  })

  test('fails a value that is not a face, and an error', () => {
    expect(judgeTest(faces(), pooled([[7]])).reason).toMatch(/7 is not one of the faces/)
    expect(judgeTest(faces(), [{ error: 'no' }]).reason).toMatch(/got error: no/)
  })

  test('fails a run too small to judge', () => {
    expect(judgeTest(faces(), pooled([[1, 2, 3, 4, 5, 6]])).reason).toMatch(/too few/)
  })

  test("reads a repeat's evaluations one after another", () => {
    const next = random(6)
    const results = [
      { pool: dice(10000, D6, next), total: 0 },
      { pool: dice(10000, D6, next), total: 0 }
    ]
    expect(judgeTest(faces({ samples: 1 }), [{ results }]).status).toBe('pass')
  })
})

describe('a seeded test', () => {
  const seeded: ClaimTest = {
    id: 30101,
    claims: ['10.9.3#6'],
    kind: 'seeded',
    notation: '10d20',
    seeds: 4
  }
  const rollFor = (seed: number): AdapterResponse => {
    const pool = dice(
      10,
      [...Array(20).keys()].map(i => i + 1),
      random(seed)
    )
    return { pool, total: pool.reduce((a, b) => a + b, 0) }
  }

  test('rolls seeds 1 to N, then seed 1 again', () => {
    expect(requestsFor(seeded).map(r => r.seed)).toEqual([1, 2, 3, 4, 1])
    expect(requestsFor(seeded).every(r => r.random === true)).toBe(true)
  })

  test('passes an implementation that rolls from the seed', () => {
    const responses = requestsFor(seeded).map(r => rollFor(r.seed ?? 0))
    expect(judgeTest(seeded, responses).status).toBe('pass')
  })

  test('fails one whose seed 1 rolls differently the second time', () => {
    const responses = requestsFor(seeded).map((r, i) => rollFor((r.seed ?? 0) + i * 100))
    expect(judgeTest(seeded, responses).reason).toMatch(/seed 1 gave .*, and after 3 other seeds/)
  })

  test('fails one that gives two seeds the same roll', () => {
    const responses = requestsFor(seeded).map(r => rollFor(r.seed === 3 ? 2 : (r.seed ?? 0)))
    expect(judgeTest(seeded, responses).reason).toMatch(/seeds 2 and 3 gave the same result/)
  })
})

describe('the claims file', () => {
  const distribution = CLAIMS.tests.filter(t => t.kind === 'distribution')

  test('has distribution tests for each die type, and the Seeded profile', () => {
    expect(distribution.length).toBeGreaterThanOrEqual(10)
    expect(CLAIMS.tests.some(t => t.kind === 'seeded')).toBe(true)
  })

  test.each(distribution.map(t => [t.id, t] as const))(
    'distribution test %i expects every outcome at least MIN_EXPECTED times',
    (_, t) => {
      const outcomes = { faces: 1, pairs: 2, passes: t.passSize ?? 1 }[t.tally ?? 'faces']
      const quantity = Number(/^(\d+)/.exec(t.notation ?? '')?.[1] ?? '1')
      const dice = quantity * (t.seeds ?? t.samples ?? 1)
      const weights = t.expectWeights ?? (t.expectFaces ?? []).map(() => 1)
      const total = weights.reduce((a, b) => a + b, 0)
      const rarest = Math.min(...weights) / total
      const categories =
        t.tally === 'passes'
          ? 1 /
            [...Array(t.passSize ?? 1).keys()].reduce(
              (p, i) => p * ((t.expectFaces?.length ?? 0) - i),
              1
            )
          : t.tally === 'pairs'
            ? rarest ** 2
            : rarest
      expect(Math.floor(dice / outcomes) * categories).toBeGreaterThanOrEqual(MIN_EXPECTED)
      expect(t.expectFaces).toBeDefined()
    }
  )

  test('asks for no more than 1000 dice at a time (Section 9.4)', () => {
    for (const t of distribution) {
      expect(Number(/^(\d+)/.exec(t.notation ?? '')?.[1] ?? '1')).toBeLessThanOrEqual(1000)
    }
  })

  test('a correct source fails a run of every distribution test about this rarely', () => {
    // Two tails per test, each SIGNIFICANCE
    expect(distribution.length * 2 * SIGNIFICANCE).toBeLessThan(1e-4)
  })

  test('without --seeded the Seeded tests are reported, not run', async () => {
    const asked: VectorRequest[] = []
    const seededOnly: ClaimsFile = {
      ...CLAIMS,
      tests: CLAIMS.tests.filter(t => t.kind === 'seeded')
    }
    const report = await runClaims(seededOnly, request => {
      asked.push(request)
      return { error: 'unreachable' }
    })
    expect(asked).toEqual([])
    expect(report.tests.every(t => t.unchecked === true && t.seeded === true)).toBe(true)
    expect(report.passed).toBe(true)
  })
})
