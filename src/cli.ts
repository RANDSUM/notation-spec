#!/usr/bin/env node
/**
 * rdn-conformance: run the RDN conformance vectors against any implementation.
 *
 *   rdn-conformance [--vectors <file>] [--claims <file>] [--no-claims] [--require-claims]
 *                   [--level <n>] [--records] [--descriptions] [--seeded] [--spellings <list>]
 *                   [--json] [--timeout <ms>] -- <adapter command...>
 *
 * The adapter is a process in any language. The runner writes one JSON request per
 * line to its stdin and reads one JSON response per line from its stdout (see the
 * README's "Adapter protocol"). It runs the vectors, which decide the level, then
 * the claim tests, which report each claim of the spec, and ends with a report
 * for the level the implementation claims: --level, or without it the highest
 * level the vectors reach. Claim tests above that level are not required, but
 * one that gives a wrong result instead of an error fails the claim (Section 10.6).
 * Exit code 0 when the vectors reach the level (Level 1 without --level) and, with
 * --require-claims, every claim test the level requires passes; 1 when not; 2 on
 * a usage error. With --records the run also checks each roll record and claims
 * the Records profile beside the level (Section 10.9.1), which must then hold.
 * --descriptions checks each step's description as well and claims the
 * Descriptions profile beside Records (Section 10.9.2). --seeded rolls with
 * seeds and claims the Seeded profile (Section 10.9.3). --spellings foundry,d20
 * claims those spelling profiles (RDN 1.0.0 Conformance Section C3.4): their
 * vectors and claim tests are then required at their levels.
 */
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { LEVELS } from './levels'
import {
  type AdapterResponse,
  type Evaluate,
  formatReport,
  hasDescriptionsIn,
  hasRecords,
  jsonLine,
  runConformance
} from './runner'
import { formatClaimsReport, isSeededTest, runClaims } from './claims'
import {
  descriptionsProfile,
  formatSummary,
  recordsProfile,
  seededProfile,
  summarize
} from './report'
import { claimsFileProblems, vectorsFileProblems } from './files'
import type { ClaimsFile, ConformanceFile } from './types'
import bundled from '../vectors/v0.15.0.json' with { type: 'json' }
import bundledClaims from '../claims/v0.15.0.json' with { type: 'json' }
import manifest from '../package.json' with { type: 'json' }

/**
 * The package version and the RDN version are two numbers: @randsum/notation-spec
 * 0.11.3 ships RDN 0.15.0. The runner names both.
 */
const banner = (specVersion: string): string =>
  `rdn-conformance: @randsum/notation-spec ${manifest.version}, RDN ${specVersion}`
const VERSION = banner(bundled.specVersion)

interface Options {
  readonly vectors?: string
  readonly claims?: string
  readonly runClaims: boolean
  readonly requireClaims: boolean
  /** The level claimed; undefined: the highest the vectors reach. */
  readonly level: number | undefined
  readonly records: boolean
  readonly descriptions: boolean
  readonly seeded: boolean
  /** The spelling profiles claimed (Section C3.4). */
  readonly spellings: readonly string[]
  readonly json: boolean
  readonly timeout: number
  readonly command: readonly string[]
}

const USAGE = `Usage: rdn-conformance [--version] [--vectors <file>] [--claims <file>] [--no-claims] [--require-claims]
                      [--level <1-4>] [--records] [--descriptions] [--seeded]
                      [--spellings <foundry,roll20,d20,rpg-dice-roller>] [--json]
                      [--timeout <ms>]
                      -- <adapter command...>

Runs the RANDSUM Dice Notation conformance vectors, then the claim tests, against
an adapter process, and ends with a report for the level you claim (--level), or
without --level for the highest level the vectors reach.
The adapter reads one JSON request per line on stdin and writes one JSON response
per line on stdout. See https://github.com/RANDSUM/notation-spec#adapter-protocol`

