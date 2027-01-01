import { describe, expect, test } from 'bun:test'
import { evaluate } from '../examples/randsum-roller/evaluate'
import { LEVELS } from '../src/levels'
import { recordsProfile } from '../src/report'
import {
  badgeMarkdown,
  formatReport,
  hasDescriptions,
  hasDescriptionsIn,
  hasRecords,
  judge,
  recordDifference,
  requestFor,
  runConformance
} from '../src/runner'
import type { ConformanceFile, ConformanceVector, RollRecordJson } from '../src/types'
import file from '../vectors/v0.15.0.json'
import file1 from '../vectors/v1.0.0.json'

const CONFORMANCE_FILE = file as ConformanceFile
const vector = (id: number): ConformanceVector => {
  const found = CONFORMANCE_FILE.vectors.find(v => v.id === id)
  if (found === undefined) throw new Error(`no vector ${id}`)
  return found
}

// The reference implementation must reach Level 4 (spec Section 11.5) through
// the same protocol any other implementation uses.
describe('@randsum/roller through the reference adapter', () => {
  test.each(CONFORMANCE_FILE.vectors.map(v => [v.id, v.notation, v] as const))(
    'vector %i: %s',
    (_, __, v) => {
      const outcome = judge(v, evaluate(requestFor(v)))
      expect(outcome.reason).toBeUndefined()
      expect(outcome.passed).toBe(true)
    }
  )

  test('reaches Level 4 (Full)', async () => {
    const report = await runConformance(CONFORMANCE_FILE, evaluate)
    expect(report.levels.map(l => l.failing)).toEqual([[], [], [], []])
    expect(report.highestLevel).toBe(4)
    expect(report.records).toBeUndefined()
  })

  test('reaches Level 4 (Full) with Records (Section 10.9.1)', async () => {
    const report = await runConformance(CONFORMANCE_FILE, evaluate, { records: true })
    expect(report.highestLevel).toBe(4)
    expect(report.records?.failing).toEqual([])
    expect(report.records?.passed).toBe(true)
    expect(formatReport(report)).toMatch(/Records profile +pass +130 records/)
  })
})

describe('the Records profile (Section 10.9.1)', () => {
  const withRecord = vector(55)
  const answer = () => evaluate(requestFor(withRecord))

  test('a record is checked only when asked for', () => {
    const { record: _, ...bare } = answer()
    expect(judge(withRecord, bare).passed).toBe(true)
    expect(judge(withRecord, bare).record).toBeUndefined()
    expect(judge(withRecord, bare, { records: true }).record).toEqual({
      passed: false,
      reason: 'expected a record, got none'
    })
    expect(judge(withRecord, answer(), { records: true }).record).toEqual({ passed: true })
  })

  test('a function node is compared by its name, operand and value (RDN 1.0.0)', () => {
    const floor = (file1 as ConformanceFile).vectors.find(v => v.id === 181)?.expectedRecord
    if (floor === undefined || Array.isArray(floor)) throw new Error('vector 181 has no record')
    const want = floor as RollRecordJson
    expect(recordDifference(want, want)).toBeUndefined()
    const renamed = JSON.parse(JSON.stringify(want))
    renamed.expression.name = 'ceil'
    expect(recordDifference(want, renamed)).toContain('expression.name')
    const fraction = JSON.parse(JSON.stringify(want))
    fraction.expression.operand.value = { numerator: 1, denominator: 2 }
    expect(recordDifference(want, fraction)).toContain('expression.operand.value.numerator')
  })

  test('a wrong step fails the record, not the vector', () => {
    const response = JSON.parse(JSON.stringify(answer()))
    response.record.pools[0].steps[2].modifier = 'Reroll Once'
    const outcome = judge(withRecord, response, { records: true })
    expect(outcome.passed).toBe(true)
    expect(outcome.record?.reason).toContain('pools[0].steps[2].modifier')
  })

  test('a malformed results list fails the record, and does not throw', () => {
    const repeat = vector(106)
    const outcome = judge(repeat, { results: [null] } as never, { records: true })
    expect(outcome.passed).toBe(false)
    expect(outcome.record?.passed).toBe(false)
    expect(judge(repeat, { results: {} } as never, { records: true }).record?.passed).toBe(false)
  })

  test('an evaluation with no expected record leaves the others in place', () => {
    const repeat = vector(106)
    const [first, second] = repeat.expectedResults ?? []
    const gap = {
      ...repeat,
      expectedResults: [{ pool: first?.pool ?? [], total: first?.total ?? 0 }, second]
    } as ConformanceVector
    const response = evaluate(requestFor(repeat))
    expect(judge(gap, response, { records: true }).record).toEqual({ passed: true })
  })

  test('hasRecords tells a file with records from one without', () => {
    expect(hasRecords(CONFORMANCE_FILE)).toBe(true)
    const bare = {
      ...CONFORMANCE_FILE,
      vectors: CONFORMANCE_FILE.vectors.map(({ expectedRecord: _, expectedResults, ...v }) => ({
        ...v,
        ...(expectedResults === undefined
          ? {}
          : { expectedResults: expectedResults.map(({ record: __, ...r }) => r) })
      }))
    }
    expect(hasRecords(bare)).toBe(false)
  })

  test('a record from a roll that did not replay the vector cannot pass', () => {
    const outcome = judge(withRecord, { ...answer(), seeded: false }, { records: true })
    expect(outcome.record?.passed).toBe(false)
  })

  test('each evaluation of a repeat is held to its own record', () => {
    const repeat = vector(106)
    const response = JSON.parse(JSON.stringify(evaluate(requestFor(repeat))))
    expect(judge(repeat, response, { records: true }).record?.passed).toBe(true)
    response.results[1].record.pools[0].steps[1].origins = [0, 1, 2]
    expect(judge(repeat, response, { records: true }).record?.reason).toMatch(/^result 2: /)
  })

  test('the profile is claimed only with a level, and fails when a record of that level fails', async () => {
    const report = await runConformance(
      CONFORMANCE_FILE,
      request => {
        const { record, ...response } = evaluate(request)
        return request.id === 55 ? response : { ...response, ...(record ? { record } : {}) }
      },
      { records: true }
    )
    expect(report.highestLevel).toBe(4)
    expect(report.records?.failing).toEqual([55])
    // Vector 55 is a Level 2 vector, so the profile still holds at Level 1
    expect(vector(55).conformanceLevel).toBe(2)
    expect(report.records?.level).toBe(1)
    expect(formatReport(report)).toMatch(/Records profile +FAIL +1 of 130 failing/)
    expect(recordsProfile(file as ConformanceFile, report, undefined, 1, true).problems).toEqual([])
    expect(recordsProfile(file as ConformanceFile, report, undefined, 2, true).problems).toEqual([
      '1 records do not match: #55'
    ])
    expect(formatReport(report)).toContain('#55 4d6!R{1}: expected a record, got none')
  })
})

