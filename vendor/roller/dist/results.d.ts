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
}
type ModifierConfig = number | number[] | boolean | "asc" | "desc" | ComparisonOptions | CountOptions | DropOptions | KeepOptions | ReplaceOptions | ReplaceOptions[] | RerollOptions | ExplodeLimitOptions | UniqueOptions;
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
	/** Multiply final total (after all other modifiers) */
	multiplyTotal?: number;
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
* Template literal type for dice notation strings.
*
* The quantity is optional (`d20` is accepted as an alias for `1d20`, per
* RDN §4.1), so the leading number may be omitted.
*/
type DiceNotation = `${number | ""}${"d" | "D"}${number}${ModifierSuffix}`;
/**
* Configuration options for a dice roll.
*
* @template T - Type for custom dice faces (defaults to string)
*/
interface RollOptions<T = string> {
	/** Number of dice to roll (default: 1) */
	quantity?: number;
	/** How this roll combines with others: 'add' or 'subtract' (default: 'add') */
	arithmetic?: "add" | "subtract";
	/** Number of sides, or array of custom face values */
	sides: number | T[];
	/** Modifiers to apply to the roll (drop, reroll, explode, etc.) */
	modifiers?: ModifierOptions;
	/**
	* Optional identifier for this roll in multi-roll expressions.
	* Default keys are auto-generated as "Roll 1", "Roll 2", etc.
	*/
	key?: string | undefined;
	/**
	* Optional annotation label for this roll (e.g. `"fire"` from `2d6[fire]`).
	* Carried through to the roll record; does not affect the numeric result.
	*/
	label?: string | undefined;
}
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
* Geometric die notation: roll dN again while it shows N, summing every roll.
* `g6` rolls a d6, and again on each 6; the result is the sum of the rolls.
* Supports quantity prefix: `3g6` performs 3 independent geometric rolls.
*
* Case-insensitive: g6 and G6 are equivalent.
*/
type GeometricDieNotation = `${"g" | "G"}${number}` | `${number}${"g" | "G"}${number}`;
/**
* Valid input types for the roll() function.
*
* @template T - Type for custom dice faces
*
* @example
* ```ts
* roll(20)              // number - d20
* roll("4d6L")          // notation string
* roll({ sides: 6, quantity: 4 })  // options object
* roll("d%")            // percentile (1d100)
* roll("4dF")           // four Fate/Fudge dice
* roll("z6")            // zero-bias d6 (0-5)
* roll("d{2,3,5,7}")    // custom faces
* roll("DD6")           // draw die (no replacement)
* ```
*/
/**
* Notation that opens with a parenthesis, a pool group or a number before an
* operator, or with a die before a parenthesis or group (RDN 8.7, 8.10):
* `(1d8+4)*2`, `{1d20,1d20}kl+5`, `2*1d6`, `3+1d6`, `2d8-(1d4)`.
* `validateNotation` or `roll()` decides whether the rest is valid.
*/
type ExpressionNotation = `${"" | "+" | "-"}(${string}` | `${"" | "+" | "-"}{${string}` | `${number}${"*" | "+" | "-" | "%" | "//"}${string}` | `${number | ""}${"d" | "D"}${number}${"+" | "-" | "*" | "%" | "//"}${"(" | "{"}${string}`;
type RollArgument<T = string> = RollOptions<T> | DiceNotation | ExpressionNotation | FateDieNotation | PercentileDie | ZeroBiasNotation | CustomFacesNotation | DrawDieNotation | GeometricDieNotation | number;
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
* Record of a single modifier's effect on the dice pool.
*
* `added` and `removed` represent the frequency difference between
* the dice pool before and after this modifier ran — values that
* appear more frequently in the new pool go to `added`, less frequently to `removed`.
*
* @example
* ```ts
* // Roll [3, 5, 2, 6], drop lowest 1 (removes 2):
* // log = { modifier: 'drop', options: { lowest: 1 }, added: [], removed: [2] }
*
* // Roll [1, 4, 4, 6], reroll 1 (becomes 3):
* // log = { modifier: 'reroll', options: {...}, added: [3], removed: [1] }
*
* // Roll [2, 4, 6], explode on 6 (adds a 5):
* // log = { modifier: 'explode', options: true, added: [5], removed: [] }
* ```
*/
interface ModifierLog {
	/** Name of the modifier that was applied */
	modifier: string;
	/** Configuration used for this modifier */
	options: ModifierConfig | undefined;
	/** Values that were added by this modifier */
	added: number[];
	/** Values that were removed by this modifier */
	removed: number[];
	/** Paired replacements for modifiers that do 1:1 substitution (e.g. unique, reroll, replace) */
	replacements?: readonly {
		readonly from: number;
		readonly to: number;
	}[];
	/** Explosion modifiers: each die that triggered, and the dice its chain rolled */
	explosions?: readonly ExplosionChain[];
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
* Intermediate state during modifier processing.
*/
interface NumericRollBonus {
	/** Current roll values */
	rolls: number[];
	/** History of modifier applications */
	logs: ModifierLog[];
}
/**
* Fully resolved parameters for a single roll.
*
* Contains all information needed to execute and describe the roll.
*
* @template T - Type for custom dice faces
*/
interface RollParams<T = string> extends Required<Omit<RollOptions<T>, "sides" | "label">> {
	/** Numeric sides (always resolved to number) */
	sides: number;
	/** Custom face values if using non-numeric dice */
	faces?: T[];
	/** Numeric face values for dice with non-standard faces (e.g. Fate: [-1,0,1], zero-bias: [0,1,2,...]) */
	numericFaces?: readonly number[];
	/** Draw without replacement (DD notation) */
	draw?: true;
	/** Geometric die: each die rolls again while it shows its maximum, summing every roll */
	geometric?: true;
	/** Original input argument */
	argument: RollArgument<T>;
	/** Human-readable description of the roll */
	description: string[];
	/** Dice notation string */
	notation: DiceNotation;
	/** Annotation label (e.g., "fire" from [fire]) */
	label?: string;
}
/**
* Complete record of a single roll execution.
*
* Contains the input parameters, raw rolls, modifier history,
* and final computed results.
*
* @template T - Type for custom dice faces
*/
interface RollRecord<T = string> {
	/** Original input argument */
	argument: RollParams<T>["argument"];
	/** Dice notation string */
	notation: RollParams<T>["notation"];
	/** Human-readable description */
	description: RollParams<T>["description"];
	/** Full roll parameters */
	parameters: RollParams<T>;
	/** Die results after modifiers */
	rolls: number[];
	/** Original rolls before modifiers */
	initialRolls: number[];
	/** Logs from each modifier application */
	modifierLogs: NumericRollBonus["logs"];
	/** Total including arithmetic modifiers */
	appliedTotal: number;
	/** Custom face results (for non-numeric dice) */
	customResults?: T[];
	/** Annotation label (e.g., "fire" from [fire]) */
	label?: string;
	/** Final total for this roll */
	total: number;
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
	/** Individual roll records */
	rolls: RollRecord<T>[];
	/**
	* Aggregate values — a flat array of individual die results.
	*
	* Numeric pools contribute their actual numbers (`number`); custom-faced
	* pools (`sides: T[]`) contribute their actual face values (`T`).
	*/
	values: (number | T)[];
	/** Combined total of all rolls */
	total: number;
	/**
	* For one notation with a repeat (`4d6Lx6`): each evaluation's records and
	* total, in order. Their totals sum to `total`.
	*/
	evaluations?: {
		readonly rolls: RollRecord<T>[];
		readonly total: number;
	}[];
}
/**
* The dice a modifier took away, in the order they went: dropped dice, and the
* first faces of rerolled ones. Show them struck through beside `record.rolls`,
* the dice that count.
*
* @example
* ```ts
* const [pool] = roll('4d6L').rolls
* removedDice(pool) // [2]
* ```
*/
declare function removedDice(record: RollRecord): number[];
/**
* The faces shown by the dice that count, for a die with words on it
* (`2d{fire,ice}`), or `undefined` when the record's total is worth showing: the
* dice are numbers, or a modifier counts them (`4d{fire,ice}S{2}`). A sum of
* words means nothing, so show these in place of `record.total`.
*
* @example
* ```ts
* const [pool] = roll('2d{fire,ice}').rolls
* wordFaces(pool) // ['ice', 'fire']
* ```
*/
declare function wordFaces<T>(record: RollRecord<T>): string[] | undefined;
/**
* The most a roll's dice could have shown: each pool's quantity times its
* sides, less the fewest a subtracted pool can take away. Modifiers and flat
* numbers are left out. Daggerheart adds this to a critical's damage.
*
* @example
* ```ts
* const damage = roll('2d8+3')
* damage.total + diceMaximum(damage) // critical damage
* ```
*/
declare function diceMaximum(result: RollerRollResult | readonly RollRecord[]): number;
/** How large a notation a public surface (a bot, an API) accepts. */
interface NotationLimits {
	/** Most dice in any one pool. */
	readonly maxDice?: number;
	/** Most dice in the whole roll: every pool, times its repeats. */
	readonly maxTotalDice?: number;
	/** Most pools, counting each repeat (`x6` makes six). */
	readonly maxPools?: number;
	/** Most sides on any die. */
	readonly maxSides?: number;
	/** Longest notation string. */
	readonly maxLength?: number;
}
/**
* Why `notation` is over `limits`, in a sentence, or `undefined` when it is
* within them. Check before `roll()`. It reads what the notation asks
* for, not the dice explosions and rerolls add: cap those with `cappedRandom`.
* Notation that does not parse is left to `validateNotation`.
*
* @example
* ```ts
* exceedsLimits('500d6', { maxDice: 100 }) // 'At most 100 dice in a pool.'
* ```
*/
declare function exceedsLimits(notation: string, limits: NotationLimits): string | undefined;
/**
* A random source for `roll()` that throws a `RollError` after `maxDraws`
* draws, so exploding and rerolled dice cannot run away. Make a new one for
* each roll.
*
* @example
* ```ts
* roll('4d6!', { randomFn: cappedRandom(10_000) })
* ```
*/
declare function cappedRandom(maxDraws: number, randomFn?: RandomFn): RandomFn;
export { NotationLimits, cappedRandom, diceMaximum, exceedsLimits, removedDice, wordFaces };
