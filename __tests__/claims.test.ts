/**
 * The claims file: every claim of the spec text, how it is checked, and the
 * claim tests that check any implementation through the adapter protocol. These
 * tests hold the file to the spec text and to its schema, and run every claim
 * test through the reference adapter for @randsum/roller.
 */
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { evaluate } from '../examples/randsum-roller/evaluate'
import {
  claimOutcomes,
  isRecordsTest,
  judgeTest,
  requestsFor,
  requiredAt,
  runClaims
} from '../src/claims'
import { levelOf, testLevel } from '../src/lex'
import type { ClaimTest, ClaimsFile } from '../src/types'
import schema from '../schema/claims.schema.json'
import { extractClaims } from '../scripts/claims-extract'
import file from '../claims/v1.0.0.json'
import previous from '../claims/v0.15.0.json'

const CLAIMS = file as ClaimsFile
const SYNC = 'bun scripts/claims-sync.ts'
const sectionOfId = (id: string): string => id.slice(0, id.lastIndexOf('#'))
const ids = new Set(CLAIMS.claims.map(c => c.id))
const cited = new Set(CLAIMS.tests.flatMap(t => t.claims))

// RDN 0.15.0's claims file stays in the package, held to its own text. The
// 1.0.0 file, whose claims span the core and RDN Conformance, is held to them
// in ./rdn-1.0.test.ts; the rest of this file runs it through the reference adapter.
describe('claims/v0.15.0.json lists every claim of its spec', () => {
  const OLD = previous as ClaimsFile
  const oldIds = new Set(OLD.claims.map(c => c.id))

  test('the claims are the spec text, in order', () => {
    const spec = readFileSync(join(import.meta.dir, '..', String(OLD.spec)), 'utf8')
    const fromSpec = extractClaims(spec).map(c => `${c.section}  ${c.text}`)
    const fromFile = OLD.claims.map(c => `${sectionOfId(c.id)}  ${c.text}`)
    expect(fromFile, `The spec text changed: run ${SYNC}`).toEqual(fromSpec)
  })

  test('it is the spec version the vectors are', () => {
    expect(OLD.spec).toBe(`spec/v${OLD.specVersion}.md`)
  })

  test('claim ids are unique, and none reuses a retired id', () => {
    expect(oldIds.size).toBe(OLD.claims.length)
    expect(OLD.retired.filter(id => oldIds.has(id))).toEqual([])
  })
})

describe('claims/v1.0.0.json ids', () => {
  test('claim ids are unique, and none reuses a retired id', () => {
    expect(ids.size).toBe(CLAIMS.claims.length)
    expect(CLAIMS.retired.filter(id => ids.has(id))).toEqual([])
  })
})

describe('each claim is checked one way (one conformance entry per claim)', () => {
  test('every claim marked "test" is cited by a claim test', () => {
    const untested = CLAIMS.claims
      .filter(c => c.check === 'test' && !cited.has(c.id))
      .map(c => `${c.id}  ${c.text}`)
    expect(
      untested,
      'Add a claim test citing each, or mark it declaration or document with a reason'
    ).toEqual([])
  })

  test('a claim a test cites is marked "test"', () => {
    const marked = CLAIMS.claims.filter(c => c.check !== 'test' && cited.has(c.id)).map(c => c.id)
    expect(marked).toEqual([])
  })

  test('every claim with no test says why, and only those do', () => {
    CLAIMS.claims.forEach(c => {
      expect(c.reason === undefined, c.id).toBe(c.check === 'test')
    })
  })

  test('every claim a test cites exists', () => {
    expect([...cited].filter(id => !ids.has(id))).toEqual([])
  })
})

