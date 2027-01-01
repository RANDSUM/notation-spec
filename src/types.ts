/** One evaluation of a repeated notation: its pool and its total, and its roll record. */
export interface ExpectedResult {
  readonly pool: readonly number[]
  readonly total: number
  /** The evaluation's roll record, for the Records profile (Section 10.9). */
  readonly record?: RollRecordJson
}

/**
 * One step over a pool (Section 10.9): the pool after it, where each of its dice was
 * before it, and the total where the step sets one. The first step, the dice as
 * rolled (or a pool group's member values), names no modifier.
 */
export interface RecordStep {
  /** The modifier, by its name in Appendix C; absent on the first step. */
  readonly modifier?: string
  readonly pool: readonly (number | string)[]
  /** For each die in `pool`, its index in the step before, or null for a new die. */
  readonly origins: readonly (number | null)[]
  /** The total the step leaves, on a step that sets the total (Section 10.9). */
  readonly total?: number
  /** What the step did, in the words of Table 10.3, for the Descriptions profile (Section 10.9.2). */
  readonly description?: string
}

/** A node of a roll record's expression tree, with the value it produced (Section 10.9). */
/**
 * A fraction in lowest terms with a positive denominator: a node's value within the
 * argument of `floor`, `ceil` or `round` (RDN 1.0.0, Section C3.1).
 */
export interface RecordFraction {
  readonly numerator: number
  readonly denominator: number
}

/** A node's value: an integer, null for string faces, or a fraction (RDN 1.0.0). */
export type RecordValue = number | RecordFraction | null

export type RecordNode =
  | { readonly kind: 'dice'; readonly pool: number; readonly value: number | null }
  | { readonly kind: 'number'; readonly value: RecordValue }
  | { readonly kind: 'negate'; readonly operand: RecordNode; readonly value: RecordValue }
  | { readonly kind: 'parenthesis'; readonly operand: RecordNode; readonly value: RecordValue }
  | {
      readonly kind: 'operation'
      /** `/` is RDN 1.0.0's exact division, within a rounding function's argument. */
      readonly operator: '+' | '-' | '*' | '/' | '//' | '%'
      readonly left: RecordNode
      readonly right: RecordNode
      readonly value: RecordValue
    }
  | {
      /** RDN 1.0.0: `floor(`, `ceil(`, `round(` or `abs(`, named in lowercase. */
      readonly kind: 'function'
      readonly name: 'floor' | 'ceil' | 'round' | 'abs'
      readonly operand: RecordNode
      readonly value: number | null
    }
  | {
      /** RDN 0.15.0 only: `**N`, retired in 1.0.0. */
      readonly kind: 'multiplyTotal'
      readonly factor: number
      readonly operand: RecordNode
      readonly value: number | null
    }
  | {
      readonly kind: 'group'
      readonly members: readonly RecordNode[]
      readonly steps: readonly RecordStep[]
      readonly value: number | null
    }

/** The roll record of the Records profile (Section 10.9): the expression, and each die expression's steps. */
export interface RollRecordJson {
  readonly expression: RecordNode
  /** One entry per die expression, in written order; a `dice` node's `pool` indexes it. */
  readonly pools: readonly { readonly steps: readonly RecordStep[] }[]
}

/**
 * A single conformance test vector from the RANDSUM Dice Notation Specification
 * (Section 11.3). The vectors live in `vectors/v<version>.json`, which is the source
 * of truth; `schema/conformance.schema.json` describes the same shape.
 *
 * Required fields are present on every vector.
 * Optional fields are present only when relevant to the vector's category.
 */
