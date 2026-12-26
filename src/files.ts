/**
 * Light structural checks for a vectors or claims file read from disk, such as
 * one passed to `rdn-conformance --vectors`. They need no JSON Schema validator,
 * so the runner keeps no runtime dependency; the package's own files are held to
 * the full schemas in its tests. Each returns the problems found, at most a few,
 * so that a wrong file fails with a message rather than deep in a run.
 */

const MAX_PROBLEMS = 5

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isIntegerArray = (value: unknown): boolean =>
  Array.isArray(value) && value.every(item => Number.isInteger(item))

const VECTOR_ROLLS = [
  'seedRolls',
  'rerollRolls',
  'explodeRolls',
  'compoundRolls',
  'penetrateRolls',
  'sequenceRolls'
] as const

const LEVEL_KEYS = [
  'level1_core',
  'level2_vtt',
  'level3_extended',
  'level4_full',
  'errorCases'
] as const

/** Why `value` is not a conformance vectors file (`schema/conformance.schema.json`), or an empty list. */
export function vectorsFileProblems(value: unknown): readonly string[] {
  if (!isObject(value)) return ['the file is not a JSON object']
  const problems: string[] = []
  if (typeof value['specVersion'] !== 'string') problems.push('"specVersion" is not a string')
  const levels = value['conformanceLevels']
  if (!isObject(levels)) problems.push('"conformanceLevels" is not an object')
  else {
    for (const key of LEVEL_KEYS) {
      if (!isIntegerArray(levels[key]))
        problems.push(`"conformanceLevels.${key}" is not a list of ids`)
    }
  }
  const vectors = value['vectors']
  if (!Array.isArray(vectors) || vectors.length === 0) {
    problems.push('"vectors" is not a list of vectors')
    return problems.slice(0, MAX_PROBLEMS)
  }
  const seen = new Set<unknown>()
  vectors.forEach((vector: unknown, i) => {
    const at = `vectors[${i}]`
    if (!isObject(vector)) {
      problems.push(`${at} is not an object`)
      return
    }
    if (!Number.isInteger(vector['id'])) problems.push(`${at}.id is not an integer`)
    else if (seen.has(vector['id'])) problems.push(`${at}.id ${String(vector['id'])} repeats`)
    seen.add(vector['id'])
    if (typeof vector['notation'] !== 'string') problems.push(`${at}.notation is not a string`)
    if (!Number.isInteger(vector['conformanceLevel'])) {
      problems.push(`${at}.conformanceLevel is not an integer`)
    }
    for (const key of VECTOR_ROLLS) {
      if (vector[key] !== undefined && !isIntegerArray(vector[key])) {
        problems.push(`${at}.${key} is not a list of integers`)
      }
    }
    const error = vector['expectedError'] === true
    const result =
      'expectedPool' in vector || 'expectedTotal' in vector || 'expectedResults' in vector
    if (error === result) {
      problems.push(`${at} needs either "expectedError": true or an expected result, not both`)
    }
    const results = vector['expectedResults']
    if (results !== undefined && !Array.isArray(results)) {
      problems.push(`${at}.expectedResults is not a list`)
    }
  })
  return problems.slice(0, MAX_PROBLEMS)
}

const TEST_KINDS = ['roll', 'reject', 'accept', 'same', 'distribution', 'seeded']
const CHECKS = ['test', 'declaration', 'document']

/** Why `value` is not a claims file (`schema/claims.schema.json`), or an empty list. */
export function claimsFileProblems(value: unknown): readonly string[] {
  if (!isObject(value)) return ['the file is not a JSON object']
  const problems: string[] = []
  if (typeof value['specVersion'] !== 'string') problems.push('"specVersion" is not a string')
  const claims = value['claims']
  if (!Array.isArray(claims)) problems.push('"claims" is not a list')
  else {
    claims.forEach((claim: unknown, i) => {
      if (!isObject(claim) || typeof claim['id'] !== 'string') {
        problems.push(`claims[${i}] has no string id`)
      } else if (!CHECKS.includes(String(claim['check']))) {
        problems.push(`claims[${i}].check is not one of ${CHECKS.join(', ')}`)
      }
    })
  }
  const tests = value['tests']
  if (!Array.isArray(tests)) problems.push('"tests" is not a list')
  else {
    tests.forEach((test: unknown, i) => {
      const at = `tests[${i}]`
      if (!isObject(test)) {
        problems.push(`${at} is not an object`)
        return
      }
      if (!Number.isInteger(test['id'])) problems.push(`${at}.id is not an integer`)
      if (!TEST_KINDS.includes(String(test['kind']))) {
        problems.push(`${at}.kind is not one of ${TEST_KINDS.join(', ')}`)
      }
      if (!Array.isArray(test['claims'])) problems.push(`${at}.claims is not a list`)
      if (typeof test['notation'] !== 'string' && !Array.isArray(test['notations'])) {
        problems.push(`${at} has no notation`)
      }
    })
  }
  return problems.slice(0, MAX_PROBLEMS)
}