describe('claim tests are well formed', () => {
  test('ids are unique and start at 10001, past every vector id', () => {
    const testIds = CLAIMS.tests.map(t => t.id)
    expect(new Set(testIds).size).toBe(testIds.length)
    testIds.forEach(id => expect(id).toBeGreaterThanOrEqual(10001))
  })

  test.each(CLAIMS.tests.map(t => [t.id, t] as const))(
    'test %i has what its kind needs',
    (_, t) => {
      expect(t.claims.length).toBeGreaterThan(0)
      if (t.kind === 'same') {
        expect(t.notations?.length).toBeGreaterThanOrEqual(2)
        expect(t.notation).toBeUndefined()
        expect(t.rolls).toBeDefined()
      } else {
        expect(t.notation).toBeDefined()
        expect(t.notations).toBeUndefined()
      }
      if (t.kind === 'roll') {
        expect(t.rolls).toBeDefined()
        const expectations = [
          t.expectPool,
          t.expectTotal,
          t.expectResults,
          t.expectPoolSize,
          t.expectFaces,
          t.expectDistinct,
          t.expectDraws
        ].filter(e => e !== undefined)
        expect(expectations.length).toBeGreaterThan(0)
      }
      if (t.kind === 'accept') expect(t.rolls).toBeUndefined()
    }
  )

  // An accept test with no expectation passes on any result, so it checks only
  // that the notation is accepted. That is sometimes all a claim says, and then
  // the test's note says so.
  test('every accept test expects something of its result, or its note says why not', () => {
    const bare = CLAIMS.tests
      .filter(
        t =>
          t.kind === 'accept' &&
          !Object.keys(t).some(key => key.startsWith('expect')) &&
          (t.note ?? '').trim() === ''
      )
      .map(t => `${t.id} ${t.notation}`)
    expect(
      bare,
      'Add expectPoolSize, expectFaces, expectTotalRange or the like, derived from the spec text'
    ).toEqual([])
  })

  // A dependency-free check that the file uses only the fields the schema names.
  test('every field is one the schema names', () => {
    Object.keys(CLAIMS).forEach(key => expect(schema.properties).toHaveProperty(key))
    const claimFields = Object.keys(schema.$defs.claim.properties)
    CLAIMS.claims.forEach(c => Object.keys(c).forEach(k => expect(claimFields).toContain(k)))
    const testFields = Object.keys(schema.$defs.test.properties)
    CLAIMS.tests.forEach(t => Object.keys(t).forEach(k => expect(testFields).toContain(k)))
    const checks = schema.$defs.claim.properties.check.enum
    CLAIMS.claims.forEach(c => expect(checks).toContain(c.check))
    const kinds = schema.$defs.test.properties.kind.enum
    CLAIMS.tests.forEach(t => expect(kinds).toContain(t.kind))
  })
})

// The reference implementation must pass every claim test through the same
// protocol any other implementation uses.
describe('@randsum/roller passes every claim test through the reference adapter', () => {
  test('every claim test passes, and every tested claim', async () => {
    const report = await runClaims(CLAIMS, evaluate, 4, { descriptions: true, seeded: true })
    const failing = report.tests
      .filter(t => t.status !== 'pass')
      .map(t => `#${t.id} ${t.notation}: ${t.reason ?? t.status}`)
    expect(failing).toEqual([])
    expect(report.passed).toBe(true)
    expect(report.claims.filter(c => c.status === 'fail' || c.status === 'skip')).toEqual([])
  })
})

const rollTest = (over: Partial<ClaimTest> = {}): ClaimTest => ({
  id: 10001,
  claims: ['8.7.1#2'],
  kind: 'roll',
  notation: '3d6!',
  rolls: [6, 4, 6, 2, 3],
  expectPool: [6, 4, 6, 2, 3],
  expectTotal: 21,
  ...over
})