export interface ConformanceVector {
  /** Stable integer identifier. Unique across all vectors in a version. */
  readonly id: number
  /** The dice notation string under test. */
  readonly notation: string
  /** Grouping category, such as 'dice_expressions' or 'error_cases'. */
  readonly category: string
  /** Spec section reference (e.g. '4.1', '6.5.4'). */
  readonly section: string
  /** Lowest conformance level that requires this vector. */
  readonly conformanceLevel: number
  /**
   * On a vector whose notation uses an alternative spelling, the spelling
   * profiles that cover it (RDN Conformance 1.0.0 Section C3.4). Such a vector
   * is required only of an implementation that claims one of them.
   */
  readonly profiles?: readonly string[]
  /** The die values the initial pool rolls. Absent on error vectors. */
  readonly seedRolls?: readonly number[]
  /** Expected dice pool after all modifiers. Absent on error vectors. Null when indeterminate. */
  readonly expectedPool?: readonly (number | string)[] | null
  /** Expected total after all arithmetic. Absent on error vectors. Null when there is none. */
  readonly expectedTotal?: number | null
  /**
   * On a repeated notation (`xN`), in place of `expectedPool` and `expectedTotal`:
   * the pool and total of each evaluation, in order (Section 6.8.3).
   */
  readonly expectedResults?: readonly ExpectedResult[]
  /** The roll record, for the Records profile (Section 10.9). On seeded result vectors. */
  readonly expectedRecord?: RollRecordJson
  /** Values consumed by rerolls, after `seedRolls`. */
  readonly rerollRolls?: readonly number[]
  /** Values consumed by explosions, after `rerollRolls`. */
  readonly explodeRolls?: readonly number[]
  /** Values consumed by compounding explosions, after `explodeRolls`. */
  readonly compoundRolls?: readonly number[]
  /** Values consumed by penetrating explosions, after `compoundRolls`. */
  readonly penetrateRolls?: readonly number[]
  /** Values on each explode-sequence die, last; each is the value on its own die. */
  readonly sequenceRolls?: readonly number[]
  /** Always `true` when present: the implementation MUST reject the notation. */
  readonly expectedError?: true
  /** Human-readable explanation for the expected error. */
  readonly errorDescription?: string
  /** Freeform note for unusual vector behavior. */
  readonly note?: string
  /**
   * What the result must satisfy when an implementation cannot replay `seedRolls`
   * (custom faces and draw dice depend on how it maps random numbers to faces
   * and shuffles): the pool has the expected size, every value is one of `faces`,
   * and with `distinct` no value repeats.
   */
  readonly unseeded?: {
    readonly faces: readonly (number | string)[]
    readonly distinct?: boolean
  }
}

/** The vector ids each conformance level requires (Section 10). */
export interface ConformanceLevels {
  readonly level1_core: readonly number[]
  readonly level2_vtt: readonly number[]
  readonly level3_extended: readonly number[]
  readonly level4_full: readonly number[]
  readonly errorCases: readonly number[]
}

/** Top-level shape of a conformance vectors file. */
export interface ConformanceFile {
  readonly $schema?: string
  readonly $id?: string
  readonly specVersion: string
  readonly conformanceLevels: ConformanceLevels
  readonly vectors: readonly ConformanceVector[]
}

/**
 * One die value a claim test replays: the face value, or for a notation whose
 * dice differ in size, a `[value, sides]` pair naming the size of the die drawn.
 * On a Custom Faces die (`d{...}`) the value is the face's 1-based position.
 */
export type ReplayedRoll = number | readonly [number, number]

/** How a claim is checked (Section 11.3). */
export type ClaimCheck = 'test' | 'declaration' | 'document'

/** One claim of the spec text, with how a conformance run checks it. */
export interface Claim {
  /** `<section>#<n>`, stable while the sentence is unchanged. */
  readonly id: string
  /** The sentence, table row, example line or grammar rule, as the spec states it. */
  readonly text: string
  /**
   * `test`: at least one claim test cites it. `declaration`: only the
   * implementation can state it (such as the quality of its random numbers), so
   * no test can. `document`: it describes the document, its files or its
   * references, not behavior an implementation shows.
   */
  readonly check: ClaimCheck
  /** Why a `declaration` or `document` claim has no test. */
  readonly reason?: string
}

/**
 * A test of one or more claims, run through the same adapter as the vectors.
 * - `roll`: replay `rolls` and compare each `expect*` field that is present.
 * - `reject`: the notation MUST be rejected, after replaying `rolls` where the
 *   error is found while rolling; with `expectDraws: 0`, before any die is rolled.
 * - `accept`: the notation is valid: rolled with the implementation's own random
 *   source, it gives a result, which must meet each `expect*` field present.
 * - `same`: every notation in `notations`, on the same `rolls`, gives the same
 *   result, or with `expectRejected` every one is rejected.
 * - `distribution`: the notation, rolled with the implementation's own random
 *   source `samples` times (or once with each of seeds 1 to `seeds`), gives dice
 *   whose `tally` fits `expectFaces` and `expectWeights` by Pearson's
 *   chi-squared test (Section 11.3.3).
 * - `seeded`: the notation, rolled with seeds 1 to `seeds` and then seed 1 again,
 *   gives the same result for seed 1 both times and a different result for each
 *   seed (Section 10.9.3). Its notation has so many outcomes that independent
 *   rolls of that many seeds repeat less than once in a billion runs.
 */
