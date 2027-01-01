# @randsum/notation-spec

## 0.12.0

### Minor Changes

- RDN 1.0.0 is the newest version: the runner bundles its vectors and claims, so `rdn-conformance` with no `--vectors` or `--claims` runs 1.0.0. The 0.15.0 files stay in the package; `--vectors vectors/v0.15.0.json --claims claims/v0.15.0.json` runs them. `LEXER` is 1.0.0's lexer, `LEXER_0_15` reads 0.15.0 files, and `LEXERS` holds both (`LEXER_1_0` is gone).
- The reference roller (`vendor/roller/`) is RANDSUM/randsum@04dc9f8, `@randsum/roller` implementing RDN 1.0.0, and passes Level 4 with Records, Descriptions, Seeded and every spelling profile. Its adapter gives `function` record nodes and no `multiplyTotal`.
- Reports cite the sections of the version they run: for 1.0.0 the badge links to `#11-conformance-levels`, and the notes cite RDN Conformance Sections C2 and C4 (0.15.0 keeps Sections 10 and 11.3). The report's tables are two characters wider, so `rpg-dice-roller spellings` no longer runs into its status.
- CI's `roller-main` job claims every spelling profile too.

## 0.11.3

### Patch Changes

- Spelling profiles in the runner (RDN Conformance 1.0.0 Section C3.4): a vector or claim test with `profiles` is required only when one of them is claimed, with `--spellings foundry,d20` on the command line or `spellings` in `RunOptions` and `ClaimsOptions`. A spelling an implementation accepts but answers wrongly still fails. `conformanceLevels` in `vectors/v1.0.0.json` no longer lists the spelled vectors, as Section C4 says; `requiredIds` and `spellingClaimed` are exported, and `ConformanceVector` and `ClaimTest` gain `profiles`.

## 0.11.2

### Patch Changes

- Partial conformance statements work for RDN 1.0.0 vectors: the runner judged each feature with the 0.15.0 lexicon only, so a run of the 1.0.0 files listed no features. It now picks the lexicon of the vectors file's version.
- RDN 1.0.0 drafts: RDN Conformance says "the alternative spellings of Section 9 of [RDN]" where it said "Table 8.9's spellings", and names Appendix CA for the badges where a broken "Section ??10.7" stood (claims `C2#13` and `C5#19` replace `C2#11` and `C5#1`). Vector 209, `4d6L2K3`, backs the Implementer's Guide's example of Keep counting the dice left after a Drop.

## 0.11.1

### Patch Changes

- The runner compares RDN 1.0.0's `function` record nodes by their `name`, `operand` and `value`; it compared only their `kind`, so any function node passed. `RecordNode` gains the `function` kind and the `/` operator, and a node's value may be a `RecordFraction` (`numerator`, `denominator`), as Section C3.1 and the conformance schema already said; `RecordValue` and `RecordFraction` are exported.

## 0.11.0

### Minor Changes

- The package ships a draft of RDN 1.0.0 beside 0.15.0, from the January 2027 audit, so implementations can build against it. The runner still bundles 0.15.0; `rdn-conformance --vectors vectors/v1.0.0.json --claims claims/v1.0.0.json` runs the 1.0.0 files. 1.0.0 becomes the bundled version once the reference roller implements it.
  - The specification is split into three documents: the core (`spec/v1.0.0.md`: lexical structure, expressions, dice, conditions, modifiers, alternative spellings, errors, levels, grammar and classification), RDN Conformance (`spec/conformance/v1.0.0.md`: claims, profiles, vectors, the adapter protocol, claim and randomness tests, the lexicon) and the informative Implementer's Guide (`spec/guide/v1.0.0.md`).
  - New: the functions `floor`, `ceil`, `round` and `abs`, with exact division `/` inside the first three (Level 3); weighted counts, `#{>=7,10*2}` (Level 4); reserved letters, symbols and names, so later versions and dialects never change a valid notation (Section 4.5); dialects declared as `name:` at the start of a notation, with overlay files and a registry in the lexicon (Appendix C).
  - Changed: Keep Middle moves to Level 4; the other tools' spellings belong to no level and are claimed as spelling profiles (`foundry`, `roll20`, `d20`, `rpg-dice-roller`) beside one, each at the level of the RDN form it stands for; a one-member pool group takes no Keep or Drop; `**` and geometric dice (`gN`) are retired and reserved.
  - `lexicon/v1.0.0.json` records each token's `since` and, for a retired token, `retired` and `replacedBy`; each spelling's `origins`; the `reserved` characters; and the registered `dialects`. `schema/dialect.schema.json` describes an overlay, and `dialects/caith/v1.0.0.json` is the first.
  - `vectors/v1.0.0.json` has 208 vectors: the 180 of 0.15.0, with `**` and `gN` now errors, Keep Middle at Level 4 and spellings tagged with `profiles`, and 28 new ones for functions, weighted counts, one-member groups and reserved characters. Records gain a `function` node and fractions.
  - `claims/v1.0.0.json` takes its claims from the core and RDN Conformance (ids such as `C3.4#2` and `conformance-abstract#1`), with 1,474 claim tests.
  - `src/lex.ts` builds a lexer from either lexicon (`createLexer`), which reads functions, skips retired tokens and names the spelling profiles a notation uses. `__tests__/rdn-1.0.test.ts` holds the 1.0.0 files to the 1.0.0 text.

