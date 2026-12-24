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
* Creates a deterministic random number generator from a seed.
*
* Uses a linear congruential generator (LCG) so the same seed always produces
* the same sequence of numbers in `[0, 1)` — useful for reproducible rolls,
* seeded tests, and replayable sessions.
*
* The modulo is normalized so any integer seed (including negative seeds) yields
* a value in `[0, 1)`. JavaScript's `%` keeps the dividend's sign, so a negative
* seed could otherwise drive the state negative and produce impossible dice
* faces; `((x % m) + m) % m` keeps the state in `[0, m)`.
*
* @param seed - Initial seed value (any integer)
* @returns A `RandomFn` returning pseudo-random numbers in `[0, 1)`
*
* @example
* ```ts
* import { roll } from '@randsum/roller/roll'
* import { createSeededRandom } from '@randsum/roller/random'
*
* const seeded = createSeededRandom(42)
* const result = roll('1d20', { randomFn: seeded })
* ```
*/
declare function createSeededRandom(seed: number): RandomFn;
/**
* Options describing a pre-determined sequence of die values for
* {@link createQueueRandom}.
*/
interface QueueRandomOptions {
	readonly sides: number;
	readonly rolls: readonly number[];
	readonly rerollRolls?: readonly number[];
	readonly explodeRolls?: readonly number[];
	readonly compoundRolls?: readonly number[];
	readonly penetrateRolls?: readonly number[];
	readonly sequenceRolls?: readonly number[];
}
/**
* Creates a deterministic random function from pre-determined die values.
*
* Accepts literal die values (e.g. `[3, 5, 2]`) and returns a `RandomFn` that
* maps each value back to the correct `[0, 1)` range for use with `roll()`.
* Ideal for replaying an exact sequence of rolls.
*
* The roller converts `randomFn()` to a die value via
* `Math.floor(rng() * sides) + 1`, so to produce die value `v` on a die with
* `sides` sides, `rng()` must return `(v - 1) / sides`.
*
* Roll arrays form one queue, consumed in this order (a modifier written earlier
* draws earlier, so list values in the order they are drawn):
*   rolls → rerollRolls → explodeRolls → compoundRolls → penetrateRolls → sequenceRolls
*
* @throws Error if the queue is exhausted before all calls are satisfied
*
* @public Published on the ./random subpath for external replay/audit consumers;
* in-repo, the notation-spec reference adapter and roller's tests use it.
*/
declare function createQueueRandom(options: QueueRandomOptions): RandomFn;
/**
* Creates a random function that replays die values in the order they are drawn,
* whatever die each is for. The roller tells its random source which die it draws
* for (`RandomDie`), so each value maps to the right fraction: on a Fate or
* zero-bias die a value is one of its faces, and on any other die it counts from 1
* (a Custom Faces value is its face's position in the list, from 1).
*
* Unlike {@link createQueueRandom}, one queue serves notation whose dice differ in
* size (`1d20+4dF`, `{1d6,1d8}kh`). A draw dice shuffle asks for no die, so it
* cannot be replayed.
*
* @throws Error when the queue runs out, a value is not a face of its die, or a
*   draw names no die
*/
declare function createReplayRandom(values: readonly number[]): RandomFn;
export { QueueRandomOptions, RandomFn, createQueueRandom, createReplayRandom, createSeededRandom };