describe('requestsFor', () => {
  test('a roll test sends its rolls as seedRolls, and nothing it expects', () => {
    expect(requestsFor(rollTest())).toEqual([
      { id: 10001, notation: '3d6!', seedRolls: [6, 4, 6, 2, 3] }
    ])
  })

  test('[value, sides] pairs send the values, with seedSides only then', () => {
    const [request] = requestsFor(rollTest({ notation: '1d20+1d6', rolls: [[10, 20], 4] }))
    expect(request).toEqual({
      id: 10001,
      notation: '1d20+1d6',
      seedRolls: [10, 4],
      seedSides: [20, 0]
    })
  })

  test('an accept test asks for the random source; a reject test sends rolls only if it has them', () => {
    expect(requestsFor({ id: 10002, claims: ['4.1#1'], kind: 'accept', notation: '4d6' })).toEqual([
      { id: 10002, notation: '4d6', random: true }
    ])
    expect(requestsFor({ id: 10003, claims: ['4.1#7'], kind: 'reject', notation: 'd0' })).toEqual([
      { id: 10003, notation: 'd0' }
    ])
  })

  test('a same test sends one request per notation, each with the same rolls', () => {
    const requests = requestsFor({
      id: 10004,
      claims: ['8.9#1'],
      kind: 'same',
      notations: ['4d6kh3', '4d6K3'],
      rolls: [1, 2, 3, 4]
    })
    expect(requests.map(r => r.notation)).toEqual(['4d6kh3', '4d6K3'])
    expect(requests.map(r => r.seedRolls)).toEqual([
      [1, 2, 3, 4],
      [1, 2, 3, 4]
    ])
  })
})

describe('Records profile tests (spec Section 10.9.1)', () => {
  const recordTest = rollTest({
    notation: '1d6!',
    rolls: [6, 2],
    expectPool: [6, 2],
    expectTotal: 8,
    expectRecord: {
      expression: { kind: 'dice', pool: 0, value: 8 },
      pools: [
        {
          steps: [
            { pool: [6], origins: [null] },
            { modifier: 'Explode', pool: [6, 2], origins: [0, null] }
          ]
        }
      ]
    }
  })
  const record = recordTest.expectRecord

  test('a record is compared on the members the spec defines, and others are ignored', () => {
    expect(isRecordsTest(recordTest)).toBe(true)
    expect(isRecordsTest(rollTest())).toBe(false)
    const extra = JSON.parse(JSON.stringify(record))
    extra.notes = 'ignored'
    extra.expression.notation = '1d6!'
    expect(judgeTest(recordTest, [{ pool: [6, 2], total: 8, record: extra }]).status).toBe('pass')
  })

  test('a record that differs fails, naming where', () => {
    const wrong = JSON.parse(JSON.stringify(record))
    wrong.pools[0].steps[1].origins = [0, 1]
    const outcome = judgeTest(recordTest, [{ pool: [6, 2], total: 8, record: wrong }])
    expect(outcome.status).toBe('fail')
    expect(outcome.reason).toContain('pools[0].steps[1].origins')
    expect(judgeTest(recordTest, [{ pool: [2, 6], total: 8 }]).reason).toContain(
      'the same dice in a different order'
    )
    expect(judgeTest(recordTest, [{ pool: [6, 2], total: 8 }]).reason).toContain(
      'expected a record'
    )
  })

  test('without --records, a Records test is beyond the run and does not fail it', async () => {
    const file = { ...CLAIMS, tests: [recordTest] }
    const report = await runClaims(file, () => ({ pool: [6, 2], total: 8 }))
    expect(report.tests[0]).toMatchObject({ status: 'skip', unchecked: true })
    expect(report.passed).toBe(true)
    const checked = await runClaims(file, () => ({ pool: [6, 2], total: 8 }), 4, { records: true })
    expect(checked.tests[0]?.status).toBe('fail')
    expect(checked.passed).toBe(false)
    expect(report.claims.find(c => c.id === '8.7.1#2')?.status).toBe('unchecked')
  })

  test('with --records alone, a Descriptions test still checks its record for the Records profile', async () => {
    const described = CLAIMS.tests.find(t => t.id === 20100)
    if (described === undefined) throw new Error('no test 20100')
    const file = { ...CLAIMS, tests: [described] }
    const strip = (request: Parameters<typeof evaluate>[0]) =>
      JSON.parse(JSON.stringify(evaluate(request)), (key, value: unknown) =>
        key === 'description' ? undefined : value
      )
    // A record without descriptions passes the Records check, and the test stays unchecked
    const plain = await runClaims(file, strip, 4, { records: true })
    expect(plain.tests[0]).toMatchObject({
      status: 'skip',
      unchecked: true,
      records: true,
      descriptions: true,
      recordsCheck: { status: 'pass', required: true }
    })
    expect(plain.passed).toBe(true)
    // A wrong record fails it
    const wrong = await runClaims(
      file,
      request => {
        const response = strip(request)
        response.record.pools[0].steps[2].origins = [0, 1, 2]
        return response
      },
      4,
      { records: true }
    )
    expect(wrong.tests[0]?.recordsCheck?.status).toBe('fail')
    // With --descriptions, a missing description fails the test but not its record
    const both = await runClaims(file, strip, 4, { descriptions: true })
    expect(both.tests[0]?.status).toBe('fail')
    expect(both.tests[0]?.recordsCheck?.status).toBe('pass')
  })

  test('a claim cited by a checked test as well passes on that test alone', async () => {
    const file = { ...CLAIMS, tests: [recordTest, { ...rollTest(), id: 10002 }] }
    const report = await runClaims(file, () => ({ pool: [6, 4, 6, 2, 3], total: 21 }))
    expect(report.claims.find(c => c.id === '8.7.1#2')?.status).toBe('pass')
    expect(report.passed).toBe(true)
  })
})