export interface ClaimTest {
  /** Unique across the file, and never equal to a vector id (claim tests start at 10001). */
  readonly id: number
  /** The ids of the claims this test checks. */
  readonly claims: readonly string[]
  readonly kind: 'roll' | 'reject' | 'accept' | 'same' | 'distribution' | 'seeded'
  /**
   * The lowest conformance level that requires the test: the highest level
   * (Table 10.1) of any feature its notations use. A `reject` test, and a `same`
   * test with `expectRejected`, is required at every level, as error vectors are;
   * its level names the feature it exercises. Absent: required at every level.
   */
  readonly conformanceLevel?: number
  /** The spelling profiles that cover the test's alternative spellings (Section C3.4). */
  readonly profiles?: readonly string[]
  readonly notation?: string
  readonly notations?: readonly string[]
  /** The die values in the order they are drawn: the initial pool, then every die a modifier rolls. */
  readonly rolls?: readonly ReplayedRoll[]
  readonly expectPool?: readonly (number | string)[]
  /** `null` where there is no total (string faces). */
  readonly expectTotal?: number | null
  readonly expectResults?: readonly ExpectedResult[]
  readonly expectPoolSize?: number
  /** The pool holds from `min` to `max` dice, inclusive; `max` null: no upper bound. */
  readonly expectPoolSizeRange?: readonly [number, number | null]
  /** The total lies from `min` to `max`, inclusive; null on either side: no bound there. */
  readonly expectTotalRange?: readonly [number | null, number | null]
  /** A repeated notation gives this many results (Section 6.8.3), each meeting the other `expect*` fields. */
  readonly expectResultCount?: number
  /** Every value in the pool is one of these. */
  readonly expectFaces?: readonly (number | string)[]
  /** No two dice in the pool show the same value. */
  readonly expectDistinct?: true
  /**
   * On a `same` test: every notation MUST be rejected. Without it, the first
   * notation must give a result, so a test cannot pass by comparing errors.
   */
  readonly expectRejected?: true
  /**
   * How many values the implementation draws from its random source. Checked only
   * when the adapter reports `draws`; otherwise the test is skipped, not failed.
   */
  readonly expectDraws?: number
  /** The roll record (Section 10.9.1); a test with one belongs to the Records profile. */
  readonly expectRecord?: RollRecordJson
  /**
   * On a `distribution` test: how many times to roll the notation, with no seed
   * (default 1). The dice of every roll are tallied together, in order.
   */
  readonly samples?: number
  /**
   * On a `seeded` test, and a `distribution` test of the Seeded profile: roll the
   * notation once with each seed from 1 to this, and tally the dice in seed order.
   */
  readonly seeds?: number
  /**
   * On a `distribution` test, what one outcome is: `faces`, a die's value;
   * `pairs`, two successive dice, taken two at a time; `passes`, `passSize`
   * successive dice, as one ordered pass of a draw die (Section 4.4).
   */
  readonly tally?: 'faces' | 'pairs' | 'passes'
  /** On a `passes` tally: how many dice one pass holds. */
  readonly passSize?: number
  /**
   * On a `distribution` test: the relative weight of each of `expectFaces`, in
   * the same order; absent, every face is equally likely.
   */
  readonly expectWeights?: readonly number[]
  readonly note?: string
}

/** Every claim of one spec version and the tests that back them. */
export interface ClaimsFile {
  readonly $schema?: string
  readonly $id?: string
  readonly specVersion: string
  /**
   * The spec text the claims come from, relative to this package: one document,
   * or from RDN 1.0.0 the core document and then RDN Conformance.
   */
  readonly spec: string | readonly string[]
  readonly claims: readonly Claim[]
  /** Ids of claims the spec no longer makes. Never handed out again. */
  readonly retired: readonly string[]
  readonly tests: readonly ClaimTest[]
}
