# @randsum/notation-spec — the RDN specification

## Overview

The home of the RANDSUM Dice Notation spec, its conformance vectors, its claims and claim tests, and the `rdn-conformance` runner, published to npm as `@randsum/notation-spec`. This repository is the source of truth for all of them: spec changes are made, tested and released here. RANDSUM/randsum consumes the published package (its site renders the spec at notation.randsum.dev, and its roller runs this suite in CI), and so does every other implementation, such as RANDSUM/randsum-rs. `README.md` is written for roller authors.

- `spec/v<version>.md` — the specification. RANDSUM/randsum's `apps/site` renders it from the published package. Edit a version in place for a revision: bump `revision` in the front matter and add a row to Section 1.5 and to `CHANGELOG.md`. Add a new file only for a new version.
- `vectors/v<version>.json` — the conformance vectors, hand-edited. `conformanceLevels` is stored, and `__tests__/vectors.test.ts` fails unless it equals `levelsOf(vectors)` (`src/levels.ts`), so a vector's `conformanceLevel` is the only place its level is decided. notation.randsum.dev serves the file verbatim at `/conformance/v<version>.json` (its `$id`), from RANDSUM/randsum's `apps/site/src/pages/spec/conformance/[file].ts`; a new version's file needs adding to that page's `FILES` there.
- `schema/conformance.schema.json` — JSON Schema for the vectors file, served at `/conformance/conformance.schema.json`. The vectors test holds every field to it.
- `lexicon/v<version>.json` — the notation's vocabulary as data, for implementations to generate their lexer from (RANDSUM/randsum-rs, the roller rewrite in RANDSUM/randsum): every token Appendix F derives, its operand as ABNF and as a Unicode-mode regular expression, its feature, conformance level and section, and Appendix C's faceted records. Hand-edited; `__tests__/lexicon.test.ts` checks it against Appendix C, Appendix F, Table 8.9 and Table 10.1, and tokenizes every valid vector with a lexer built from it alone, so a spec edit that changes a token, level or record fails there until the lexicon follows. `schema/lexicon.schema.json` describes it. Its `$id` is `/conformance/lexicon-v<version>.json` on notation.randsum.dev, which needs adding to RANDSUM/randsum's `apps/site/src/pages/spec/conformance/[file].ts` `FILES`.
- `claims/v<version>.json` — every claim of the spec text (`claims`, one per sentence, table row, example line or ABNF rule of the normative text, with ids such as `6.5.2#4`), how each is checked (`check`: `test`, `declaration` or `document`, with a `reason` on the last two), and the claim tests (`tests`, ids from 10001) that run through the adapter. Each test's `conformanceLevel` is the highest lexicon level of its notations (`testLevel` in `src/lex.ts`, the lexer generated from the lexicon, which the runner also uses to name each notation's features); `__tests__/claims.test.ts` fails when one is off, and `__tests__/layers.test.ts` checks that the reference roller limited to Levels 1 to N conforms at exactly Level N. It is the claim registry for every implementation: roller's own spec tests in RANDSUM/randsum cite the same ids. `schema/claims.schema.json` describes it; notation.randsum.dev serves both at `/conformance/claims-v<version>.json` and `/conformance/claims.schema.json`. `src/claims.ts` runs and judges the tests; `scripts/claims-extract.ts` splits the spec into claims and `scripts/claims-sync.ts` keeps the file in step with it.
- `src/runner.ts` — `runConformance()`, `judge()` and `score()`: the protocol types, the comparison rules (spec Section 11.3, including the `unseeded` checks) and level scoring. `src/cli.ts` is the bin: it bundles the latest vectors file and drives an adapter process over JSON Lines.
- `examples/randsum-roller/` — the reference adapter. `evaluate.ts` maps a request onto `roll()` from `@randsum/roller` (a devDependency, `file:./vendor/roller`, used only here and in tests); `adapter.ts` is its stdio loop. `examples/skeleton/adapter.py` is the starting point the README offers other languages.

`src/types.ts` is the vectors' TypeScript shape. Keep it, the schema and the spec's Section 11.3 field list in step.

## Tests

Every claim of the spec text is backed by a claim test or marked `declaration` or `document` with a `reason`. After editing `spec/`, run `bun scripts/claims-sync.ts` and then `bunx biome format --write claims`; for each new claim it lists, add a claim test to `claims/v<version>.json` citing it, or mark it. `__tests__/claims.test.ts` fails until each claim marked `test` is cited, and runs every claim test through the reference adapter. A claim test checks only what any implementation shows through the adapter. RANDSUM/randsum's roller also backs every claim with its own tests, which may check internals; once a release here adds claims, its `packages/roller/__tests__/spec/coverage.test.ts` fails until they are backed there too.

`__tests__/runner.test.ts` runs every vector through the reference adapter and requires Level 4, which is the spec's claim for `@randsum/roller` (Section 11.5). `__tests__/cli.test.ts` runs the built bin with `node` against both adapters, so it needs `bun run build` first (it builds if `dist/cli.js` is missing).

## The reference roller

The reference adapter runs against `vendor/roller/`, a build of `@randsum/roller` from a RANDSUM/randsum commit, not from npm, because a spec change can need a roller change before roller is released. `bun run vendor:roller -- --ref <ref>` (`scripts/vendor-roller.ts`) clones RANDSUM/randsum at the ref (default `main`), builds roller and writes `vendor/roller/`. A spec change that needs a roller change goes in two pull requests: the roller change in RANDSUM/randsum first, then here the spec change with `vendor/roller/` refreshed to that commit.

## CI and releases

`.github/workflows/ci.yml` runs `check` (build, typecheck, Biome, every test against the vendored roller; required) and `roller-main`, which builds roller from RANDSUM/randsum's current main and runs `rdn-conformance --level 4 --require-claims --descriptions --seeded` against it (every level and every profile), on every push, pull request and daily. `roller-main` is not required, since the two repositories change in separate pull requests, but a red run means spec and roller disagree.

`.github/workflows/release.yml` runs after CI on main once its `check` job passes; `roller-main` does not gate it, since it is red between a spec release and the roller change that follows. To release, raise `version` in `package.json` and add the version's entry to `CHANGELOG.md` in the pull request; the workflow publishes any version npm does not have yet with npm Trusted Publishing (environment `npm`, no token). It also tags each new spec revision `v<version>-rev.<n>` from the newest spec file's front matter, with a GitHub release carrying the standalone binaries from `scripts/build-binaries.ts`. Never run `npm publish` by hand.

## Commands

```bash
bun run build       # bunup → dist/index.js + dist/cli.js (ESM), then chmod +x
bun run build:binaries   # bun build --compile → dist-bin/rdn-conformance-<os>-<arch> for every platform (`-- --host` for just this one)
bun run lint        # biome ci .
bun run vendor:roller -- --ref main   # rebuild vendor/roller from RANDSUM/randsum
bun run test        # bun test --parallel --randomize
bun run typecheck   # bun check
node dist/cli.js --require-claims --descriptions --seeded -- bun examples/randsum-roller/adapter.ts   # vectors, claim tests and every profile against roller
```