/** Each spelling profile, and its name in a claim (RDN 1.0.0 Conformance Section C3.4). */
const SPELLING_NAMES: Readonly<Record<string, string>> = {
  foundry: 'Foundry spellings',
  roll20: 'Roll20 spellings',
  d20: 'd20 spellings',
  'rpg-dice-roller': 'rpg-dice-roller spellings'
}

function usage(message: string): never {
  process.stderr.write(`${message}\n\n${USAGE}\n`)
  process.exit(2)
}

function parseArgs(argv: readonly string[]): Options {
  const split = argv.indexOf('--')
  const flags = split === -1 ? argv : argv.slice(0, split)
  const command = split === -1 ? [] : argv.slice(split + 1)
  const value = (name: string): string | undefined => {
    const i = flags.indexOf(name)
    if (i === -1) return undefined
    const next = flags[i + 1]
    if (next === undefined || next.startsWith('--')) usage(`${name} needs a value`)
    return next
  }
  if (flags.includes('--help') || flags.includes('-h')) {
    process.stdout.write(`${VERSION}\n\n${USAGE}\n`)
    process.exit(0)
  }
  if (flags.includes('--version')) {
    process.stdout.write(`${VERSION}\n`)
    process.exit(0)
  }
  const levelText = value('--level')
  const level = levelText === undefined ? undefined : Number(levelText)
  if (level !== undefined && !LEVELS.some(l => l.level === level)) {
    usage('--level must be 1, 2, 3 or 4')
  }
  const timeout = Number(value('--timeout') ?? '5000')
  if (!Number.isFinite(timeout) || timeout <= 0) usage('--timeout must be a positive number')
  if (command.length === 0) usage('Give the adapter command after --')
  const spellingsText = value('--spellings')
  const spellings = spellingsText === undefined ? [] : spellingsText.split(',').map(s => s.trim())
  const unknown = spellings.filter(s => !(s in SPELLING_NAMES))
  if (unknown.length > 0) {
    usage(`--spellings takes ${Object.keys(SPELLING_NAMES).join(', ')}; not ${unknown.join(', ')}`)
  }
  const vectors = value('--vectors')
  const claims = value('--claims')
  const runClaims = !flags.includes('--no-claims')
  if (!runClaims && flags.includes('--require-claims')) {
    usage('--require-claims needs the claim tests: drop --no-claims')
  }
  if (!runClaims && flags.includes('--seeded')) {
    usage('--seeded is checked by claim tests: drop --no-claims')
  }
  return {
    ...(vectors === undefined ? {} : { vectors }),
    ...(claims === undefined ? {} : { claims }),
    runClaims,
    requireClaims: flags.includes('--require-claims'),
    level,
    // Descriptions needs Records (Section 10.9.2), so it claims both
    records: flags.includes('--records') || flags.includes('--descriptions'),
    descriptions: flags.includes('--descriptions'),
    seeded: flags.includes('--seeded'),
    spellings,
    json: flags.includes('--json'),
    timeout,
    command
  }
}

/** How many times one run restarts an adapter that hung or exited mid-run. */
const RESTARTS = 20

interface AdapterChild {
  readonly evaluate: Evaluate
  /** How many requests it answered. */
  readonly answered: () => number
  /** Why it can answer no more, once it can't. */
  readonly dead: () => Error | undefined
  readonly close: () => void
  readonly kill: () => void
}