describe('judgeTest', () => {
  test('a roll test compares each expectation it has', () => {
    expect(judgeTest(rollTest(), [{ pool: [6, 4, 6, 2, 3], total: 21 }]).status).toBe('pass')
    expect(judgeTest(rollTest(), [{ pool: [6, 4, 6, 2], total: 18 }]).reason).toContain('pool')
    expect(judgeTest(rollTest(), [{ error: 'nope' }]).reason).toContain('error')
    expect(
      judgeTest(rollTest(), [{ pool: [6, 4, 6, 2, 3], total: 21, seeded: false }]).status
    ).toBe('fail')
  })

  test('draws are checked when reported, and the test is skipped, not failed, when not', () => {
    const t = rollTest({ expectDraws: 5 })
    expect(judgeTest(t, [{ pool: [6, 4, 6, 2, 3], total: 21 }]).status).toBe('skip')
    expect(judgeTest(t, [{ pool: [6, 4, 6, 2, 3], total: 21, draws: 5 }]).status).toBe('pass')
    expect(judgeTest(t, [{ pool: [6, 4, 6, 2, 3], total: 21, draws: 6 }]).status).toBe('fail')
  })

  test('a reject test passes on an error alone', () => {
    const t: ClaimTest = { id: 10003, claims: ['4.1#7'], kind: 'reject', notation: 'd0' }
    expect(judgeTest(t, [{ error: 'bad' }]).status).toBe('pass')
    expect(judgeTest(t, [{ error: '' }]).status).toBe('fail')
    expect(judgeTest(t, [{ error: 'bad', pool: [1], total: 1 }]).status).toBe('fail')
    expect(judgeTest(t, [{ pool: [1], total: 1 }]).status).toBe('fail')
  })

  test('an accept test needs a result that meets its expectations', () => {
    const t: ClaimTest = {
      id: 10002,
      claims: ['6.5.3#4'],
      kind: 'accept',
      notation: '3d6U',
      expectFaces: [1, 2, 3, 4, 5, 6],
      expectDistinct: true
    }
    expect(judgeTest(t, [{ pool: [1, 5, 3], total: 9, seeded: false }]).status).toBe('pass')
    expect(judgeTest(t, [{ pool: [1, 5, 5], total: 11 }]).reason).toContain('distinct')
    expect(judgeTest(t, [{ pool: [1, 5, 7], total: 13 }]).reason).toContain('faces')
    expect(judgeTest(t, [{ error: 'no' }]).status).toBe('fail')
  })

  test('a same test needs every notation to answer alike', () => {
    const t: ClaimTest = {
      id: 10004,
      claims: ['8.9#1'],
      kind: 'same',
      notations: ['4d6kh3', '4d6K3'],
      rolls: [1, 2, 3, 4]
    }
    expect(
      judgeTest(t, [
        { pool: [2, 3, 4], total: 9 },
        { pool: [2, 3, 4], total: 9 }
      ]).status
    ).toBe('pass')
    expect(judgeTest(t, [{ pool: [2, 3, 4], total: 9 }, { error: 'b' }]).status).toBe('fail')
  })

  test('a same test fails when every notation errors, unless it expects them rejected', () => {
    const t: ClaimTest = {
      id: 10004,
      claims: ['8.9#1'],
      kind: 'same',
      notations: ['4d6kh', '4d6K']
    }
    expect(judgeTest(t, [{ error: 'a' }, { error: 'b' }]).status).toBe('fail')
    const rejected: ClaimTest = { ...t, expectRejected: true }
    expect(judgeTest(rejected, [{ error: 'a' }, { error: 'b' }]).status).toBe('pass')
    expect(
      judgeTest(rejected, [
        { pool: [4], total: 4 },
        { pool: [4], total: 4 }
      ]).status
    ).toBe('fail')
  })

  test('an accept test holds each evaluation of a repeat to its expectations', () => {
    const t: ClaimTest = {
      id: 10005,
      claims: ['6.8.3#1'],
      kind: 'accept',
      notation: '2d6x2',
      expectPoolSize: 2
    }
    const ok = { pool: [1, 2], total: 3 }
    expect(judgeTest(t, [{ results: [ok, ok] }]).status).toBe('pass')
    expect(judgeTest(t, [{ results: [ok, { pool: [1], total: 1 }] }]).status).toBe('fail')
  })

  test('an accept test checks the number of results of a repeat', () => {
    const t: ClaimTest = {
      id: 10006,
      claims: ['6.8.3#10'],
      kind: 'accept',
      notation: '2d6x2x3',
      expectResultCount: 6
    }
    const ok = { pool: [1, 2], total: 3 }
    expect(judgeTest(t, [{ results: Array(6).fill(ok) }]).status).toBe('pass')
    expect(judgeTest(t, [{ results: [ok, ok] }]).reason).toBe('expected 6 results, got 2')
    expect(judgeTest(t, [{ pool: [1, 2], total: 3 }]).status).toBe('fail')
  })

  test('an accept test checks the pool size and total against their ranges', () => {
    const t: ClaimTest = {
      id: 10007,
      claims: ['4.5.2#6'],
      kind: 'accept',
      notation: '4d6!',
      expectPoolSizeRange: [4, null],
      expectTotalRange: [4, 8]
    }
    expect(judgeTest(t, [{ pool: [1, 1, 1, 1], total: 4 }]).status).toBe('pass')
    expect(judgeTest(t, [{ pool: [1, 1, 6, 1, 1], total: 10 }]).reason).toContain('4 to 8')
    expect(judgeTest(t, [{ pool: [1, 1, 1], total: 3 }]).reason).toContain('at least 4 dice')
    expect(judgeTest(t, [{ pool: [1, 1, 1, 1], total: null }]).status).toBe('fail')
    const below: ClaimTest = { ...t, expectPoolSizeRange: [0, 1], expectTotalRange: [null, 0] }
    expect(judgeTest(below, [{ pool: [], total: 0 }]).status).toBe('pass')
    expect(judgeTest(below, [{ pool: [2], total: 2 }]).reason).toContain('at most 0')
  })
})

