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
/** One argument of `roll()`: dice notation, or a number of sides for one die. */
type RollArgument<_T = string> = DiceNotation | ExpressionNotation | FateDieNotation | PercentileDie | ZeroBiasNotation | CustomFacesNotation | DrawDieNotation | GeometricDieNotation | number;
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
	/** Geometric die: each die rolls again while it shows its maximum, summing every roll */
	geometric?: true;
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
* The faces shown, for a die with words on it (`2d{fire,ice}`), or `undefined`
* when the dice are numbers and the record's total is worth showing. A sum of
* words means nothing, so show these in place of `record.total`. Word faces take
* no modifiers (RDN Section 4.2), so every die shown counts.
*
* @example
* ```ts
* const [pool] = roll('2d{fire,ice}').rolls
* wordFaces(pool) // ['ice', 'fire']
* ```
*/
declare function wordFaces<T>(record: RollRecord<T>): string[] | undefined;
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
export { NotationLimits, cappedRandom, exceedsLimits, wordFaces };
