import type { ConformanceLevels, ConformanceVector } from './types'

/** The four conformance levels (spec Section 10), each a superset of the one before. */
export const LEVELS: readonly { readonly level: 1 | 2 | 3 | 4; readonly name: string }[] = [
  { level: 1, name: 'Core' },
  { level: 2, name: 'VTT Baseline' },
  { level: 3, name: 'Extended' },
  { level: 4, name: 'Full' }
]

const LEVEL_KEYS = ['level1_core', 'level2_vtt', 'level3_extended', 'level4_full'] as const

/** The non-error vector ids a level requires, from a file's `conformanceLevels`. */
export function idsForLevel(levels: ConformanceLevels, level: number): readonly number[] {
  const key = LEVEL_KEYS[level - 1]
  if (key === undefined) throw new RangeError(`There is no conformance level ${level}`)
  return levels[key]
}

/**
 * Derive `conformanceLevels` from each vector's `conformanceLevel`: a level requires its
 * own vectors and every lower level's (Sections 10 and 11.4), and error vectors are
 * required at every level. The vectors file stores the result; this checks it.
 */
export function levelsOf(vectors: readonly ConformanceVector[]): ConformanceLevels {
  // A vector of a spelling profile is required only with the profile (Section C4).
  const upTo = (level: number): number[] =>
    vectors
      .filter(v => !v.expectedError && v.profiles === undefined && v.conformanceLevel <= level)
      .map(v => v.id)
  return {
    level1_core: upTo(1),
    level2_vtt: upTo(2),
    level3_extended: upTo(3),
    level4_full: upTo(4),
    errorCases: vectors.filter(v => v.expectedError).map(v => v.id)
  }
}

/** True when `profiles` is absent or names a spelling profile in `spellings` (Section C3.4). */
export function spellingClaimed(
  profiles: readonly string[] | undefined,
  spellings: readonly string[]
): boolean {
  return profiles === undefined || profiles.some(p => spellings.includes(p))
}

/**
 * The result vectors a level requires of an implementation that claims
 * `spellings`: the level's own, and those of the claimed spelling profiles at
 * or below the level.
 */
export function requiredIds(
  file: {
    readonly vectors: readonly ConformanceVector[]
    readonly conformanceLevels: ConformanceLevels
  },
  level: number,
  spellings: readonly string[] = []
): readonly number[] {
  const spelled = file.vectors
    .filter(
      v =>
        !v.expectedError &&
        v.profiles !== undefined &&
        v.conformanceLevel <= level &&
        spellingClaimed(v.profiles, spellings)
    )
    .map(v => v.id)
  return [...idsForLevel(file.conformanceLevels, level), ...spelled]
}

/**
 * Where a spec version puts what the runner cites: the conformance levels'
 * anchor (badges link to it), the section on claiming conformance, and the one
 * on comparing results. RDN 1.0.0 moved the last two to RDN Conformance.
 */
export function sectionsOf(specVersion: string): {
  readonly levelsAnchor: string
  readonly claiming: string
  readonly comparing: string
} {
  return Number(specVersion.split('.')[0]) >= 1
    ? { levelsAnchor: '#11-conformance-levels', claiming: 'Section C2', comparing: 'Section C4' }
    : {
        levelsAnchor: '#10-conformance-levels',
        claiming: 'Section 10.6',
        comparing: 'Section 11.3'
      }
}
