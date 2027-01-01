/**
* Centralized error codes for all RANDSUM errors.
* Use these constants instead of raw strings for consistency.
*/
declare const ERROR_CODES: {
	/** Invalid dice notation syntax */
	readonly INVALID_NOTATION: "INVALID_NOTATION";
	/** Error applying a modifier */
	readonly MODIFIER_ERROR: "MODIFIER_ERROR";
	/** Input validation failed */
	readonly VALIDATION_ERROR: "VALIDATION_ERROR";
	/** General roll execution error */
	readonly ROLL_ERROR: "ROLL_ERROR";
};
/**
* Closed literal union of every RANDSUM error code.
*
* The union is exhaustive: it contains only the codes declared in
* {@link ERROR_CODES}, so consumers can `switch` over an `ErrorCode` and have
* TypeScript verify every case is handled.
*/
type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
/**
* Optional structured context for a RANDSUM error.
*
* Populated by throw sites that know additional details about the failure.
* Consumers may read any of these fields to present richer diagnostics
* (e.g. highlight the offending character in an input, show which option
* field failed validation, log the raw value that triggered the error).
*
* All fields are optional — throw sites only include what they know.
*/
interface ErrorContext {
	/** Dotted path to the offending option field, e.g. `'quantity'`, `'modifiers.drop.lowest'`. */
	readonly path?: string;
	/** The offending value (kept as `unknown` so callers type-narrow before use). */
	readonly value?: unknown;
	/** The notation string associated with the failure, when relevant. */
	readonly notation?: string;
	/** Zero-indexed character offset in the notation string, when known. */
	readonly position?: number;
}
/**
* Base error class for all RANDSUM errors.
* All custom errors in the RANDSUM ecosystem should extend this class.
*
* The class is generic over its `code` type. The roller's own errors use the
* closed {@link ErrorCode} union (so consumers can switch exhaustively), while
* downstream packages that extend `RandsumError` may specialize `Code` with
* their own literal union (e.g. `@randsum/games`'s `SchemaError`). `Code`
* defaults to `string` so a bare `extends RandsumError` can still carry an
* arbitrary code — the honest base type, since a caught `RandsumError` may be
* any subclass.
*/
declare class RandsumError<Code extends string = string> extends Error {
	readonly code: Code;
	readonly context: ErrorContext | undefined;
	constructor(message: string, code: Code, context?: ErrorContext);
}
/**
* Error thrown when a string is not valid dice notation.
*/
declare class NotationParseError extends RandsumError<ErrorCode> {
	readonly suggestion: string | undefined;
	constructor(notation: string, reason: string, suggestion?: string, context?: ErrorContext);
}
declare class ModifierError extends RandsumError<ErrorCode> {
	constructor(modifierType: string, reason: string, context?: ErrorContext);
}
declare class ValidationError extends RandsumError<ErrorCode> {
	constructor(message: string, context?: ErrorContext);
}
declare class RollError extends RandsumError<ErrorCode> {
	constructor(message: string, context?: ErrorContext);
}
interface ComparisonOptions {
	/** Threshold for "greater than" comparisons (strict: roll > N) */
	greaterThan?: number;
	/** Threshold for "greater than or equal to" comparisons (roll >= N) */
	greaterThanOrEqual?: number;
	/** Threshold for "less than" comparisons (strict: roll < N) */
	lessThan?: number;
	/** Threshold for "less than or equal to" comparisons (roll <= N) */
	lessThanOrEqual?: number;
	/** Exact values to match */
	exact?: number[];
}
interface DropOptions extends ComparisonOptions {
	/** Number of highest dice to drop */
	highest?: number;
	/** Number of lowest dice to drop */
	lowest?: number;
}
interface KeepOptions {
	/** Number of highest dice to keep */
	highest?: number;
	/** Number of lowest dice to keep */
	lowest?: number;
}
interface RerollOptions extends ComparisonOptions {
	/** Maximum number of dice rerolled */
	max?: number;
	/** Reroll each matching die once and keep the new result (`ro{..}`) */
	once?: boolean;
}
interface ReplaceOptions {
	/** Value or comparison to match for replacement */
	from: number | ComparisonOptions;
	/** Value to replace matched rolls with */
	to: number;
}
interface UniqueOptions {
	/** Values that are allowed to repeat */
	notUnique: number[];
}
interface CountOptions extends ComparisonOptions {
	/** If true, below-threshold count subtracts from above-threshold count */
	deduct?: boolean;
	/**
	* Conditions that count more than 1 (`#{>=7,10*2}`), by weight, ascending. Every
	* condition is also in the options above; a die counts the largest weight it matches.
	*/
	weights?: CountWeight[];
}
/** The conditions of a Count that carry one weight (RDN 8.8.1). */
interface CountWeight extends ComparisonOptions {
	weight: number;
}
interface ModifierOptions {
	/** Cap roll values to a range */
	cap?: ComparisonOptions;
	/** Drop dice from the result */
	drop?: DropOptions;
	/** Keep dice from the result (complement to drop) */
	keep?: KeepOptions;
	/** Replace specific values */
	replace?: ReplaceOptions | ReplaceOptions[];
	/** Reroll dice matching conditions */
	reroll?: RerollOptions;
	/** Ensure unique values (true or options) */
	unique?: boolean | UniqueOptions;
	/** Exploding dice: add a die on max value, and again while new dice explode */
	explode?: boolean | ComparisonOptions;
	/** Compounding exploding: add to triggering die instead of creating new dice */
	compound?: boolean | number | ComparisonOptions;
	/** Penetrating exploding: subtract 1 from each subsequent explosion */
	penetrate?: boolean | number | ComparisonOptions;
	/** Count dice matching conditions instead of summing */
	count?: CountOptions;
	/** Multiply dice result (before +/- arithmetic) */
	multiply?: number;
	/** Add a fixed value to the total */
	plus?: number;
	/** Subtract a fixed value from the total */
	minus?: number;
	/** Sort the rolls array (display-only, does not affect total) */
	sort?: "asc" | "desc";
	/** Integer divide the total (truncates toward zero) */
	integerDivide?: number;
	/** Modulo the total */
	modulo?: number;
	/** Wild die: compound on max, remove wild + highest on 1 (D6 System) */
	wildDie?: boolean;
	/** Explode through a sequence of die sizes */
	explodeSequence?: number[];
	/** Explode each die once: a new die never explodes */
	explodeOnce?: boolean | ComparisonOptions;
	/** Explode, chaining, until this many new dice are in the pool */
	explodeLimit?: ExplodeLimitOptions;
	/** Total the dice, each matching die counting as its negative value */
	subtractFailures?: ComparisonOptions;
	/** Total the dice, each matching die counting as -1 */
	deductFailures?: ComparisonOptions;
	/** Margin counted down from a target: the target minus the total */
	marginBelow?: number;
}
/** Explode Limit (`!N`, `!N{..}`): at most `limit` new dice, on `on` or the highest face. */
interface ExplodeLimitOptions {
	readonly limit: number;
	readonly on?: ComparisonOptions;
}
/**
* The die-type of a parsed pool. `standard` covers ordinary NdS (and percentile,
* which is d100); the remaining kinds are the special dice whose face semantics
* must survive parsing.
*/
type ParsedDieType = "standard" | "percentile" | "fate" | "custom" | "draw" | "zeroBias" | "coin";
/**
* The result of parsing a dice notation string.
* Similar to RollOptions but with sides always numeric and
* quantity/arithmetic always present.
*/
interface ParsedNotationOptions {
	/** Number of dice to roll */
	quantity: number;
	/** How this roll combines with others */
	arithmetic: "add" | "subtract";
	/** Number of sides on each die */
	sides: number;
	/** Modifiers to apply to the roll */
	modifiers?: ModifierOptions;
	/** Annotation label (e.g., [fire]) */
	label?: string;
	/**
	* The die-type of this pool. Present for special dice (fate, custom faces,
	* draw, zero-bias, percentile) so their semantics are not lost when
	* a notation string is parsed to options; absent (or 'standard') for plain NdS.
	*/
	dieType?: ParsedDieType;
	/** Fate/Fudge variant: 1 (dF, -1..+1) or 2 (dF.2, -2..+2). Only for `dieType: 'fate'`. */
	fateVariant?: 1 | 2;
	/** Raw custom face values (e.g. from `d{fire,ice}`). Only for `dieType: 'custom'`. */
	customFaces?: readonly string[];
}
/**
* Template literal type for dice notation strings.
*
* The quantity is optional (`d20` is accepted as an alias for `1d20`, per
* RDN §4.1), so the leading number may be omitted.
*/
type DiceNotation = `${number | ""}${"d" | "D"}${number}${ModifierSuffix}`;
/**
* Successful validation result.
*/
interface ValidValidationResult {
	/** Indicates successful validation */
	valid: true;
	/** Original input as DiceNotation */
	argument: DiceNotation;
	/** Human-readable descriptions for each roll */
	description: string[][];
	/** Parsed roll options for each roll */
	options: ParsedNotationOptions[];
	/** Notation strings for each roll */
	notation: DiceNotation[];
	/**
	* Present when the rolls combine in a way a sum of them cannot say (parentheses,
	* a pool group, a die times a die): the whole notation, without whitespace or
	* its repeat, as `(1d8+4)*2`. `notation`, `description` and `options` then
	* describe its dice alone, without that arithmetic; roll this to roll it all.
	*/
	expression?: string;
	/** No error on success */
	error: null;
}
/**
* Error information from validation.
*/
interface ValidationErrorInfo {
	/** Description of what's wrong */
	message: string;
	/** The input that failed validation */
	argument: string;
	/**
	* Zero-based character offset where parsing failed (the position of the first
	* unexpected/invalid token). Populated by the single-pass parser.
	*/
	position?: number;
	/**
	* Which check failed: `INVALID_NOTATION` when the string is not notation (or
	* breaks a repeat limit), otherwise the code of the error `roll()` would throw
	* for it, such as `MODIFIER_ERROR` for `2d6L3`.
	*/
	code?: ErrorCode;
}
/**
* Failed validation result.
*/
interface InvalidValidationResult {
	/** Indicates failed validation */
	valid: false;
	/** Original input string */
	argument: string;
	/** Error information */
	error: ValidationErrorInfo;
}
/**
* Result of notation validation.
*/
type ValidationResult = ValidValidationResult | InvalidValidationResult;
/**
* String literal type for percentile dice (d%).
* Equivalent to rolling 1d100.
*/
type PercentileDie = "d%" | "D%" | `${number}${"d" | "D"}%`;
/**
* Fate/Fudge dice notation variants.
*
* - `dF` / `dF.1` — standard Fudge die: faces [-1, 0, 1]
* - `dF.2` — extended Fudge die: faces [-2, -1, 0, 1, 2]
*
* Case-insensitive (dF and DF are equivalent).
*/
type FateDieLiteral = "dF" | "DF" | "df" | "Df" | "dF.1" | "DF.1" | "df.1" | "Df.1" | "dF.2" | "DF.2" | "df.2" | "Df.2";
/**
* Fate/Fudge dice notation with optional quantity prefix.
* Matches patterns like `dF`, `4dF`, `dF.1`, `4dF.2`, etc.
*/
type FateDieNotation = FateDieLiteral | `${number}${FateDieLiteral}`;
/**
* Zero-bias dice notation.
* `zN` rolls a dN with faces 0 to N-1 instead of 1 to N.
* Supports optional quantity prefix: `4z6` = four zero-biased d6s.
*
* Case-insensitive (z6 and Z6 are equivalent).
*/
type ZeroBiasNotation = `${number | ""}${"z" | "Z"}${number}`;
/**
* Custom faces dice notation.
* `d{2,3,5,7}` rolls a die with explicit numeric face values [2,3,5,7].
* `d{fire,ice,lightning}` rolls a die with string face values.
* Mixed faces like `d{1,fire,3}` are treated as all strings.
* Supports optional quantity prefix: `3d{1,1,2,2,3,3}`.
* Numeric faces can include 0 and negative numbers: `d{-1,0,1}`.
*
* Case-insensitive on the `d`.
*/
type CustomFacesNotation = `${"d" | "D"}{${string}}` | `${number}${"d" | "D"}{${string}}`;
/**
* Draw die notation — sampling without replacement.
* `DD6` draws from a d6 pool (faces 1-6, no repeats until exhausted).
* Supports quantity prefix: `3DD6` draws 3 unique values.
*
* Case-insensitive: DD, dd, Dd, dD all work.
*/
type DrawDieNotation = `${"dd" | "DD" | "Dd" | "dD"}${number}` | `${number}${"dd" | "DD" | "Dd" | "dD"}${number}`;
/**
* Valid input types for the roll() function.
*
* @template T - Type for custom dice faces
*
* @example
* ```ts
* roll(20)              // number - d20
* roll("4d6L")          // notation string
* roll("d%")            // percentile (1d100)
* roll("4dF")           // four Fate/Fudge dice
* roll("z6")            // zero-bias d6 (0-5)
* roll("d{2,3,5,7}")    // custom faces
* roll("DD6")           // draw die (no replacement)
* ```
*/
/**
* Notation that opens with a parenthesis, a pool group, a function or a number
* before an operator, or with a die before a parenthesis, group or function
* (RDN 5.3 to 5.5): `(1d8+4)*2`, `{1d20,1d20}kl+5`, `floor(1d20/2)`, `2*1d6`,
* `3+1d6`, `2d8-(1d4)`, `1d20+floor(1d6/2)`.
* `validateNotation` or `roll()` decides whether the rest is valid.
*/
type ExpressionNotation = `${"" | "+" | "-"}(${string}` | `${"" | "+" | "-"}{${string}` | `${"" | "+" | "-"}${FunctionSpelling}(${string}` | `${number}${"*" | "+" | "-" | "%" | "//"}${string}` | `${number | ""}${"d" | "D"}${number}${"+" | "-" | "*" | "%" | "//"}${string}${"(" | "{"}${string}`;
/** One argument of `roll()`: dice notation, or a number of sides for one die. */
type RollArgument<_T = string> = DiceNotation | ExpressionNotation | FateDieNotation | PercentileDie | ZeroBiasNotation | CustomFacesNotation | DrawDieNotation | number;
/**
* The die a draw is for, which the roller passes to its random source: `sides`,
* and on a Fate or zero-bias die its faces in order. The draw picks the face at
* `Math.floor(fraction * sides)`, so a source that replays known values (a
* conformance adapter, a recorded roll) can map each value to its fraction.
* A source that ignores it, such as `Math.random`, is unaffected.
*/
interface RandomDie {
	readonly sides: number;
	readonly faces?: readonly number[];
}
/** A source of random numbers in [0, 1). The roller passes the die it draws for. */
type RandomFn = (die?: RandomDie) => number;
/**
* Configuration options for roll execution.
*/
interface RollConfig {
	/**
	* Custom random function (default: Math.random). Every call must return a
	* number in [0, 1), as Math.random does; `roll()` throws a `RollError` on a
	* value outside that range.
	*/
	randomFn?: RandomFn;
}
/**
* One explosion chain: the die that triggered it and the dice it rolled, in
* order. Each die in `rolls` but the last triggered the one after it (the last
* stops the chain, or hits the depth limit). Compounding modifiers (compound,
* penetrate, the wild die) fold the chain into one die, `to`.
*
* @example
* ```ts
* // 3d6! rolls [6, 2, 6]; the first 6 explodes into a 6 then a 1, the second into a 4:
* // explosions = [{ from: 6, rolls: [6, 1] }, { from: 6, rolls: [4] }]
*
* // 1d6!! rolls [6], compounds a 6 then a 3:
* // explosions = [{ from: 6, rolls: [6, 3], to: 15 }]
* ```
*/
interface ExplosionChain {
	readonly from: number;
	readonly rolls: readonly number[];
	readonly to?: number;
}
/**
* A die expression's parameters as a plain object: its dice, how it combines
* with the others, and its modifiers keyed by name. Output only.
*
* @template T - Type for custom dice faces
*/
interface RollParams<T = string> {
	/** Number of dice */
	quantity: number;
	/** How this roll combines with the others: 'add' or 'subtract' */
	arithmetic: "add" | "subtract";
	/** Its modifiers in object form, keyed by name (`{ drop: { lowest: 1 }, plus: 3 }`) */
	modifiers: ModifierOptions;
	/** Its key among the roll's records: "Roll 1", "Roll 2" and so on */
	key: string;
	/** Numeric sides (always resolved to number) */
	sides: number;
	/** Custom face values if using non-numeric dice */
	faces?: T[];
	/** Numeric face values for dice with non-standard faces (e.g. Fate: [-1,0,1], zero-bias: [0,1,2,...]) */
	numericFaces?: readonly number[];
	/** Draw without replacement (DD notation) */
	draw?: true;
}
/**
* One step of a roll, recorded as it ran: the dice as first rolled, then one
* step per modifier in the order it ran, then the arithmetic. With the record's
* notation and the draws `roll()` returns, the steps say exactly what happened.
*/
type RollStep = {
	readonly kind: "rolls";
	/** The modifier, as `parameters.modifiers` names it; absent on the first step */
	readonly modifier?: keyof ModifierOptions;
	/** Its notation (`L`, `R{1}`), or the die's on the first step (`4d6`) */
	readonly notation: string;
	/** What it did, in words */
	readonly description: string;
	/** The dice it left as they were */
	readonly unchanged: readonly number[];
	readonly removed: readonly number[];
	readonly added: readonly number[];
	/** Dice it changed one for one (reroll, replace, unique), paired */
	readonly replacements?: readonly {
		readonly from: number;
		readonly to: number;
	}[];
	/** Explosions: each die that triggered and the dice its chain rolled */
	readonly explosions?: readonly ExplosionChain[];
	/** The pool after this step, in order */
	readonly pool: readonly number[];
	/**
	* For each die of `pool`, its position in the previous step's pool, or
	* null for a die this step added. A position missing here is a die this
	* step removed; a die whose value differs from the one at its position
	* is a die this step changed.
	*/
	readonly origins: readonly (number | null)[];
	/** On a step that sets the total (Count, Subtract Failures, a margin): the total it left */
	readonly total?: number;
} | {
	readonly kind: "arithmetic";
	readonly modifier: keyof ModifierOptions;
	/** Its notation: `+3`, `*2` */
	readonly notation: string;
	readonly description: string;
	readonly value: number;
};
/** An operator of a roll's arithmetic. */
type RollOperator = "+" | "-" | "*" | "/" | "//" | "%";
/** A value that is not an integer, within a rounding function's argument (RDN 5.4): in lowest terms. */
interface RollFraction {
	readonly numerator: number;
	readonly denominator: number;
}
/**
* A roll's expression as it ran: each node of the notation's tree with the
* value it produced, so the records show how the dice reached the total.
* Every node has its notation as written and its value.
*/
type RollExpression = ({
	/** A die expression: its record is the one whose `parameters.key` is `key` */
	readonly kind: "dice";
	readonly key: string;
} | {
	readonly kind: "number";
} | {
	readonly kind: "negate";
	readonly operand: RollExpression;
} | {
	/** Parentheses, written to group arithmetic */
	readonly kind: "parenthesis";
	readonly operand: RollExpression;
} | {
	readonly kind: "operation";
	readonly operator: RollOperator;
	readonly left: RollExpression;
	readonly right: RollExpression;
} | {
	/** `floor(…)`, `ceil(…)`, `round(…)` or `abs(…)`: its value is an integer */
	readonly kind: "function";
	readonly name: "floor" | "ceil" | "round" | "abs";
	readonly operand: RollExpression;
} | {
	/**
	* A pool group: the members' values form its pool, as `initial`; each of
	* its modifiers is a step over that pool. A member a step removed does
	* not count towards the value.
	*/
	readonly kind: "group";
	readonly members: readonly RollExpression[];
	readonly initial: readonly number[];
	readonly steps: readonly (RollStep & {
		readonly kind: "rolls";
	})[];
}) & {
	/** Its notation as written: `(1d8+4)*2`, `1d8+4`, `4` */
	readonly notation: string;
	/** What it does, in words: `Multiply by 2`; absent on a die expression and a number */
	readonly description?: string;
	/**
	* The value it produced; null only for a die expression with string faces. Within
	* the argument of floor, ceil or round (where `/` divides exactly) it can be a fraction.
	*/
	readonly value: number | RollFraction | null;
};
/**
* Complete record of a single roll execution.
*
* What was rolled, how it reads, its parameters as a plain object, each
* step as it ran, and its totals.
*
* @template T - Type for custom dice faces
*/
interface RollRecord<T = string> {
	/** The argument of `roll()` this record came from */
	argument: RollArgument<T>;
	/** The die expression as notation, with its modifiers */
	notation: DiceNotation;
	/** The die expression in words: the dice, then each modifier */
	description: string[];
	/** The die expression's parameters as a plain object */
	parameters: RollParams<T>;
	/** Die results after modifiers */
	rolls: number[];
	/** Original rolls before modifiers */
	initialRolls: number[];
	/** What happened, step by step: the dice as rolled, each modifier, then the arithmetic */
	steps: RollStep[];
	/**
	* Its total with its sign applied (negative when `parameters.arithmetic` is
	* `'subtract'`), or null for dice with string faces, which have no total
	* (RDN Section 4.2)
	*/
	appliedTotal: number | null;
	/** Custom face results (for non-numeric dice) */
	customResults?: T[];
	/** Annotation label (e.g., "fire" from [fire]) */
	label?: string;
	/**
	* This die expression's total, its own arithmetic included, or null for dice
	* with string faces, which have no total (RDN Section 4.2)
	*/
	total: number | null;
}
/**
* Result from the roll() function.
*
* Contains all roll records, individual results, and the combined total.
*
* @template T - Type for custom dice faces
*
* @example
* ```ts
* const result = roll("4d6L")
* result.total   // => Sum of kept dice
* result.values  // => Array of individual die values
* result.rolls   // => Full roll records with history
* ```
*/
interface RollerRollResult<T = string> {
	/**
	* One record per die expression, in notation order. Each holds its own dice
	* and the arithmetic written on it alone, and `parameters.arithmetic` gives
	* its sign. For a plain signed sum (`1d8-1d4+2`) the records' `appliedTotal`s
	* add up to `total`; arithmetic between die expressions (`1d6*1d6`,
	* `(1d8+4)*2`, a pool group) is not in `rolls`, only in `expressions`, which
	* is the complete record of how the total was reached.
	*/
	rolls: RollRecord<T>[];
	/**
	* Aggregate values — a flat array of individual die results.
	*
	* Numeric pools contribute their actual numbers (`number`); custom-faced
	* pools (`sides: T[]`) contribute their actual face values (`T`).
	*/
	values: (number | T)[];
	/**
	* Combined total of all rolls, or null when the dice have string faces
	* (`2d{hit,miss}`): string faces have no sum, so they report no total
	* (RDN Section 4.2). Read the faces from `values`.
	*/
	total: number | null;
	/**
	* The face each die landed on, in the order drawn, explosions and rerolls
	* included. `roll(sameNotation, { randomFn: createReplayRandom(draws) })`
	* repeats the roll exactly.
	*/
	draws: number[];
	/**
	* How the total was reached: each argument's expression as it ran, in order
	* (one per evaluation of a repeated notation). A die expression in it names
	* its record in `rolls` by key; a repeat's later evaluations have keys of
	* their own (`Roll 1 (2)`).
	*/
	expressions: RollExpression[];
	/**
	* For one notation with a repeat (`4d6Lx6`): each evaluation's records,
	* expression and total, in order. Their totals sum to `total`.
	*/
	evaluations?: {
		readonly rolls: RollRecord<T>[];
		readonly expression: RollExpression;
		readonly total: number | null;
	}[];
}
/**
* Rolls dice according to RANDSUM notation.
*
* Accepts multiple roll arguments and an optional configuration object. Each argument
* is a dice notation string or a number (the sides of one die).
*
* Throws on invalid input.
*
* @typeParam T - Type for custom dice faces. Defaults to `string`.
*   - For standard numeric dice (notation strings or numbers), `values` contains
*     the actual numeric roll values (e.g., `[5, 3, 6]`).
*   - For custom faces (`3d{fire,ice}`), `values` contains the faces themselves.
*
* @param args - One or more roll arguments (notation strings or numbers),
*               optionally followed by a RollConfig object
* @returns The roll's records, values, total (null for string faces), draws and expressions
* @throws NotationParseError for invalid notation, ValidationError for no
*   argument or an argument that is neither notation nor a whole number of
*   sides, RollError for a failure only rolling shows
*
* @example Number (1 die, sides = number)
* ```ts
* const result = roll(20) // 1d20
* ```
*
* @example Notation string
* ```ts
* const result = roll("2d6")
* result.total // => Sum of 2d6
* result.values // => [3, 5] - numeric roll values
* ```
*
* @example Percentile die (d%)
* ```ts
* const result = roll('d%')  // equivalent to roll('1d100')
* result.total // => 1-100
* ```
*
* @example Fate/Fudge dice (dF)
* ```ts
* const result = roll('4dF')   // 4 standard Fate dice (faces: -1, 0, 1)
* const wide = roll('4dF.2')   // 4 wide Fate dice (faces: -2, -1, 0, 1, 2)
* result.total // => -4 to +4
* ```
*
* @example Custom faces
* ```ts
* const result = roll('4d{hit,miss,miss}')
* result.values // => ["hit", "miss", "miss", "hit"] - the faces themselves
* result.total  // => null - string faces have no total (RDN 4.2)
* ```
*
* @example With custom RNG
* ```ts
* const seeded = createSeededRandom(42)
* const result = roll("1d20", { randomFn: seeded })
* ```
*
* ## Config object must be last
*
* The optional `RollConfig` must be the **last** argument. If placed earlier,
* it is treated as a roll argument and fails.
*
* ```ts
* roll('1d20', { randomFn: seeded })     // ✅ config is last
* roll({ randomFn: seeded }, '1d20')     // ❌ config treated as roll arg → error
* ```
*
* @example Multiple rolls
* ```ts
* const result = roll("1d6+3", "3d6")
* // Returns combined total of both rolls
* ```
*
* @example Error handling
* ```ts
* try {
*   const result = roll("invalid notation")
* } catch (e) {
*   e // => NotationParseError
*   e.message // => 'Invalid notation "invalid notation": Unexpected "i" at position 0'
* }
* ```
*/
declare function roll<T = string>(...args: [RollArgument<T>, ...RollArgument<T>[]]): RollerRollResult<T>;
declare function roll<T = string>(...args: [RollArgument<T>, ...RollArgument<T>[], RollConfig]): RollerRollResult<T>;
/** The RDN faceted category of a modifier (Appendix C). */
type ModifierCategory = "Order" | "Clamp" | "Map" | "Filter" | "Substitute" | "Generate" | "Accumulate" | "Scale" | "Reinterpret" | "Dispatch";
/** Validates notation without rolling: valid means `roll()` rolls it. */
declare function validateNotation(notation: string): ValidationResult;
/** Whether a value is valid dice notation. */
declare function isDiceNotation(argument: unknown): argument is DiceNotation;
/**
* Validates a string as DiceNotation, throwing if invalid.
*
* @param input - String to validate
* @returns The input narrowed to DiceNotation
* @throws NotationParseError with the reason, its position and a suggested fix when one is known
*/
declare function notation(input: string): DiceNotation;
declare function validateInteger(value: number, name: string): asserts value is number;
declare function validateRange(value: number, min: number, max: number, name: string): void;
declare function validateNonNegative(value: number, name: string): void;
declare function validateFinite(value: number, name: string): void;
/** A token's category: a modifier's verb (Appendix C), or `Core` and `Special` for dice and syntax. */
type ModifierCategory2 = ModifierCategory | "Core" | "Special";
type TokenCategory = ModifierCategory2 | "unknown";
interface Token {
	readonly text: string;
	/** The key of the token's entry in `@randsum/roller/docs`. */
	readonly key: string;
	readonly category: TokenCategory;
	readonly start: number;
	readonly end: number;
	readonly description: string;
}
/**
* Splits notation into tokens that cover it end to end, each with its docs key,
* category and description. Never throws.
*/
declare function tokenize(notation: string): readonly Token[];
/**
* Suggests a corrected spelling of invalid notation.
*
* A suggestion is always valid notation that differs from the input and keeps
* every part of the roll. When no such spelling is known there is none, rather
* than a guess that rolls something else.
*
* @param notation - Invalid notation to check
* @returns Suggested correction, or undefined if no suggestion
*/
declare function suggestNotationFix(notation: string): string | undefined;
export { ComparisonOptions, CountOptions, CustomFacesNotation, DiceNotation, DrawDieNotation, DropOptions, ERROR_CODES, ErrorCode, ErrorContext, ExplodeLimitOptions, ExplosionChain, ExpressionNotation, FateDieNotation, KeepOptions, ModifierCategory2 as ModifierCategory, ModifierError, ModifierOptions, NotationParseError, PercentileDie, RandomDie, RandomFn, RandsumError, ReplaceOptions, RerollOptions, RollArgument, RollConfig, RollError, RollExpression, RollFraction, RollOperator, RollParams, RollRecord, RollStep, RollerRollResult, Token, TokenCategory, UniqueOptions, ValidationError, ValidationErrorInfo, ValidationResult, ZeroBiasNotation, isDiceNotation, notation, roll, suggestNotationFix, tokenize, validateFinite, validateInteger, validateNonNegative, validateNotation, validateRange };
