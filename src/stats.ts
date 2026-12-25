/**
 * Pearson's chi-squared goodness-of-fit test, for the claim tests that check an
 * implementation's random source (spec Section 11.3.3).
 */

/** The natural log of the gamma function, by the Lanczos approximation (g = 7, n = 9). */
function logGamma(x: number): number {
  const c = [
    0.9999999999998099, 676.5203681218851, -1259.1392167224028, 771.3234287776531,
    -176.61503916999186, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6,
    1.5056327351493116e-7
  ]
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x)
  const z = x - 1
  const sum = c.slice(1).reduce((acc, ci, i) => acc + ci / (z + i + 1), c[0] ?? 0)
  const t = z + 7.5
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(sum)
}

/** The lower regularized gamma function P(a, x), by its series (for x < a + 1). */
function lowerSeries(a: number, x: number): number {
  const state = { term: 1 / a, sum: 1 / a, n: 1 }
  while (Math.abs(state.term) > Math.abs(state.sum) * 1e-16 && state.n < 10000) {
    state.term *= x / (a + state.n)
    state.sum += state.term
    state.n += 1
  }
  return state.sum * Math.exp(-x + a * Math.log(x) - logGamma(a))
}

/** The upper regularized gamma function Q(a, x), by its continued fraction (for x >= a + 1). */
function upperFraction(a: number, x: number): number {
  const tiny = 1e-300
  const s = { b: x + 1 - a, c: 1 / tiny, d: 1 / (x + 1 - a), h: 1 / (x + 1 - a), i: 1 }
  while (s.i < 10000) {
    const an = -s.i * (s.i - a)
    s.b += 2
    s.d = an * s.d + s.b
    if (Math.abs(s.d) < tiny) s.d = tiny
    s.c = s.b + an / s.c
    if (Math.abs(s.c) < tiny) s.c = tiny
    s.d = 1 / s.d
    const delta = s.d * s.c
    s.h *= delta
    s.i += 1
    if (Math.abs(delta - 1) < 1e-16) break
  }
  return Math.exp(-x + a * Math.log(x) - logGamma(a)) * s.h
}

/**
 * The probability that a chi-squared variable with `df` degrees of freedom is at
 * least `x` (the upper tail) and at most `x` (the lower tail).
 */
export function chiSquaredTails(
  x: number,
  df: number
): { readonly upper: number; readonly lower: number } {
  if (x <= 0) return { upper: 1, lower: 0 }
  const a = df / 2
  const half = x / 2
  if (half < a + 1) {
    const lower = lowerSeries(a, half)
    return { upper: 1 - lower, lower }
  }
  const upper = upperFraction(a, half)
  return { upper, lower: 1 - upper }
}

/** The test's outcome: the statistic, its degrees of freedom and both tail probabilities. */
export interface ChiSquared {
  readonly statistic: number
  readonly df: number
  readonly upper: number
  readonly lower: number
}

/**
 * Pearson's statistic for `observed` counts against `expected` counts (the same
 * length, the same total), with its tail probabilities.
 */
export function chiSquared(observed: readonly number[], expected: readonly number[]): ChiSquared {
  const statistic = observed.reduce((sum, o, i) => {
    const e = expected[i] ?? 0
    return sum + (o - e) ** 2 / e
  }, 0)
  const df = observed.length - 1
  return { statistic, df, ...chiSquaredTails(statistic, df) }
}

/**
 * A run fails a distribution test when its statistic lies in the upper tail, or
 * (from `LOWER_TAIL_DF` degrees of freedom) the lower tail, with probability
 * below this (Section 11.3.3): a source too far from the expected counts, or too
 * close to them to be random.
 */
export const SIGNIFICANCE = 1e-6

/** Every outcome is expected at least this many times (Section 11.3.3). */
export const MIN_EXPECTED = 50

/**
 * The lower tail is checked only with at least this many degrees of freedom
 * (Section 11.3.3). Counts are whole numbers, so a fair source hits the expected
 * counts exactly far more often than the continuous distribution says: a coin
 * flipped 6000 times shows exactly 3000 heads about one run in a hundred, where
 * the continuous lower tail is 0. With five degrees of freedom or more, and every
 * outcome expected at least 50 times, that chance is about one in a million at
 * worst, and far less at the counts the claim tests use.
 */
export const LOWER_TAIL_DF = 5
