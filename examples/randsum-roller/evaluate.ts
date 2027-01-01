// The reference adapter's logic: answer one RDN conformance request with
// @randsum/roller, replaying the request's die values through createReplayRandom.
// adapter.ts wraps it in the stdio protocol; the package's tests call it directly.
//
// Every field of the response is read from what roll() returned, as it returned
// it: no field is filled in, defaulted or overridden here, so a roller bug shows
// as a failure. Only roller's own errors (RandsumError) answer as a rejection of
// the notation; anything else roll() throws, and any shape this adapter does not
// expect, throws out of evaluate(), and the runner fails that request.
import { type DiceNotation, roll } from '@randsum/roller'
import type {
  RandomFn,
  RollExpression,
  RollRecord,
  RollStep,
  RollerRollResult
} from '@randsum/roller'
import { RandsumError } from '@randsum/roller/errors'
import { createReplayRandom, createSeededRandom } from '@randsum/roller/random'
import type { AdapterResponse, VectorRequest } from '../../src/runner'
import type { RecordNode, RecordStep, RollRecordJson } from '../../src/types'

/**
 * The request's die values as one queue, in the order they are drawn (spec
 * Section 11.3): the field names say what drew a value, not when. The roller
 * tells its random source which die each draw is for, so one queue serves dice of
 * every size and kind, and `seedSides` is not needed.
 */
function queueOf(request: VectorRequest): number[] {
  return [
    ...(request.seedRolls ?? []),
    ...(request.rerollRolls ?? []),
    ...(request.explodeRolls ?? []),
    ...(request.compoundRolls ?? []),
    ...(request.penetrateRolls ?? []),
    ...(request.sequenceRolls ?? [])
  ]
}

/** Draw dice (`DD`) shuffle their own way, which a queue cannot replay (spec Section 11.3). */
const DRAW_DIE = /(?:^|[^a-z])\d*DD\d+/i

export function evaluate(request: VectorRequest): AdapterResponse {
  // A seed asks for roller's own seeded generator (spec Section 10.9.3): the
  // same seed gives the same roll, in this process or any other.
  if (request.seed !== undefined) {
    return rollWith(request, createSeededRandom(request.seed), 'seeded').response
  }
  // A claim test that asks for the implementation's own random source, and draw
  // dice, roll at random and say so.
  if (request.random === true || DRAW_DIE.test(request.notation.trim())) {
    return rollWith(request, Math.random, 'random').response
  }
  const replayed = rollWith(request, createReplayRandom(queueOf(request)), 'replay')
  // The replay source failed: the roll asked for more values than the request
  // gave, or for a value on a die it is not a face of. That is no answer about
  // the notation, so it must not read as a rejection, which would pass a test
  // that expects one. Roll again at random and say so (`seeded: false`): a test
  // that expects a result fails on an unreplayed roll, and notation the roller
  // wrongly accepts answers with a result.
  if (replayed.replayFailed) return rollWith(request, Math.random, 'random').response
  return replayed.response
}

type Source = 'replay' | 'seeded' | 'random'

/**
 * Rolls the request's notation with `random`. `replayFailed` is true when
 * `random` itself threw during a replay, whatever roll() then did with the error.
 */
function rollWith(
  request: VectorRequest,
  random: RandomFn,
  source: Source
): { readonly response: AdapterResponse; readonly replayFailed: boolean } {
  const { id } = request
  const state = { draws: 0, replayFailed: false }
  const counted: RandomFn = die => {
    try {
      const value = random(die)
      state.draws += 1
      return value
    } catch (error) {
      state.replayFailed = source === 'replay'
      throw error
    }
  }
  // Rolled from a seed or at random, not from the request's values (spec Section 11.3)
  const unreplayed = source === 'replay' ? {} : { seeded: false }
  const outcome = (() => {
    try {
      return attempt(() => roll(request.notation as DiceNotation, { randomFn: counted }))
    } catch (error) {
      // The replay source's own failure, whatever error class it surfaced as
      if (state.replayFailed) return undefined
      throw error
    }
  })()
  if (state.replayFailed || outcome === undefined) return { response: { id }, replayFailed: true }
  if ('error' in outcome) {
    return {
      response: { id, error: outcome.error, draws: state.draws },
      replayFailed: false
    }
  }
  return {
    response: { id, ...answerOf(outcome.result), ...unreplayed, draws: state.draws },
    replayFailed: false
  }
}

/**
 * roll()'s result, or the message of the RandsumError it threw: a rejection of the
 * notation. Any other error is not one, and is rethrown.
 */
function attempt(
  run: () => RollerRollResult
): { readonly result: RollerRollResult } | { readonly error: string } {
  try {
    return { result: run() }
  } catch (error) {
    if (error instanceof RandsumError) return { error: error.message }
    throw error
  }
}

/** The protocol's `pool`, `total` and `record`, or `results` for a repeat, from roll()'s result. */
function answerOf(result: RollerRollResult): AdapterResponse {
  // A repeated notation answers with each evaluation's pool, total and record
  if (result.evaluations !== undefined) {
    return {
      results: result.evaluations.map(evaluation => ({
        pool: poolOf(evaluation.rolls),
        total: totalOf(evaluation.total),
        record: recordOf(evaluation.expression, evaluation.rolls)
      }))
    }
  }
  const [expression, ...more] = result.expressions
  if (expression === undefined || more.length > 0) {
    throw new Error(
      `roll() returned ${result.expressions.length} expressions for one notation, expected 1`
    )
  }
  return {
    pool: poolOf(result.rolls),
    total: totalOf(result.total),
    record: recordOf(expression, result.rolls)
  }
}

/**
 * The final pool: every die expression's dice, one after another in notation
 * order. A die with string faces answers with its faces (`customResults`), any
 * other die with its values (`rolls`).
 */