describe('the Descriptions profile (Section 10.9.2)', () => {
  const withRecord = vector(55)
  const answer = () => JSON.parse(JSON.stringify(evaluate(requestFor(withRecord))))

  test('reaches Level 4 (Full) with Records and Descriptions', async () => {
    const report = await runConformance(CONFORMANCE_FILE, evaluate, { descriptions: true })
    expect(report.records?.passed).toBe(true)
    expect(report.descriptions?.failing).toEqual([])
    expect(report.descriptions?.passed).toBe(true)
    expect(formatReport(report)).toMatch(/Descriptions profile +pass +130 records/)
    expect(hasDescriptionsIn(CONFORMANCE_FILE)).toBe(true)
  })

  test('a description is checked only when asked for, and fails only the Descriptions profile', () => {
    const response = answer()
    response.record.pools[0].steps[1].description = 'Reroll some dice'
    expect(judge(withRecord, response, { records: true }).description).toBeUndefined()
    const outcome = judge(withRecord, response, { descriptions: true })
    expect(outcome.passed).toBe(true)
    expect(outcome.record).toEqual({ passed: true })
    expect(outcome.description?.passed).toBe(false)
    expect(outcome.description?.reason).toMatch(/pools\[0\]\.steps\[1\]\.description/)
  })

  test('a record without descriptions fails the profile', () => {
    const response = answer()
    for (const step of response.record.pools[0].steps) delete step.description
    expect(judge(withRecord, response, { descriptions: true }).description?.passed).toBe(false)
  })

  test('every step of every expected record has a description (Section 11.3)', () => {
    const records = CONFORMANCE_FILE.vectors.flatMap(v => [
      ...(v.expectedRecord === undefined ? [] : [v.expectedRecord]),
      ...(v.expectedResults ?? []).flatMap(r => (r.record === undefined ? [] : [r.record]))
    ])
    const steps = (record: RollRecordJson) => record.pools.flatMap(pool => pool.steps)
    expect(records.length).toBeGreaterThan(0)
    expect(records.every(hasDescriptions)).toBe(true)
    expect(records.flatMap(steps).filter(step => step.description === undefined)).toEqual([])
  })
})

describe('requestFor', () => {
  test('sends the notation and rolls, never the expectations', () => {
    const request = requestFor(vector(56))
    expect(Object.keys(request).sort()).toEqual(['explodeRolls', 'id', 'notation', 'seedRolls'])
  })

  test('an error vector sends only its notation', () => {
    expect(requestFor(vector(28))).toEqual({ id: 28, notation: '4d' })
  })
})