## 0.10.3

### Patch Changes

- RDN 0.15.0 revision 3, from the January 2027 audit of where features meet. Stated: a Keep of more dice than the pool holds when it runs keeps every die, and a positional Drop of more empties it (6.5.4, 6.7.1, Appendix B); `L` and `H` are one modifier for repeats, while Keep and Keep Middle run where written (6.9); a pool group's positional Drop takes fewer than its members, and Section 6.9's rules apply to a group (8.10); a repeat that adds up adds a record step, a repeated flag one (10.9.1); an annotation names the last die expression before it (6.8.2); an explosion triggers on the die's largest face, and `1d1W` takes the maximum branch (6.5.6, 6.5.10); every condition user and its bare integer (5, 5.3); an integer face's written form (4.2); crossed Cap bounds (6.4.2); a coin call on a value no coin shows (4.5.4). Changed: modifiers on string faces MUST be rejected (4.2); whitespace inside braces only in a pool group (8.2); a bare condition after any brace-less explosion spelling MUST be rejected (8.9); `xNc` takes an operator (8.9); the Count overlap rule holds in deduct mode only (6.6.2); partial conformance counts result vectors only (10.6). Added: the description of an Explode Sequence with no sizes (Table 10.3). Corrected: Table 8.9.1's `DN` row (Drop lowest), Appendix A's Margin of Success and Multiply Total rows, the ABNF precedence comment, Table 10.1's Level 2 row, and Appendix G's stale error row for vector 100. Table 8.9.1 gains `!rr<3`, `ec` and `s`, and d20's floored `//`. No vector changes.
- Claim tests 11119 to 11153 back the new claims; 25 reworded claims are retired and their tests re-pointed.
- The package's tests check that each Appendix G row gives its vector's notation and says error exactly when the vector expects one.
- `vendor/roller` moves to RANDSUM/randsum a650fe1 (PR 1572: the Keep and Explode Sequence fixes).

## 0.10.2

### Patch Changes

- The reference adapter (`examples/randsum-roller/evaluate.ts`) reports every field as `roll()` returns it. It answered `total: null` for any die with string faces whatever the roller returned, which hid a roller that summed them against Section 4.2; it now sends the roller's own total, and fails a roller that gives anything but a number or `null`. Only the roller's own errors (`RandsumError`) answer as a rejection: any other exception, and any result it cannot map (a record naming no pool, a face position past the faces, a modifier with no spec name, a missing or extra expression), throws, so the runner fails that request rather than counting a crash as a rejected notation. It no longer supplies a pool group's first description when the roller gives none, and a replay that runs short, or draws a value that is no face of its die, is told apart by the random source itself rather than by the error's wording.
- `examples/skeleton/adapter.py` asks adapters to do the same: report what the roller returned and nothing it did not, and answer `error` only for a rejection.
- Claim tests 10198 (`2d{1,2,3}H`) and 19060 (`d{1,2,3}`) expect a total from 1 to 3, and 10213 (`d{1,2,3}!!{3}`) a total of at least 1: numeric faces sum like any die's (4.2#10). New claim tests 11117 (`2d{1,2,3}H`) and 11118 (`2d{-2,0,5}+3`) pin the totals of numeric faces under a modifier and under arithmetic.
- `vendor/roller` moves to RANDSUM/randsum a38edb9 (the roller 11.0.0 changes), whose `total` is `null` for string faces.

## 0.10.1

### Patch Changes

