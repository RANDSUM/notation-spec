import { beforeAll, describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import VECTORS from '../vectors/v0.15.0.json'
import manifest from '../package.json'

const root = new URL('../', import.meta.url).pathname
const cli = `${root}dist/cli.js`

// The bin as it ships: node running dist/cli.js against an adapter process.
describe('rdn-conformance', () => {
  beforeAll(() => {
    if (!existsSync(cli)) Bun.spawnSync(['bun', 'run', 'build'], { cwd: root })
  })

  const run = (...args: string[]): { code: number; out: string } => {
    const proc = Bun.spawnSync(['node', cli, ...args], { cwd: root })
    return { code: proc.exitCode ?? -1, out: new TextDecoder().decode(proc.stdout) }
  }

  test('proves Level 4 for the reference adapter', () => {
    const { code, out } = run('--level', '4', '--', 'bun', 'examples/randsum-roller/adapter.ts')
    expect(out).toContain('RDN 0.15.0 Level 4 (Full) conformant.')
    expect(out).toContain('https://notation.randsum.dev/badges/v0.15.0/level-4.svg')
    expect(code).toBe(0)
  })

  test('then runs the claim tests, and --require-claims gates on them', () => {
    const { code, out } = run('--require-claims', '--', 'bun', 'examples/randsum-roller/adapter.ts')
    expect(out).toMatch(/RDN 0\.15\.0 claims at Level 4: (\d+)\/\1 tested claims pass/)
    expect(out).toContain('0 failing, 0 skipped')
    expect(code).toBe(0)
  })

  test('ends with a report for the claimed level, scoping the claim tests to it', () => {
    const { code, out } = run(
      '--level',
      '2',
      '--require-claims',
      '--',
      'bun',
      'examples/randsum-roller/adapter.ts'
    )
    const report = out.slice(out.indexOf('Conformance report:'))
    expect(report).toStartWith('Conformance report: RDN 0.15.0 Level 2 (VTT Baseline)')
    expect(report).toMatch(/2 VTT Baseline\s+required/)
    expect(report).toMatch(/3 Extended\s+beyond/)
    expect(report).toContain('state them in your conformance claim')
    expect(report).toContain('RDN 0.15.0 Level 2 (VTT Baseline) conformant.')
    expect(report).toContain('badges/v0.15.0/level-2.svg')
    expect(out).toContain('claims at Level 2')
    expect(code).toBe(0)
  })

  test('--version names the package version and the RDN version, and every report starts with both', () => {
    const banner = `rdn-conformance: @randsum/notation-spec ${manifest.version}, RDN ${VECTORS.specVersion}`
    const version = run('--version')
    expect(version.out).toBe(`${banner}\n`)
    expect(version.code).toBe(0)
    const report = run(
      '--level',
      '1',
      '--no-claims',
      '--',
      'bun',
      'examples/randsum-roller/adapter.ts'
    )
    expect(report.out).toStartWith(`${banner}\n`)
  })

  test('stops with a usage error on a --vectors or --claims file that is not one', () => {
    const notVectors = run('--vectors', 'claims/v0.15.0.json', '--no-claims', '--', 'true')
    expect(notVectors.code).toBe(2)
    const notClaims = run('--claims', 'vectors/v0.15.0.json', '--', 'true')
    expect(notClaims.code).toBe(2)
    expect(run('--vectors', 'README.md', '--', 'true').code).toBe(2)
  })

  test('refuses vectors and claims of different spec versions', () => {
    expect(run('--vectors', 'vectors/v0.10.0.json', '--', 'true').code).toBe(2)
    const alone = run(
      '--vectors',
      'vectors/v0.10.0.json',
      '--no-claims',
      '--',
      'bun',
      'examples/randsum-roller/adapter.ts'
    )
    expect(alone.out).toContain('RDN 0.10.0 conformance')
  })

  test('--records checks each roll record and claims the Records profile', () => {
    const { code, out } = run(
      '--records',
      '--require-claims',
      '--',
      'bun',
      'examples/randsum-roller/adapter.ts'
    )
    expect(out).toContain('RDN 0.15.0 Level 4 (Full) conformant, with Records.')
    expect(out).toMatch(/Records profile +pass/)
    expect(out).not.toContain('Not checked: 0')
    expect(out).not.toContain('Records profile tests (run with --records')
    expect(out).toMatch(/Not checked: \d+ Descriptions profile tests/)
    // A Descriptions test is checked for its record all the same: 29 Records tests and 62 Descriptions tests
    expect(out).toMatch(/Records +claimed +130\/130 +91\/91/)
    expect(code).toBe(0)
  })

  test('--descriptions checks each step description and claims both profiles', () => {
    const { code, out } = run(
      '--descriptions',
      '--require-claims',
      '--',
      'bun',
      'examples/randsum-roller/adapter.ts'
    )
    expect(out).toContain('RDN 0.15.0 Level 4 (Full) conformant, with Records and Descriptions.')
    expect(out).toMatch(/Records profile +pass/)
    expect(out).toMatch(/Descriptions profile +pass/)
    expect(out).toMatch(/Not checked: \d+ Seeded profile tests/)
    expect(code).toBe(0)
  })

  test('--seeded rolls with seeds and claims the Seeded profile beside the others', () => {
    const { code, out } = run(
      '--descriptions',
      '--seeded',
      '--require-claims',
      '--',
      'bun',
      'examples/randsum-roller/adapter.ts'
    )
    expect(out).toContain(
      'RDN 0.15.0 Level 4 (Full) conformant, with Records, Descriptions and Seeded.'
    )
    expect(out).toMatch(/Seeded +claimed +- +6\/6/)
    expect(out).not.toContain('Not checked')
    expect(code).toBe(0)
  })

  test('--seeded fails an adapter that ignores the seed', () => {
    const { code, out } = run(
      '--seeded',
      '--level',
      '1',
      '--',
      'python3',
      'examples/skeleton/adapter.py'
    )
    expect(out).toContain('with Seeded:')
    expect(out).toMatch(/Seeded: \d+ claim tests fail/)
    expect(code).toBe(1)
  })

  test('--seeded with --no-claims is a usage error', () => {
    expect(run('--seeded', '--no-claims', '--', 'true').code).toBe(2)
  })

  test('--descriptions fails an adapter whose records give no descriptions', () => {
    const { code, out } = run(
      '--descriptions',
      '--no-claims',
      '--',
      'python3',
      'examples/skeleton/adapter.py'
    )
    expect(out).toContain('with Records and Descriptions:')
    expect(out).toContain('Descriptions: 30 descriptions do not match')
    expect(code).toBe(1)
  })

  test('--descriptions with a vectors file that has no descriptions is a usage error', () => {
    const { code } = run('--descriptions', '--vectors', 'vectors/v0.12.0.json', '--', 'true')
    expect(code).toBe(2)
  })

  test('--records fails an adapter that gives no records', () => {
    const { code, out } = run(
      '--records',
      '--no-claims',
      '--',
      'python3',
      'examples/skeleton/adapter.py'
    )
    expect(out).toContain('Not RDN 0.15.0 Level 1 (Core) conformant, with Records:')
    expect(out).toContain('Records: 30 records do not match')
    expect(code).toBe(1)
  })

  test('--records with a vectors file that has no records is a usage error', () => {
    const { code } = run('--records', '--vectors', 'vectors/v0.11.0.json', '--', 'true')
    expect(code).toBe(2)
  })

  test('--no-claims runs the vectors alone', () => {
    const { code, out } = run('--no-claims', '--', 'bun', 'examples/randsum-roller/adapter.ts')
    expect(out).not.toContain('claims:')
    expect(code).toBe(0)
  })

  test('--require-claims fails an adapter that fails a claim test', () => {
    const { code, out } = run('--require-claims', '--', 'python3', 'examples/skeleton/adapter.py')
    expect(out).toContain('Failing claim tests:')
    expect(code).toBe(1)
  })

  test('--require-claims with --no-claims is a usage error', () => {
    expect(run('--require-claims', '--no-claims', '--', 'true').code).toBe(2)
  })

  test('--json prints the report', () => {
    const { code, out } = run('--json', '--', 'bun', 'examples/randsum-roller/adapter.ts')
    expect(JSON.parse(out)).toMatchObject({
      specVersion: '0.15.0',
      highestLevel: 4,
      claims: { passed: true, level: 4 },
      summary: { level: 4, conformant: true, claim: 'RDN 0.15.0 Level 4 (Full) conformant' }
    })
    expect(code).toBe(0)
  })

  test('the skeleton adapter answers every vector with an error and reaches no level', () => {
    const { code, out } = run('--', 'python3', 'examples/skeleton/adapter.py')
    expect(out).toContain('No level reached')
    expect(code).toBe(1)
  })

  test('an adapter that exits fails every vector instead of hanging', () => {
    const { code, out } = run('--timeout', '2000', '--', 'node', '-e', 'process.exit(0)')
    expect(out).toContain('0/')
    expect(code).toBe(1)
  })

  test('an adapter that closes its input mid-run fails the rest instead of crashing', () => {
    // Answers one vector, closes stdin, then lingers, so the next request meets EPIPE.
    const adapter = [
      'import sys, os, time, json',
      'r = json.loads(sys.stdin.readline())',
      'print(json.dumps({"id": r["id"], "error": "x"}), flush=True)',
      'os.close(0)',
      'time.sleep(1)'
    ].join('\n')
    const { code, out } = run('--timeout', '2000', '--', 'python3', '-c', adapter)
    expect(out).toContain('0/')
    expect(code).toBe(1)
  })

  // An adapter for code we didn't write can hang or crash on one notation; the
  // runner restarts it, so the rest of the run is still judged.
  const answering = (onThreeD6: string): string =>
    [
      'import sys, json, time, os',
      'for line in sys.stdin:',
      '    r = json.loads(line)',
      `    if r["notation"] == "3d6": ${onThreeD6}`,
      '    print(json.dumps({"id": r["id"], "error": "no"}), flush=True)'
    ].join('\n')
  const errorIds = VECTORS.vectors.filter(v => v.expectedError === true).map(v => v.id)
  const passedIds = (out: string): number[] =>
    (JSON.parse(out) as { outcomes: { id: number; passed: boolean }[] }).outcomes
      .filter(o => o.passed)
      .map(o => o.id)

  test('an adapter that hangs on one notation is restarted for the next', () => {
    const { out } = run(
      '--timeout',
      '1000',
      '--json',
      '--no-claims',
      '--',
      'python3',
      '-c',
      answering('time.sleep(60)')
    )
    expect(passedIds(out)).toEqual(errorIds)
  })

  test('an adapter that crashes on one notation is restarted for the next', () => {
    const { out } = run(
      '--timeout',
      '2000',
      '--json',
      '--no-claims',
      '--',
      'python3',
      '-c',
      answering('os._exit(3)')
    )
    expect(passedIds(out)).toEqual(errorIds)
  })

  test('a raw U+2028 in a response does not split the line, under Bun too', () => {
    // JSON allows U+2028 unescaped; Bun's readline would end a line there.
    const adapter = [
      'import sys, json',
      'for line in sys.stdin:',
      '    r = json.loads(line)',
      '    print(json.dumps({"id": r["id"], "error": "bad: " + r["notation"] + "\\u2028"}, ensure_ascii=False), flush=True)'
    ].join('\n')
    const proc = Bun.spawnSync(['bun', cli, '--json', '--', 'python3', '-c', adapter], {
      cwd: root
    })
    const report = JSON.parse(new TextDecoder().decode(proc.stdout)) as {
      outcomes: { id: number; passed: boolean }[]
    }
    // Every answer is an error, so exactly the error vectors pass, 133 included.
    const errorIds = new Set(VECTORS.vectors.filter(v => v.expectedError === true).map(v => v.id))
    expect(report.outcomes.filter(o => o.passed).map(o => o.id)).toEqual([...errorIds])
  })

  test('no adapter command is a usage error', () => {
    expect(run().code).toBe(2)
  })
})

// The standalone binary this repository's releases carry: `bun build --compile` for this
// machine only, so the test stays fast and needs no other platform's runtime.
describe('rdn-conformance (compiled binary)', () => {
  const outDir = `${root}dist-bin/test`
  const suffix = process.platform === 'win32' ? '.exe' : ''
  const os = process.platform === 'win32' ? 'windows' : process.platform
  const binary = `${outDir}/rdn-conformance-${os}-${process.arch}${suffix}`

  beforeAll(() => {
    const proc = Bun.spawnSync(['bun', 'scripts/build-binaries.ts', '--host', '--out', outDir], {
      cwd: root
    })
    expect(proc.exitCode).toBe(0)
  })

  test('proves Level 4 for the reference adapter without node', () => {
    const proc = Bun.spawnSync(
      [binary, '--level', '4', '--', 'bun', 'examples/randsum-roller/adapter.ts'],
      { cwd: root }
    )
    expect(new TextDecoder().decode(proc.stdout)).toContain('RDN 0.15.0 Level 4 (Full) conformant.')
    expect(proc.exitCode).toBe(0)
  })
})