/** Spawn the adapter once and evaluate requests over its stdio, one line each way. */
function spawnAdapter(bin: string, args: readonly string[], timeout: number): AdapterChild {
  const child = spawn(bin, args, { stdio: ['pipe', 'pipe', 'inherit'] })
  const waiting: ((line: string | Error) => void)[] = []
  const buffered: string[] = []
  const exited: { error?: Error } = {}
  const count = { answered: 0 }

  const deliver = (line: string | Error): void => {
    const next = waiting.shift()
    if (next !== undefined) next(line)
    else if (typeof line === 'string') buffered.push(line)
  }
  // Lines end at LF (JSON Lines), never at U+2028 or U+2029, which JSON allows raw
  // and which some line readers, Bun's readline among them, treat as line ends.
  const pending = { text: '' }
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', (chunk: string) => {
    const parts = (pending.text + chunk).split('\n')
    pending.text = parts.pop() ?? ''
    for (const part of parts) {
      const line = part.endsWith('\r') ? part.slice(0, -1) : part
      if (line.trim() !== '') deliver(line)
    }
  })
  const fail = (error: Error): void => {
    exited.error ??= error
    for (const next of waiting.splice(0)) next(error)
  }
  child.on('error', error => fail(new Error(`could not start the adapter: ${error.message}`)))
  child.on('exit', code => fail(new Error(`the adapter exited (code ${String(code)})`)))
  // A write after the adapter has closed its input fails with EPIPE on this stream;
  // without a listener that error would crash the runner before it prints a report.
  child.stdin.on('error', error =>
    fail(new Error(`the adapter closed its input: ${error.message}`))
  )
  const kill = (): void => {
    child.removeAllListeners('exit')
    child.kill('SIGKILL')
  }

  const nextLine = (): Promise<string> =>
    new Promise((resolve, reject) => {
      const ready = buffered.shift()
      if (ready !== undefined) return resolve(ready)
      if (exited.error !== undefined) return reject(exited.error)
      const timer = setTimeout(() => {
        const i = waiting.indexOf(receive)
        if (i !== -1) waiting.splice(i, 1)
        // A late answer would be read as the next request's, so this process is done
        const error = new Error(`no response within ${timeout}ms`)
        fail(error)
        kill()
        reject(error)
      }, timeout)
      const receive = (line: string | Error): void => {
        clearTimeout(timer)
        if (typeof line === 'string') resolve(line)
        else reject(line)
      }
      waiting.push(receive)
    })

  const evaluate: Evaluate = async request => {
    if (exited.error !== undefined) throw exited.error
    child.stdin.write(jsonLine(request))
    const line = await nextLine()
    count.answered++
    const parsed: unknown = JSON.parse(line)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error(`expected a JSON object, got ${line}`)
    }
    const response = parsed as AdapterResponse
    if (response.id !== undefined && response.id !== request.id) {
      throw new Error(`answered vector ${response.id} when asked for ${request.id}`)
    }
    return response
  }

  return {
    evaluate,
    answered: () => count.answered,
    dead: () => exited.error,
    kill,
    close: () => {
      child.removeAllListeners('exit')
      child.stdin.end()
      setTimeout(() => child.kill(), 1000).unref()
    }
  }
}

/**
 * The adapter command as one evaluator. When the adapter hangs or exits, and it has
 * ever answered, the next request starts it again, up to RESTARTS times, so
 * one notation that an implementation loops or crashes on fails only its own vector.
 * An adapter that never answers is not restarted.
 */
function adapterProcess(
  command: readonly string[],
  timeout: number
): { readonly evaluate: Evaluate; readonly close: () => void } {
  const [bin, ...args] = command
  if (bin === undefined) usage('Give the adapter command after --')
  const state = { current: spawnAdapter(bin, args, timeout), restarts: 0, answered: 0 }
  const evaluate: Evaluate = request => {
    const { current } = state
    const answered = state.answered + current.answered()
    if (current.dead() !== undefined && answered > 0 && state.restarts < RESTARTS) {
      current.kill()
      state.answered = answered
      state.restarts++
      state.current = spawnAdapter(bin, args, timeout)
    }
    return state.current.evaluate(request)
  }
  return { evaluate, close: () => state.current.close() }
}