const req = { level: 1, required: true }

describe('claimOutcomes', () => {
  test('a claim fails with any failing test, and is skipped with none run', () => {
    const outcomes = claimOutcomes(
      [
        { id: 'a#1', text: 'a', check: 'test' },
        { id: 'a#2', text: 'b', check: 'test' },
        { id: 'a#3', text: 'c', check: 'document', reason: 'r' }
      ],
      [
        { id: 10001, kind: 'roll', notation: 'x', claims: ['a#1'], ...req, status: 'pass' },
        { id: 10002, kind: 'roll', notation: 'y', claims: ['a#1'], ...req, status: 'fail' }
      ]
    )
    expect(outcomes.map(o => o.status)).toEqual(['fail', 'skip', 'document'])
  })

  test('a claim whose every test is above the claimed level is beyond it, unless one fails', () => {
    const above = { level: 3, required: false }
    const claims = [{ id: 'a#1', text: 'a', check: 'test' as const }]
    const status = (s: 'pass' | 'unsupported' | 'fail'): string | undefined =>
      claimOutcomes(claims, [
        { id: 10001, kind: 'roll', notation: 'x', claims: ['a#1'], ...above, status: s }
      ])[0]?.status
    expect(status('pass')).toBe('beyond')
    expect(status('unsupported')).toBe('beyond')
    expect(status('fail')).toBe('fail')
  })
})

