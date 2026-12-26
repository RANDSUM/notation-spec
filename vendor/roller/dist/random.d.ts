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
* The same seed always gives the same sequence of numbers in `[0, 1)`, for
* reproducible rolls, seeded tests and replayable sessions, and nearby seeds
* (1, 2, 3...) give unrelated sequences. The seed is mixed by SplitMix32 into
* the state of sfc32, a small fast generator that passes PractRand and
* TestU01's BigCrush, and each number joins two of its 32-bit outputs, so it
* has 53 random bits. It is not cryptographically secure.
*
* Any number is a seed: it is truncated to an integer, and integers beyond 32
* bits and negative ones are mixed in whole.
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
* Creates a random function that replays die values in the order they are drawn,
* whatever die each is for. The roller tells its random source which die it draws
* for (`RandomDie`), so each value maps to the right fraction: on a Fate or
* zero-bias die a value is one of its faces, and on any other die it counts from 1
* (a Custom Faces value is its face's position in the list, from 1).
* One queue serves notation whose dice differ in size (`1d20+4dF`,
* `{1d6,1d8}kh`). A roll's `draws` is such a queue:
* `roll(notation, { randomFn: createReplayRandom(result.draws) })` repeats it.
* A draw dice shuffle asks for no die, so it cannot be replayed.
*
* @throws RollError when the queue runs out, a value is not a face of its die, or a
*   draw names no die
*/
declare function createReplayRandom(values: readonly number[]): RandomFn;
export { RandomFn, createReplayRandom, createSeededRandom };