describe('judge', () => {
  test('an error vector passes on any error and fails on a result', () => {
    expect(judge(vector(28), { error: 'nope' }).passed).toBe(true)
    expect(judge(vector(28), { pool: [1], total: 1 }).passed).toBe(false)
  })

  test('an error is a message on its own', () => {
    expect(judge(vector(28), { error: '' }).reason).toContain('empty')
    expect(judge(vector(28), { error: 'nope', pool: [1, 2], total: 3 }).reason).toContain('alone')
  })

  test('string faces have no total, seeded or not', () => {
    expect(judge(vector(31), { pool: ['ice', 'fire'], total: null, seeded: false }).passed).toBe(
      true
    )
    expect(judge(vector(31), { pool: ['ice', 'fire'], total: 5, seeded: false }).reason).toContain(
      'no total'
    )
  })

  test('several pools answer as one pool, in notation order', () => {
    const multi = CONFORMANCE_FILE.vectors.find(v => v.notation === '1d20-1d6+3')
    if (multi === undefined) throw new Error('the multi-pool vector is missing')
    expect(judge(multi, { pool: [10, 1], total: 12 }).passed).toBe(true)
    expect(judge(multi, { pool: [10], total: 12 }).passed).toBe(false)
  })

  test('a repeated notation answers with every evaluation, each held to its own pool and total', () => {
    const repeated = vector(106)
    const results = [
      { pool: [6, 3, 2], total: 11 },
      { pool: [4, 4, 5], total: 13 }
    ]
    expect(judge(repeated, { results }).passed).toBe(true)
    expect(judge(repeated, { pool: [6, 3, 2, 4, 4, 5], total: 24 }).reason).toContain('"results"')
    expect(judge(repeated, { results: results.slice(0, 1) }).reason).toContain('2 results')
    expect(
      judge(repeated, { results: [results[0] ?? {}, { pool: [4, 4, 5], total: 24 }] }).reason
    ).toContain('result 2: expected total 13')
    expect(judge(vector(28), { error: 'nope', results }).reason).toContain('alone')
  })

  test('a result vector fails on an error, a wrong pool or a wrong total', () => {
    expect(judge(vector(3), { pool: [3, 5, 2], total: 10 }).passed).toBe(true)
    expect(judge(vector(3), { error: 'nope' }).passed).toBe(false)
    expect(judge(vector(3), { pool: [5, 3, 2], total: 10 }).reason).toContain('expected pool')
    expect(judge(vector(3), { pool: [3, 5, 2], total: 11 }).reason).toContain('expected total')
  })

  test('a pool with the right dice in the wrong order fails, and says so', () => {
    const outcome = judge(vector(3), { pool: [5, 3, 2], total: 10 })
    expect(outcome.passed).toBe(false)
    expect(outcome.reason).toContain('the same dice in a different order')
    expect(judge(vector(3), { pool: [5, 3, 1], total: 9 }).reason).not.toContain('different order')
  })

  test('an unseeded result is held to the vector’s unseeded checks', () => {
    expect(judge(vector(33), { pool: [2, 5, 3], total: 10, seeded: false })).toMatchObject({
      passed: true,
      unseeded: true
    })
    expect(judge(vector(33), { pool: [2, 2, 3], total: 7, seeded: false }).reason).toContain(
      'distinct'
    )
    expect(judge(vector(33), { pool: [2, 5, 3], total: 9, seeded: false }).reason).toContain('sum')
    expect(judge(vector(31), { pool: ['ice', 'mud'], seeded: false }).reason).toContain('mud')
  })

  test('seeded: false does not relax a vector without unseeded checks', () => {
    expect(judge(vector(3), { pool: [1, 1, 1], total: 3, seeded: false }).passed).toBe(false)
  })
})

describe('runConformance', () => {
  test('a level needs its own vectors, every lower level and every error case', async () => {
    const report = await runConformance(CONFORMANCE_FILE, () => ({ error: 'unsupported' }))
    expect(report.highestLevel).toBe(0)
    expect(report.levels[0]?.failing).toEqual(CONFORMANCE_FILE.conformanceLevels.level1_core)
  })

  test('a throwing adapter fails the vector, even an error vector', async () => {
    const report = await runConformance(CONFORMANCE_FILE, () => {
      throw new Error('crashed')
    })
    expect(report.outcomes.every(o => !o.passed)).toBe(true)
    expect(report.outcomes[0]?.reason).toContain('crashed')
  })

  test('Level 2 without Level 1 claims nothing', async () => {
    const report = await runConformance(CONFORMANCE_FILE, request =>
      request.id === 1 ? { pool: [0], total: 0 } : evaluate(request)
    )
    expect(report.highestLevel).toBe(0)
    expect(formatReport(report)).toContain('No level reached')
  })
})

describe('badges', () => {
  test('match the badges /spec/conformance/ serves', () => {
    expect(badgeMarkdown('0.9.0', 2)).toBe(
      '[![RDN 0.9.0 Level 2: VTT Baseline](https://notation.randsum.dev/badges/v0.9.0/level-2.svg)](https://notation.randsum.dev/v/0.9.0/#10-conformance-levels)'
    )
    expect(LEVELS.map(l => l.name)).toEqual(['Core', 'VTT Baseline', 'Extended', 'Full'])
  })
})