/** A JSON file given on the command line, or a usage error saying what is wrong with it. */
function readChecked(
  path: string,
  flag: string,
  problemsOf: (value: unknown) => readonly string[]
): unknown {
  const parsed = (() => {
    try {
      return JSON.parse(readFileSync(path, 'utf8')) as unknown
    } catch (error) {
      return usage(`${flag} ${path}: ${error instanceof Error ? error.message : String(error)}`)
    }
  })()
  const problems = problemsOf(parsed)
  if (problems.length > 0) usage(`${flag} ${path} is not a valid file:\n  ${problems.join('\n  ')}`)
  return parsed
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2))
  const file = (
    options.vectors === undefined
      ? bundled
      : readChecked(options.vectors, '--vectors', vectorsFileProblems)
  ) as ConformanceFile
  const claimsFile = (
    options.claims === undefined
      ? bundledClaims
      : readChecked(options.claims, '--claims', claimsFileProblems)
  ) as ClaimsFile
  if (options.records && !hasRecords(file)) {
    usage(`--records needs roll records, and the RDN ${file.specVersion} vectors file has none`)
  }
  if (options.descriptions && !hasDescriptionsIn(file)) {
    usage(
      `--descriptions needs step descriptions, and the RDN ${file.specVersion} vectors file has none`
    )
  }
  if (options.runClaims && claimsFile.specVersion !== file.specVersion) {
    usage(
      `The vectors are for RDN ${file.specVersion} and the claims for RDN ${claimsFile.specVersion}: pass --claims for the same version, or --no-claims`
    )
  }
  const adapter = adapterProcess(options.command, options.timeout)
  const { report, claims, level } = await (async () => {
    const checks = {
      records: options.records,
      descriptions: options.descriptions,
      seeded: options.seeded,
      spellings: options.spellings
    }
    const report = await runConformance(file, adapter.evaluate, checks)
    const level = options.level ?? Math.max(1, report.highestLevel)
    const claims = options.runClaims
      ? await runClaims(claimsFile, adapter.evaluate, level, checks)
      : undefined
    return { report, claims, level }
  })().finally(adapter.close)
  const profiles = [
    ...(hasRecords(file) ? [recordsProfile(file, report, claims, level, options.records)] : []),
    ...(hasDescriptionsIn(file)
      ? [descriptionsProfile(file, report, claims, level, options.descriptions)]
      : []),
    ...(options.runClaims && claimsFile.tests.some(isSeededTest)
      ? [seededProfile(claims, options.seeded)]
      : []),
    // A spelling profile's vectors and tests are in the level's own counts once claimed
    ...options.spellings.map(s => {
      const passed = new Set(report.outcomes.filter(o => o.passed).map(o => o.id))
      const vectors = file.vectors.filter(
        v => v.profiles?.includes(s) === true && !v.expectedError && v.conformanceLevel <= level
      )
      const tests = (claims?.tests ?? []).filter(
        t => t.required && claimsFile.tests.find(c => c.id === t.id)?.profiles?.includes(s) === true
      )
      const failing = [
        ...vectors.filter(v => !passed.has(v.id)).map(v => v.id),
        ...tests.filter(t => t.status !== 'pass').map(t => t.id)
      ]
      return {
        name: SPELLING_NAMES[s] ?? s,
        claimed: true,
        vectors: {
          total: vectors.length,
          passed: vectors.length - vectors.filter(v => !passed.has(v.id)).length
        },
        tests: { total: tests.length, passed: tests.filter(t => t.status === 'pass').length },
        problems: failing.length === 0 ? [] : [`failing: ${failing.join(', ')}`]
      }
    })
  ]
  const summary = summarize(
    file,
    report,
    options.runClaims ? claimsFile : undefined,
    claims,
    level,
    profiles
  )
  process.stdout.write(
    options.json
      ? `${JSON.stringify({ ...report, ...(claims === undefined ? {} : { claims }), summary }, null, 2)}\n`
      : `${banner(file.specVersion)}\n\n${formatReport(report)}${claims === undefined ? '' : `\n${formatClaimsReport(claims)}`}\n${formatSummary(summary)}`
  )
  const vectorsOk = report.levels[(options.level ?? 1) - 1]?.passed === true
  const claimsOk = !options.requireClaims || claims?.passed === true
  const profileOk = summary.profiles.every(p => !p.claimed || p.problems.length === 0)
  process.exitCode = vectorsOk && claimsOk && profileOk ? 0 : 1
}

await main()