- Accept tests check their results. 345 of the 349 `accept` claim tests passed on any result, which showed only that the notation was accepted; each now states what the spec text says the result shows: the pool's size or a range of sizes, its faces, distinct values, the total or a range of totals, and for a repeat the number of results (`8DD6` gives 8 values of 1 to 6 totalling 24 to 32, `6DD6` six distinct values totalling 21, `4d6x2x3` six results, `4dF` a total from -4 to 4). `ClaimTest` and the claims schema gain `expectPoolSizeRange`, `expectTotalRange` (inclusive `[min, max]`, `null` for no bound) and `expectResultCount`, which `judgeTest` checks. An accept test with no expectation now fails the package's own tests unless its `note` says why.
- Claims 13.3#4, 13.3#5, 13.3#9, 13.3#12 and 13.5#3 (rendering, interpolation, display and logging of annotation and face text) are `declaration`, not `test`: no adapter answer can show them. Claim tests 10779 to 10783 still back the other claims they cite.
- RDN 0.15.0 revision 2: Section 11.5 names `createReplayRandom` and `createSeededRandom`, which `@randsum/roller/random` exports, in place of `createQueueRandom`; Section 8.7's table describes `**N` as a postfix over everything written before it (Section 6.7.6), not as the lowest precedence; Table 8.9.1 lists `/`, which RDN rejects and other tools read as division. The `**N` row is claim 8.7#33, retiring 8.7#14, backed by claim tests 10465, 20026 and 20027. No normative change, and no vector changes.
- `rdn-conformance --version` prints the package version and the RDN version, and every report starts with both (`rdn-conformance: @randsum/notation-spec 0.10.1, RDN 0.15.0`). A file given with `--vectors` or `--claims` is checked for its shape first, and one that is not a vectors or claims file stops the run with a usage error naming what is wrong.
- The npm package no longer ships `examples/randsum-roller/`, which imports the runner's source and the vendored roller, neither of which the package holds; `examples/skeleton/` still ships.
- README.md names RDN 0.15.0 and its files (it named 0.14.0), and explains the package version and the RDN version.
- The package's tests validate every vectors, claims and lexicon file against its JSON Schema with Ajv (a devDependency).
- Releases publish with `--ignore-scripts`, after the build, so the full suite does not run again with the publishing token in reach, and check that Node 24's npm is new enough for Trusted Publishing instead of installing a floating npm 11. CI gains a workflow lint (actionlint and zizmor), job timeouts, and an issue opened when the scheduled `roller-main` run fails; the repository gains `SECURITY.md` and Dependabot.
- `scripts/vendor-roller.ts` refuses a RANDSUM/randsum commit that is not on main (squash merges leave a branch's commits off it, so the recorded commit could not be found), unless `--allow-unmerged` is given, and records the full commit sha.

## 0.10.0

### Minor Changes

- RDN 0.15.0 accepts more of other dice tools' spellings, each an alias of an RDN modifier (Table 8.9, Level 4): `ro` and `roc` (Reroll Once), `pl`/`plN` and `ph`/`phN` (Drop lowest and highest), `pc` (Drop the dice that match), `ec` (Explode), `rac` (Explode, at most one new die, `!1{c}`), `!`, `!!` and `!p` followed by an operator and a number (`4d6!>4`, `4d6!!=6`, `4d6!p>=5`), `miN` and `maN` (Cap), bare `s` (Sort ascending) and a bare condition after a die expression or pool group (`4d6>=4`, Count). A number alone after `!`, `!!` or `!p` keeps its RDN meaning, so those take their operator. An explosion spelling with an exact face past the die's sides is an error (`1d6e7`, `1d6ra7`, `1d6!=7`), and so is a bare condition straight after an explosion that ends without braces (`4d6!o>4`), which could be read either way. Section 8.9.1 (informative) lists forms that other tools read another way (`#` and `//` as comments, a floored `%`, `**` as a power, a looping `r`, `kN` as keep lowest, `!N` as a threshold, `1d20>=10` against the total). Claim tests 11061 to 11116 back the new claims; 10934 (`4d6ro{}`) and 11036 (`4d6sb`) change notation, since `4d6ro` and `4d6sx` are now valid. The lexicon gains the operand `comparison` and the rules `alt-reroll-once`, `alt-e`, `alt-ra`, `alt-explode-compare`, `alt-compound-compare`, `alt-penetrate-compare`, `alt-drop-match`, `alt-sort` and `alt-target`. No vector changes.
- RDN 0.15.0 states partial conformance (Section 10.6), the statement `rdn-conformance` prints when a claim does not hold: "RDN 0.15.0 partially conformant: Plus, Minus, Multiply, Modulo", naming each feature whose result vectors and claim tests, with only standard dice and Plus, Minus and Multiply beside it, all pass. It is not a conformance claim and carries no badge.
- `vendor/roller` moves to a RANDSUM/randsum build that reads the new spellings.

## 0.9.0

### Minor Changes

- RDN 0.14.0: the Seeded profile (Section 10.9.3), for implementations that roll from a seed. The same notation and seed give the same result, and different seeds give independent results; the spec fixes no generator. A claim test request may carry `seed` (0 to 4294967295) beside `random: true`, and `rdn-conformance --seeded` checks the profile and claims it beside the level, as in "with Records, Descriptions and Seeded".
- Randomness tests (Section 11.3.3): claim tests of kind `distribution` roll a notation with the implementation's own random source and check its dice by Pearson's chi-squared test, failing the upper tail below one in a million, and the lower tail too from five degrees of freedom (below that, whole-number counts hit the expected ones exactly too often). They send no seed, so they test the source unseeded rolls use, and roll at most 1000 dice at a time. They cover each face of standard, percentile, Custom Faces (weighted by duplicates), Fate, Extended Fudge, zero-bias and coin dice, successive dice two at a time, rerolled dice, and every ordering of a draw die's pass. Claims 4.1#3, 4.1#6, 4.2#3, 4.2#6, 4.2#7 and 4.4#10, which were declared, are now tested. Tests of kind `seeded`, and distribution tests across seeds 1 to N, check the Seeded profile: the same seed gives the same roll after other seeds, no two seeds give the same roll, and neighboring seeds give independent dice. The library exports `chiSquared`, `chiSquaredTails`, `SIGNIFICANCE`, `MIN_EXPECTED`, `LOWER_TAIL_DF`, `isSeededTest` and `seededProfile`; `ClaimTest` gains `samples`, `seeds`, `tally`, `passSize` and `expectWeights`, and `VectorRequest` gains `seed`.
- `vendor/roller` moves to the RANDSUM/randsum commit whose `createSeededRandom` mixes the seed (SplitMix32 into sfc32): its old linear congruential generator rolled the same first `1d6` for seeds 0 to 19, and fails the new Seeded tests.
- Partial conformance: when a claim does not hold, `rdn-conformance` ends with a feature table and a statement such as "RDN 0.13.0 partially conformant: Plus, Minus, Multiply, Integer Divide". Each lexicon feature is judged on the vectors and claim tests that use it with nothing but Level 1 arithmetic on standard dice beside it, counted as passed, rejected or wrong; the features that pass all of theirs make the statement. `ConformanceSummary` gains `features` (`FeatureSummary[]`) and `partial`. The lexicon lexer moves from `scripts/lex.ts` to `src/lex.ts`.

### Patch Changes

- `rdn-conformance` starts the adapter again when it times out or exits mid-run, up to 20 times a run, so one notation an implementation hangs or crashes on fails only its own vector, not every later one. A timed-out adapter is killed, since a late answer would be read as the next request's. An adapter that never answers is not restarted.
- A pool with the right dice in another order still fails, and its reason now ends "the same dice in a different order", to tell that apart from different dice. The library exports `poolMismatch`.

## 0.8.2

### Patch Changes

- Claim test 20155 (`4d6D{>=3,>=5}`) expected the description "Drop dice showing 5 or more", taken from a reference roller that kept the last bound written; by Section 10.9.2 (rev. 2) it reads "Drop dice showing 3 or more", as its own pool shows. Corrected, with claim tests 20158 to 20161 for each operator written widest-last. `vendor/roller` moves to the RANDSUM/randsum commit that fixes the roller. No spec or vector changes.

## 0.8.1

### Patch Changes

- A Descriptions claim test (20100 to 20151) is a Records test too: with `--records` alone, `rdn-conformance` now checks its record, leaving each step's description out, and the Records profile counts it, so an implementation that claims Records without Descriptions is held to those 52 records as well. With `--descriptions`, the Records profile counts the test by its record alone, so a wrong description fails only Descriptions. `TestOutcome` gains `recordsCheck`, and `judgeTest` takes a `described` argument (default true).
- RDN 0.13.0 revision 2 states what the reference implementation and vector 72 already did: in a step's description a condition operator written more than once reads once, with its widest bound (`{>4,>2}` reads `showing more than 2`, `C{>5,>3}` reads `Cap dice at 3`). Claim 10.9.2#49 (the Cap row) is retired for 10.9.2#54, and claims 10.9.2#52 and #53 are new, with claim tests 20152 to 20157. No vector changes.

## 0.8.0

### Minor Changes

- RDN 0.13.0 adds the Descriptions profile (Section 10.9.2), claimed with Records: each step of a roll record, a pool group's steps included, gives a `description`, the canonical English sentence of Table 10.3 (`Roll 4 6-sided dice`, `Reroll dice showing less than 3`, `Drop the lowest die`, `Total each member`). An implementation's own interface may word or translate them freely; through the adapter it gives the table's words. A claim reads "RDN 0.13.0 Level 2 (VTT Baseline) conformant, with Records and Descriptions". Every step of the 130 expected records gains `description`, allowed by the vectors schema; 52 new claim tests (20100 to 20151) back the new claims. `rdn-conformance --descriptions` checks them, and the Records profile with them; without it descriptions are ignored, so Records adapters pass as before. `judge`, `runConformance` and `runClaims` take `{ descriptions: true }`; the library adds `descriptionsProfile`, `hasDescriptions`, `hasDescriptionsIn` and `isDescriptionsTest`. No notation changes meaning, and no expected pool, total, record or error changes. 0.12.0 stays published.

## 0.7.0

### Minor Changes

- RDN 0.12.0 adds conformance profiles, claimed beside a level, and the first of them, Records (Section 10.9.1): with each result an implementation gives a roll record, the roll's expression tree with every node's value, and for each die expression the dice as rolled and one step per modifier, with the pool after it, where each die was before it, and the total where the step sets one. A claim reads "RDN 0.12.0 Level 2 (VTT Baseline) conformant, with Records". The 130 vectors the reference implementation replays gain `expectedRecord` (a repeat's `expectedResults` a `record` each), described by the vectors schema; 29 new claim tests (20071 to 20099) carry `expectRecord`. `rdn-conformance --records` checks them and prints the profile with the level; without it, records are not checked and claim tests of the profile are reported as not checked, so adapters written for 0.11.0 pass as before. No notation changes meaning, and no expected pool, total or error changes. `judge`, `runConformance` and `runClaims` take an options argument (`{ records: true }`), and `recordDifference` compares two records. 0.11.0 stays published.

## 0.6.0

### Minor Changes

- `rdn-conformance` ends every run with a conformance report for the level you claim: `--level`, or without it the highest level the vectors reach. It shows each layer of the spec (Levels 1 to 4, and the notation every level must reject) with its vectors and claim tests, the spec version's conformance profiles (add-ons such as roll records, claimed at any level; RDN 0.11.0 defines none yet, and `summarize` takes their results as `ProfileResult`s), the declaration claims your conformance claim must state, and either the claim with its badge or the reasons it does not hold. `--json` adds it as `summary`; the library exports `summarize` and `formatSummary`.
- Claim tests are scoped by level. Each test in `claims/v0.11.0.json` has a `conformanceLevel`, the highest level (Table 10.1) of any feature its notations use, taken from the lexicon and checked by the tests. A claimed level requires the tests at or below it, and reject tests at every level, as error vectors are; so a Level 2 implementation can now pass `--require-claims --level 2`, where before it had to pass every Level 4 claim test. `runClaims` and `judgeTest` take the claimed level (default 4, every test required).
- Section 10.6 is enforced: above the claimed level, a vector or claim test that an implementation rejects is reported as unsupported, but one it answers with a wrong result fails the claim, since a feature supported beyond a level must behave as specified. `LevelOutcome` gains `wrongAbove`, and `VectorOutcome` marks a rejected result vector with `rejected`.
- The runner refuses a vectors file and a claims file of different spec versions (exit 2), so `--vectors vectors/v0.10.0.json` needs `--claims` for 0.10.0 or `--no-claims`.
- The badge Markdown links to the spec version it names (`/v/<version>/#10-conformance-levels`), as Section 10.7 asks.

## 0.5.0

### Minor Changes

- The package publishes the RDN lexicon, `lexicon/v0.11.0.json` (exported as `@randsum/notation-spec/lexicon/v0.11.0.json`), with its JSON Schema at `schema/lexicon.schema.json`. It lists every token the grammar derives, with its operand as ABNF and as a regular expression, its feature, conformance level and section, the exceptions that settle overlapping tokens, and Appendix C's records, so an implementation can generate its lexer from data. Its tests check it against Appendix C, Appendix F, Table 8.9 and Table 10.1, and tokenize every valid vector with a lexer built from the file alone.
- Claim test 10427 now writes its zero divisor as `00`. It wrote `02`, which Section 8.4 reads as 2, so it expected an error the spec does not require.

## 0.4.0

### Minor Changes

- [#1543](https://github.com/RANDSUM/randsum/pull/1543) [`afc38d7`](https://github.com/RANDSUM/randsum/commit/afc38d7f158e68d8254729a4f9b1d5d6a7f0a1a6) Thanks [@alxjrvs](https://github.com/alxjrvs)! - RANDSUM moves to RDN 0.11.0: arithmetic follows the usual precedence, and the notation gains parentheses, pool groups, coins and five modifiers, so rolls written for Foundry VTT read as they do there.
  
  **Breaking: precedence.** `*`, `//` and `%` now bind tighter than `+` and `-`: `2d6+3*2` is the sum plus 6 (it was (sum + 3) × 2), and `1d6-7//2` is 1 - 3. Write `(2d6+3)*2` for the old meaning. `**` still multiplies everything before it, so `2d6+3**2` is unchanged. An operator may now repeat (`2d6*2*3`, `2d6+1*2+3`), and `notationToOptions` folds a die expression's arithmetic into one constant (`1d20+5-2` gives `{ plus: 3 }`). An options object's arithmetic keys still run in key order.
  
  **New notation.** Parentheses and a leading operand (`(1d8+4)*2`, `2*1d6`, `-(1d6+2)`, `1d6*1d4`); pool groups that keep, drop or count whole rolls (`{4d6,3d8}K`, `{1d20,1d20}kl+5`); coins (`4dc`, with the call `c`/`c0`/`c1`); Explode Once `!o`, Explode Limit `!N`, Subtract Failures `sf{...}`, Deduct Failures `df{...}` and Margin Below `ms{<N}`, with the options keys `explodeOnce`, `explodeLimit`, `subtractFailures`, `deductFailures` and `marginBelow`. Foundry's `xo`, `x5=10`, `sf`, `df` without `cs` and `ms<N` now read as those modifiers instead of being errors. Whitespace may surround an operator, a parenthesis, a brace or a comma (`1d20 + 5`). A divisor that evaluates to 0 (`1d6//(1d2-1)`) throws a `RollError`. When dice combine in a way their sum cannot say (parentheses, a pool group, a die times a die), `validateNotation` adds `expression`, the whole notation without whitespace, since its per-die `notation`, `description` and `options` leave that arithmetic out; the MCP `validate` tool adds it to the description. Notation written from an options object keeps its key-order meaning, with parentheses where needed (`{ plus: 3, multiply: 2 }` is `(1d6+3)*2`).
  
  **Spec.** RDN 0.11.0 states all of this, with vectors 137 to 180 and claim tests for every new claim; vectors 67, 70, 81, 100, 115 to 118 and 123 changed. 0.10.0 stays published. `rdn-conformance` runs the 0.11.0 vectors and claims.

- [#1543](https://github.com/RANDSUM/randsum/pull/1543) [`afc38d7`](https://github.com/RANDSUM/randsum/commit/afc38d7f158e68d8254729a4f9b1d5d6a7f0a1a6) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The conformance suite now checks every claim of the specification, not only the vectors. `claims/v0.10.0.json` lists each claim of RDN 0.10.0 (1,011 of them) with how it is checked: 826 by claim tests that any implementation can run through its adapter, 26 for the implementation to declare (such as how evenly it maps random values to faces) and 159 that describe the document. `rdn-conformance` runs the claim tests after the vectors and reports each claim; `--require-claims` makes a failing claim test fail the run, `--no-claims` skips them and `--claims <file>` reads another file. The vectors still decide the level, and an adapter written for earlier versions works unchanged: the new optional request fields `random` and `seedSides` and response field `draws` are described in the README.
  
  RDN 0.10.0 revision 4 states that a Fate or Zero-Bias die's vector values are the faces shown, as vectors 5, 34 and 90 already used, and adds Section 11.3.2 on claim tests. No vector changes.

## 0.3.2

### Patch Changes

- [#1539](https://github.com/RANDSUM/randsum/pull/1539) [`f0c4dfd`](https://github.com/RANDSUM/randsum/commit/f0c4dfd3355bb7fa430ff4deef71602ebafe246b) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The MIT licence names its copyright holder as "Alex Jarvis and the RANDSUM contributors", as the notation specification does. The licence terms are unchanged.

- [#1538](https://github.com/RANDSUM/randsum/pull/1538) [`b8f8d0c`](https://github.com/RANDSUM/randsum/commit/b8f8d0c872d9057f6ad13314b48c38a43b850597) Thanks [@alxjrvs](https://github.com/alxjrvs)! - RDN 0.10.0 revision 3 corrects one sentence of Section 6.9: it said Margin of Success may come between the repeats of Plus or Minus, which the rule that arithmetic comes last already rules out. It now says only Plus and Minus commute. No vector or roll changes.

## 0.3.1

### Patch Changes

- [#1534](https://github.com/RANDSUM/randsum/pull/1534) [`730f1d5`](https://github.com/RANDSUM/randsum/commit/730f1d5283a0a7b0e159dbe34fd2e8c923c2b212) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `rdn-conformance` no longer crashes without a report when an adapter closes its input partway through a run; it fails the remaining vectors instead.

- [#1537](https://github.com/RANDSUM/randsum/pull/1537) [`310d54e`](https://github.com/RANDSUM/randsum/commit/310d54ed475c66b0396952b9f4302fbcacb3bc65) Thanks [@alxjrvs](https://github.com/alxjrvs)! - RDN 0.10.0 revision 2: a standards review of the specification text. Security Considerations is now its own section (13), with Internationalization Considerations (12), a Copyright Notice and references split into normative and informative. Leftover wording from the old fixed priority order is corrected to written order, the grammar derives vector 112 (`5d10x10cs>=8`) and settles overlapping tokens by longest match, and `dF.1` is stated as required at Level 3. No existing vector's expected result changes.
  
  The revision also tightens what counts as valid notation, and the roller follows it. These used to roll and are now errors:
  
  - **Control characters in labels.** Annotation text (`[fire]`) and Custom Faces labels (`d{a,b}`) can no longer hold a control character (tab included), a line break (including U+2028 and U+2029) or a Unicode noncharacter. `2d6[a\nb]` and `d{a,\tb}` throw; spaces, accented letters, emoji and right-to-left text still work.
  - **Unicode spaces are not whitespace.** Only space, tab, carriage return and line feed are trimmed from the ends of a notation. A byte order mark or a no-break space (`'\uFEFF2d6'`, `'4d6L\u00A0'`) is now an error instead of being silently removed, and `suggestNotationFix` offers the cleaned-up notation.
  - **Ill-formed strings.** A notation string holding a lone UTF-16 surrogate is rejected.
  - **A bound on the whole roll.** One `roll()` call may ask for at most 1,000,000 dice across its arguments, pools and repeats (`10000d6x100` is the most), and `validateNotation` reports a notation over it as invalid. A roll whose explosions, rerolls or geometric dice would draw more than 1,000,000 random values throws a `RollError`.
  
  The vectors file gains error vectors 127 to 136 for these rules.
  
  The `rdn-conformance` runner now reads adapter responses line by line on line feeds only, so an adapter that writes U+2028 or U+2029 unescaped (which JSON allows) stays in step under Bun.

## 0.3.0

### Minor Changes

- [#1530](https://github.com/RANDSUM/randsum/pull/1530) [`b380779`](https://github.com/RANDSUM/randsum/commit/b38077956bd60dd434f99617f4f1332d53639f40) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Modifiers now run in the order you write them, the way Foundry VTT and most dice tools apply them, and RANDSUM reads Foundry's dice notation as written. The notation spec moves to RDN 0.10.0.
  
  **Breaking: written order.** `4d6L!` drops the lowest die and then explodes; `4d6!L` explodes and then drops. `2d6+3*2` is (sum + 3) × 2. Every modifier on the dice still runs before any modifier on the total, and arithmetic (`+`, `-`, `*`, `//`, `%`, `**`) must be written last, as Foundry requires: `4d6L+2` rolls, and `4d6+2L` is now an error. An options object's modifiers run in its key order, with the same rule: `{ drop: { lowest: 1 }, explode: true }` drops first. `**` now runs where it is written, like `*`. Notation that would not roll as written is now an error too: a modifier written twice with another between (`4d6!L!`, `2d6+1*2+3`), and a drop by condition after a drop by position (`4d6HD{>5}`; write `4d6D{>5}H`). A wild die written after a drop or keep (`5d6LW`; write `5d6WL`) is an error too, since the drop could remove it. A Keep followed by a Drop that would leave no dice, such as `2d20K1H`, now throws when rolled. An options object that lists a total modifier before `count`, such as `{ plus: 2, count: { greaterThan: 3 } }`, now throws a `ModifierError`, since the count would replace it: put `count` first. It also throws when a negative `plus` and a `minus` are not next to each other (`{ plus: -2, multiply: 2, minus: 1 }`), because notation could only write that as a split repeat: merge them into one `plus`, or keep them together. The `@randsum/ui` roller keys place each modifier where it rolls as written: a count before the total modifiers, a drop beside the drops already there; a key that would make the notation stop rolling does nothing. The `description` and `notation` of a roll list the modifiers in the order they run.
  
  **Foundry VTT spellings.** `kh` keeps the highest dice, so `2d20kh1` rolls advantage; it used to keep the lowest. Foundry's `d`, `dl`, `dh`, `r`, `rr`, `x`, `min`, `max`, `cs`, `cf`, `df`, `even`, `odd` and `ms` read as the RANDSUM modifiers that do the same thing, and a roll's notation shows the RANDSUM form. Foundry modifiers RANDSUM has no equivalent for (`xo`, `x5=10`, `sf`) are an error. A trailing `xN` is still the repeat operator; an `xN` with more notation after it is Foundry's explode on N. A brace-less `R` is Foundry's reroll once (`4d6R<3`); RANDSUM's recursive reroll still takes braces (`4d6R{<3}`).
  
  **Spec.** RDN 0.10.0 states written order (Section 6.3) and the Foundry spellings (Section 8.9), with vectors 108 to 126; 0.9.0 stays published. `rdn-conformance` runs the 0.10.0 vectors.

## 0.2.0

### Minor Changes

- [#1516](https://github.com/RANDSUM/randsum/pull/1516) [`eec4683`](https://github.com/RANDSUM/randsum/commit/eec4683318ab8cb092b7ba1bb1783ea7b803b173) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `require()` works, from Node 20.19 and in bundlers. The packages are still ESM only; their exports no longer hide behind the `import` condition.

## 0.1.1

### Patch Changes

- [#1391](https://github.com/RANDSUM/randsum/pull/1391) [`66edbb8`](https://github.com/RANDSUM/randsum/commit/66edbb8c47bfc1205e5fa53317fceb4f44c8a96d) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Roller, games and MCP fixes from the core audit.
  
  - **Unique exemptions repeat.** `U{...}` lets the listed values repeat (spec 6.5.3), so `3d2U{1}` and `7d6U{1}` now roll instead of throwing. A pool is rejected only when it has fewer distinct faces than dice and no exempt value is one of its faces: `7d6U` and `7d6U{7}` still throw. Custom faces count distinct values, so `3d{1,1,2}U` is rejected up front instead of failing after 99 rerolls.
  - **Modifier errors read once.** A modifier's error was wrapped twice ("Modifier error for "unique": Modifier error for "unique": ...") and lost its context. It now propagates as thrown, and a non-RANDSUM error (a bug) is no longer reported as a `ModifierError`.
  - **`validateNotation` means it rolls.** Notation that parses but cannot roll (`2d6L3`, `3d2U`, `1d6R{7}`, `99999d6`) was reported valid. It is now invalid with the reason `roll()` would give, and the invalid result has a new optional `error.code` (`INVALID_NOTATION`, or for example `MODIFIER_ERROR`). The MCP `validate` tool inherits this, and `@randsum/ui`'s field shows the modifier's reason.
  - **Geometric dice.** Their description said they roll until a 1 and count the rolls, and left out the quantity; it now reads `Roll 3g6 (geometric: roll again on each 6, summing all rolls)`. A geometric die now takes only total modifiers (`+`, `-`, `*`, `//`, `%`, `**`): `g6L` or `3g6#{>6}` throws "Pool modifiers are not supported on geometric dice", because a geometric pool holds every roll, not one value per die. Spec 0.9.0 rev. 5 states the rule (Section 4.3) and adds error vectors 60 and 61. It also corrects Section 4.6: Custom Faces dice may take a quantity.
  - **Error class names** survive minification: `constructor.name` is `ModifierError`, `SchemaError` and so on, not a single letter.
  - **Game inputs.** Generated `roll()` functions checked an integer input only when it was already a number, so an untyped caller's `pbta({ stat: '3' })` rolled a total of 9300 and `pbta({})` rolled `2d6+NaN`. A required integer is now always checked, and an optional one whenever it is given. A bare value where an input object is expected (root-rpg `roll(2)`) throws `SchemaError` instead of silently using defaults.
  - **Codegen.** `generateCode` rejects the `markDice`/`keepMarked` modify ops, which it never implemented, instead of generating a roll without the filter. Refreshing remote tables now applies `dataPath`.
  - **MCP.** The `roll` tool reports invalid notation with the `INVALID_NOTATION` code.

- [#1373](https://github.com/RANDSUM/randsum/pull/1373) [`d6c00e9`](https://github.com/RANDSUM/randsum/commit/d6c00e9304ff6b16248647721dc88bc1396f7d05) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The spec's home is https://notation.randsum.dev/. The runner's badge Markdown, the vectors' `$id` and `$schema`, and the package homepage point there, and the MCP tool descriptions link the spec at its new address. The old randsum.dev URLs redirect.

- [#1435](https://github.com/RANDSUM/randsum/pull/1435) [`dee0718`](https://github.com/RANDSUM/randsum/commit/dee0718c6bf5b249c8ccd9db51833c041a6c9700) Thanks [@alxjrvs](https://github.com/alxjrvs)! - README: point to the standalone `rdn-conformance` binaries on each RANDSUM/notation-spec release, for running the vectors without Node.js.

- [#1430](https://github.com/RANDSUM/randsum/pull/1430) [`aeaeb4d`](https://github.com/RANDSUM/randsum/commit/aeaeb4d5365a5a154764f8bc0f3cb04723a9e91f) Thanks [@alxjrvs](https://github.com/alxjrvs)! - RDN 0.9.0 revision 6, and the roller brought into line with it.
  
  An audit of the notation spec against its grammar, vectors and the roller found places where the roller dropped part of a notation without a word, or disagreed with the text. The roller now does what the spec says:
  
  - **Drop keeps pool order.** `4d6L` on [6, 1, 3, 2] gives [6, 3, 2], as `4d6K3` always did; it used to sort the survivors. Among equal values the earliest die is removed, for `L`, `H`, `K` and `kl` alike.
  - **Rejected instead of half-read:** a count on Reroll Once (`4d6ro{1}2`), a zero Reroll count (`4d6R{1}0`), Keep highest with Keep lowest (`4d6K2kl`), zero or zero-padded sides on special dice (`z0`, `g0`, `DD0`, `z06`), junk in `U{...}` and `!s{...}` (`4d6U{a}`, `4d6!s{4,}`), `KM0`, `K03`, and an operand too large to hold exactly.
  - **Accepted, as the grammar reads:** `4d6!!!` (Compound then Explode), `4d6!sa` (Explode then Sort), a Count modifier in each pool (`2d6S{3}+2d6S{3}`), and reroll low or high (`4d6R{<2,>5}`), which used to throw "Impossible comparison".
  - **Condition lists are alternatives.** An operator written twice keeps the wider bound (`D{>2,>4}` drops everything above 2) instead of the last one written.
  - **Reroll's limit counts dice rerolled**, so `max: 1` with `once` rerolls one die. Its description reads "(up to 2 dice)".
  - **Unique** examines its last allowed reroll before giving up.
  - **Repeats** are limited by their product: `1d6x1000x1000` is rejected.
  - Options with Explode beside Compound, Penetrate or a sequence render notation that reads back (`4d6!!!p!`); they used to throw "Generated notation is invalid".
  
  `@randsum/notation-spec` gains vectors 62 to 105 (several pools, whitespace, conditional Drop and Explode, counts and depths, Wild Die, Inflation and Reduction, negative totals, modifier order against notation order). A response answers several pools as one pool in notation order. The runner now fails an `error` that arrives with a result or with an empty message, and a total on string faces.

- [#1432](https://github.com/RANDSUM/randsum/pull/1432) [`03f4193`](https://github.com/RANDSUM/randsum/commit/03f4193fb78c5655b892847eb9c93d119cf6eff5) Thanks [@alxjrvs](https://github.com/alxjrvs)! - RDN 0.9.0 revision 7, closing what the revision 6 audit left open.
  
  - `validateNotation().notation` keeps the die and the annotation it was given: `z6` is echoed as `1z6`, `d{a,b}` as `1d{a,b}`, `2d6+3[fire]` with its label. It used to hand back `1d6`, which rolls a different die.
  - A roll whose pool value or total passes `Number.MAX_SAFE_INTEGER` throws `RollError` in place of returning a rounded or infinite number.
  - Count's deduct mode rejects every pair of conditions that would make one value both a success and a failure, such as `#{>=3,<8}`, not only `>=` with `<=`.
  - Cap describes `C{>=5}` as "No Rolls greater than 5", which is what it does.
  - The conformance vectors cover the repeat operator: a vector's `expectedResults` and an adapter's `results` hold the pool and total of each evaluation (vectors 106 and 107).

Package releases are added above this line. Specification revisions are listed in Section 1.5 of the spec and below.

## Specification revisions

- **0.9.0 rev. 7** (2026-11-22): the items the rev. 6 audit left open. A repeated notation has vectors: `expectedResults` on a vector and `results` from an adapter hold each evaluation's pool and total (11.3), with vectors 106 and 107. Count's deduct mode rejects any pair of conditions that makes a value both a success and a failure (6.6.2). A pool value or total that is not an exact integer MUST be an error (9.4). A canonical form MUST re-parse to the same roll (11.5).
- **0.9.0 rev. 6** (2026-11-20): audit of the text, grammar, vectors and reference implementation. Stated for the first time: the order of authority among prose, grammar, vectors and reference implementation (1.3); pool order after Drop and Keep, the tie rule and die-by-die rolling (6.5.1); the Reroll limit (6.5.2); Unique's order (6.5.3); Keep highest with Keep lowest is an error (6.9); the committed choice among `!` forms (8.3); whitespace (8.2); repeat products and exact operands (9.4). Corrected: repeated operators in a condition list (5.2), the Replace, Reroll and Reroll Once grammar (Appendix F), the Scale list for geometric dice (4.3), Section 11.4. Vectors 62 to 105; a vector answers several pools as one pool in notation order (11.3). The runner fails an error that arrives with a result, an empty error message, and a total on string faces.
- **0.9.0 rev. 5** (2026-11-01): a geometric die takes only Scale modifiers, and any other modifier MUST be rejected (4.3); error vectors 60 and 61. Custom Faces dice MAY take a quantity (4.6 now agrees with 4.2 and vector 31).
- **0.9.0 rev. 4** (2026-10-31): the specification is published at https://notation.randsum.dev/; badge URLs, the vectors' location and `$id`, and the schema move with it. No normative change.
- **0.9.0 rev. 3** (2026-10-31): the specification, vectors and a conformance runner move to their own repository and package, under CC BY 4.0 (text) and MIT (vectors and runner). Vectors 31, 33 and 51 gain an `unseeded` field; the vectors file gains a JSON Schema; the runner and its adapter protocol are described in Section 11.3.1. No vector changes its expected result.
- **0.9.0 rev. 2** (2026-10-31): audit against the reference implementation; conformance badges; vectors 56 to 59.
- **0.9.0** (2026-03-21): initial public draft.
