/**
 * Every vectors, claims, lexicon and dialect file, of every version, validated against its
 * JSON Schema by a real validator (Ajv, draft 2020-12), so a schema that does not
 * say what the files hold, or a file that breaks its schema, fails here. The
 * other tests check that each field is one the schema names; this checks types,
 * required fields and every other constraint the schemas state.
 */
import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import Ajv2020 from 'ajv/dist/2020'
import claimsSchema from '../schema/claims.schema.json'
import conformanceSchema from '../schema/conformance.schema.json'
import dialectSchema from '../schema/dialect.schema.json'
import lexiconSchema from '../schema/lexicon.schema.json'
import { claimsFileProblems, vectorsFileProblems } from '../src/files'

const ROOT = join(import.meta.dir, '..')

const ajv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true })
ajv.addFormat('uri', value => URL.canParse(value))
ajv.addSchema(conformanceSchema)

const filesIn = (dir: string): readonly string[] =>
  readdirSync(join(ROOT, dir))
    .filter(name => name.endsWith('.json'))
    .map(name => `${dir}/${name}`)

const read = (path: string): unknown => JSON.parse(readFileSync(join(ROOT, path), 'utf8'))

const cases = [
  { dir: 'vectors', schema: conformanceSchema.$id },
  { dir: 'claims', schema: claimsSchema },
  { dir: 'lexicon', schema: lexiconSchema },
  { dir: 'dialects/caith', schema: dialectSchema }
] as const

for (const { dir, schema } of cases) {
  const validate = typeof schema === 'string' ? ajv.getSchema(schema) : ajv.compile(schema)
  describe(`every ${dir} file follows its schema`, () => {
    test.each(filesIn(dir))('%s', path => {
      if (validate === undefined) throw new Error(`no schema for ${dir}`)
      const valid = validate(read(path))
      expect(ajv.errorsText(validate.errors, { separator: '\n' })).toBe('No errors')
      expect(valid).toBe(true)
    })
  })
}

test('the validator rejects a file that breaks its schema', () => {
  const validate = ajv.compile(claimsSchema)
  const file = read('claims/v0.15.0.json') as { tests: Record<string, unknown>[] }
  const [first] = file.tests
  expect(validate({ ...file, tests: [{ ...first, expectTotalRange: [1, 'six'] }] })).toBe(false)
  expect(validate({ ...file, tests: [{ ...first, kind: 'guess' }] })).toBe(false)
  expect(validate({ ...file, unknown: true })).toBe(false)
})

describe("the runner's light checks of a file given on the command line", () => {
  test.each(filesIn('vectors'))('%s passes the vectors check', path => {
    expect(vectorsFileProblems(read(path))).toEqual([])
  })

  test.each(filesIn('claims'))('%s passes the claims check', path => {
    expect(claimsFileProblems(read(path))).toEqual([])
  })

  test('a file that is not a vectors file fails, saying why', () => {
    expect(vectorsFileProblems([])).toEqual(['the file is not a JSON object'])
    expect(vectorsFileProblems(read('claims/v0.15.0.json'))).toContain(
      '"conformanceLevels" is not an object'
    )
    const vectors = read('vectors/v0.15.0.json') as { vectors: Record<string, unknown>[] }
    const [first] = vectors.vectors
    const broken = { ...vectors, vectors: [{ ...first, notation: 4, expectedError: true }] }
    expect(vectorsFileProblems(broken)).toEqual([
      'vectors[0].notation is not a string',
      'vectors[0] needs either "expectedError": true or an expected result, not both'
    ])
  })

  test('a file that is not a claims file fails, saying why', () => {
    expect(claimsFileProblems(read('vectors/v0.15.0.json'))).toEqual([
      '"claims" is not a list',
      '"tests" is not a list'
    ])
    expect(
      claimsFileProblems({ specVersion: '0.15.0', claims: [], tests: [{ id: 1, kind: 'guess' }] })
    ).toEqual([
      'tests[0].kind is not one of roll, reject, accept, same, distribution, seeded',
      'tests[0].claims is not a list',
      'tests[0] has no notation'
    ])
  })
})