function poolOf(records: readonly RollRecord[]): (number | string)[] {
  if (records.length === 0) throw new Error('roll() returned no die expression')
  return records.flatMap<number | string>(record => {
    const { customResults } = record
    if (customResults === undefined) return record.rolls
    if (customResults.length !== record.rolls.length) {
      throw new Error(
        `roll() returned ${customResults.length} faces for ${record.rolls.length} dice in ${record.notation}`
      )
    }
    return customResults
  })
}

/** roll()'s total as it returned it: a number, or null for string faces (spec Section 4.2). */
function totalOf(total: unknown): number | null {
  if (total === null || typeof total === 'number') return total
  throw new Error(`roll() returned a total that is neither a number nor null: ${String(total)}`)
}

/**
 * The roll record of the Records profile (spec Section 10.9.1), read from roller's
 * own record: its expression tree, and for each die expression the steps over its
 * pool, each with its description for the Descriptions profile (Section 10.9.2).
 * Roller also records a die expression's own arithmetic as steps of kind
 * `arithmetic`; the profile's record keeps arithmetic in the tree alone, so
 * those steps are not part of it.
 */
function recordOf(expression: RollExpression, records: readonly RollRecord[]): RollRecordJson {
  const keys = records.map(record => record.parameters.key)
  return {
    expression: nodeOf(expression, keys),
    pools: records.map(record => {
      // A die with string faces records the 1-based position of each face; the record holds the face
      const { faces } = record.parameters
      const face = (value: number): number | string => {
        if (faces === undefined) return value
        const shown = faces[value - 1]
        if (shown === undefined) {
          throw new Error(`${record.notation} recorded ${value}, which is no face position`)
        }
        return shown
      }
      return {
        steps: record.steps.flatMap(step =>
          step.kind === 'rolls' ? [{ ...stepOf(step), pool: step.pool.map(face) }] : []
        )
      }
    })
  }
}

/** A value that is always whole: a die expression's, a function's or a group's (RDN 1.0.0 Section 5.4). */
function whole(node: RollExpression): number | null {
  if (typeof node.value === 'object' && node.value !== null) {
    throw new Error(`${node.notation} has a fraction for its value`)
  }
  return node.value
}

function nodeOf(node: RollExpression, keys: readonly string[]): RecordNode {
  const { value } = node
  switch (node.kind) {
    case 'dice': {
      const pool = keys.indexOf(node.key)
      if (pool === -1) throw new Error(`roll()'s expression names ${node.key}, which no record has`)
      return { kind: 'dice', pool, value: whole(node) }
    }
    case 'number':
      return { kind: 'number', value }
    case 'negate':
      return { kind: 'negate', operand: nodeOf(node.operand, keys), value }
    case 'parenthesis':
      return { kind: 'parenthesis', operand: nodeOf(node.operand, keys), value }
    case 'operation':
      return {
        kind: 'operation',
        operator: node.operator,
        left: nodeOf(node.left, keys),
        right: nodeOf(node.right, keys),
        value
      }
    case 'function':
      return {
        kind: 'function',
        name: node.name,
        operand: nodeOf(node.operand, keys),
        value: whole(node)
      }
    case 'group':
      return {
        kind: 'group',
        members: node.members.map(member => nodeOf(member, keys)),
        steps: [
          {
            // The group's first step, its members' values (Section 10.9.2)
            pool: node.initial,
            origins: node.initial.map(() => null),
            ...(node.description === undefined ? {} : { description: node.description })
          },
          ...node.steps.map(stepOf)
        ],
        value: whole(node)
      }
  }
}

type PoolStep = RollStep & { readonly kind: 'rolls' }

function stepOf(step: PoolStep): RecordStep {
  const modifier = modifierOf(step)
  return {
    ...(modifier === undefined ? {} : { modifier }),
    pool: step.pool,
    origins: step.origins,
    ...(step.total === undefined ? {} : { total: step.total }),
    description: step.description
  }
}

/**
 * Roller's name for a modifier, and its notation as written, to the spec's name
 * (Appendix C). Roller names some modifiers once for several spec modifiers; the
 * notation tells them apart. A name this table lacks is an error, not passed on.
 */
function modifierOf(step: PoolStep): string | undefined {
  const written = step.notation.toLowerCase()
  switch (step.modifier) {
    case undefined:
      return undefined
    case 'reroll':
      return /^(ro|r(?![r{]))/.test(written) ? 'Reroll Once' : 'Reroll'
    case 'explodeSequence':
      return written === '!i' ? 'Inflation' : written === '!r' ? 'Reduction' : 'Explode Sequence'
    case 'drop':
      return written.startsWith('km') ? 'Keep Middle' : 'Drop'
    case 'count':
      return written.startsWith('s{') || /df/.test(written)
        ? 'Count Successes'
        : written.startsWith('f{')
          ? 'Count Failures'
          : 'Count'
    case 'minus':
      return 'Margin of Success'
    default: {
      const name = MODIFIERS[step.modifier]
      if (name === undefined) {
        throw new Error(`roll() recorded modifier ${step.modifier}, which has no spec name here`)
      }
      return name
    }
  }
}

const MODIFIERS: Readonly<Record<string, string>> = {
  cap: 'Cap',
  replace: 'Replace',
  explode: 'Explode',
  explodeOnce: 'Explode Once',
  explodeLimit: 'Explode Limit',
  compound: 'Compound',
  penetrate: 'Penetrate',
  wildDie: 'Wild Die',
  unique: 'Unique',
  keep: 'Keep',
  subtractFailures: 'Subtract Failures',
  deductFailures: 'Deduct Failures',
  marginBelow: 'Margin Below',
  sort: 'Sort'
}