describe('claim tests are scoped by the claimed level (Section 10.6)', () => {
  const roll: ClaimTest = {
    id: 10001,
    claims: ['a#1'],
    kind: 'roll',
    conformanceLevel: 3,
    notation: '4d6!!',
    rolls: [1, 2, 3, 4],
    expectPool: [1, 2, 3, 4],
    expectTotal: 10
  }
  const rejected = { error: 'unsupported' }
  const wrong = { pool: [1], total: 1 }

  test('below its level a rejection is unsupported, and a wrong result still fails', () => {
    expect(judgeTest(roll, [rejected], 2)).toMatchObject({ status: 'unsupported', required: false })
    expect(judgeTest(roll, [wrong], 2)).toMatchObject({ status: 'fail', required: false })
    expect(judgeTest(roll, [{ pool: [1, 2, 3, 4], total: 10 }], 2).status).toBe('pass')
  })

  test('at or above its level a rejection fails', () => {
    expect(judgeTest(roll, [rejected], 3)).toMatchObject({ status: 'fail', required: true })
    expect(judgeTest(roll, [rejected]).status).toBe('fail')
  })

  test('reject tests, and same tests that expect rejection, are required at every level', () => {
    expect(requiredAt({ ...roll, kind: 'reject', conformanceLevel: 4 }, 1)).toBe(true)
    expect(
      requiredAt({ ...roll, kind: 'same', expectRejected: true, conformanceLevel: 4 }, 1)
    ).toBe(true)
    const { conformanceLevel: _, ...unleveled } = roll
    expect(requiredAt(unleveled, 1)).toBe(true)
  })

  test("every test's conformanceLevel is the highest level of the features its notations use", () => {
    const wrongLevel = CLAIMS.tests
      .filter(t => t.conformanceLevel !== testLevel(t))
      .map(
        t =>
          `#${t.id} ${t.notation ?? t.notations?.join(' = ')}: ${t.conformanceLevel} not ${testLevel(t)}`
      )
    expect(wrongLevel, 'Set conformanceLevel from the lexicon (scripts/lex.ts testLevel)').toEqual(
      []
    )
  })

  test('every valid notation of a test that expects a result tokenizes with the lexicon', () => {
    const unknown = CLAIMS.tests
      .filter(t => t.kind !== 'reject' && t.expectRejected !== true)
      .flatMap(t => t.notations ?? (t.notation === undefined ? [] : [t.notation]))
      .filter(n => levelOf(n) === undefined)
    expect(unknown).toEqual([])
  })
})

describe('the reference adapter', () => {
  test('rolls a request with no values at random, so a wrongly accepted notation gives a result', () => {
    const response = evaluate({ id: 1, notation: '2d6' })
    expect(response.error).toBeUndefined()
    expect(response.pool?.length).toBe(2)
    expect(response.seeded).toBe(false)
  })

  test('rolls at random when the values run out, so a shortfall is never a rejection', () => {
    const response = evaluate({ id: 1, notation: '3d6', seedRolls: [4] })
    expect(response.error).toBeUndefined()
    expect(response.pool?.length).toBe(3)
    expect(response.seeded).toBe(false)
  })

  test('replays the values it is given', () => {
    const response = evaluate({ id: 1, notation: '2d6', seedRolls: [4, 5] })
    expect(response).toMatchObject({ pool: [4, 5], total: 9, draws: 2 })
    expect(response.seeded).toBeUndefined()
  })
})
