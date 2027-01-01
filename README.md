# RANDSUM Dice Notation

The specification of the RANDSUM Dice Notation (RDN), a format for dice rolls in tabletop games (`4d6L`, `1d20+5`, `3d6!{>5}`), with its conformance test vectors, a claim test for every checkable claim of the text, and a runner that proves which conformance level an implementation reaches.

- **Read it:** https://notation.randsum.dev/
- **Version:** RDN 1.0.0 (community specification), in the npm package `@randsum/notation-spec` 0.12.0. The two numbers are separate: the package version counts releases of this package (spec revisions, vectors, claim tests and the runner), the RDN version counts versions of the notation. Each package release ships the newest RDN version, with the older ones beside it; `npx @randsum/notation-spec --version` prints both.
- **Vectors:** [`vectors/v1.0.0.json`](vectors/v1.0.0.json), described by [`schema/conformance.schema.json`](schema/conformance.schema.json)
- **Claims and claim tests:** [`claims/v1.0.0.json`](claims/v1.0.0.json), described by [`schema/claims.schema.json`](schema/claims.schema.json)
- **Lexicon:** [`lexicon/v1.0.0.json`](lexicon/v1.0.0.json), described by [`schema/lexicon.schema.json`](schema/lexicon.schema.json): every token of the grammar with its operand (ABNF and a regular expression), feature, level and section, and each modifier's faceted record, as data to generate a lexer from
- **Badges:** https://notation.randsum.dev/conformance/
- **Documents:** RDN 1.0.0 is three documents: [`spec/v1.0.0.md`](spec/v1.0.0.md) (the core), [`spec/conformance/v1.0.0.md`](spec/conformance/v1.0.0.md) (RDN Conformance, which defines the levels' claims, profiles, vectors and this runner's protocol) and [`spec/guide/v1.0.0.md`](spec/guide/v1.0.0.md) (the informative Implementer's Guide). Dialect overlays, such as [`dialects/caith/v1.0.0.json`](dialects/caith/v1.0.0.json), are described by [`schema/dialect.schema.json`](schema/dialect.schema.json). Older versions' files stay beside them, and `--vectors` and `--claims` run them.

| Path | What it is | Licence |
| --- | --- | --- |
| `spec/` | The specification, one Markdown file per version; from 1.0.0 also `spec/conformance/` and `spec/guide/` | [CC BY 4.0](spec/LICENSE.md) |
| `vectors/` | Conformance test vectors, one JSON file per version | [MIT](LICENSE) |
| `claims/` | Every claim of the specification, and the claim tests that check them, one JSON file per version | [MIT](LICENSE) |
| `lexicon/` | The notation's tokens and modifier records as data, one JSON file per version, checked against the specification | [MIT](LICENSE) |
| `dialects/` | Dialect overlays: the forms a dialect reads as another tool does, from RDN 1.0.0 | [MIT](LICENSE) |
| `schema/` | JSON Schema for the vectors, claims, lexicon and dialect files | [MIT](LICENSE) |
| `src/`, `examples/` | The `rdn-conformance` runner and example adapters | [MIT](LICENSE) |

## Prove your roller conforms

Conformance comes in four levels, each a superset of the one before (spec Section 11): **1 Core**, **2 VTT Baseline**, **3 Extended** and **4 Full**. A level is reached when every vector it requires passes, together with every error vector.

1. Write an adapter: a small program, in your roller's language, that answers the runner over stdin and stdout ([protocol below](#adapter-protocol)). Start from [`examples/skeleton/adapter.py`](examples/skeleton/adapter.py), which the npm package ships, or read the reference adapter for `@randsum/roller` in [`examples/randsum-roller/`](examples/randsum-roller/), which lives in this repository only, since it runs against a vendored roller build.
2. Run the vectors against it (Node.js 18 or later):

   ```sh
   npx @randsum/notation-spec --level 2 -- python3 adapter.py
   ```

3. The runner prints each level's vector results, then the claim tests, and ends with a report for the level you claim with `--level` (without it, the highest level the vectors reach):

   ```
   rdn-conformance: @randsum/notation-spec 0.12.0, RDN 1.0.0
   ...
   Conformance report: RDN 1.0.0 Level 2 (VTT Baseline)

     Level                   Status    Vectors               Claim tests
     1 Core                  required  30/30                 174/189
     2 VTT Baseline          required  23/23                 147/175
     3 Extended              beyond    0/42 (42 rejected)    0/298 (268 rejected)
     4 Full                  beyond    0/38 (38 rejected)    0/325 (301 rejected)
     Errors                  required  47/47                 392/392

     Errors (notation that MUST be rejected) are required at every level. Above
     the claimed level a rejection is allowed; a wrong result is not (Section C2).

     41 claims no test can check; state them in your conformance claim:
       9.5#2    An implementation SHOULD reject invalid notation before rolling any die.
       ...

   RDN 1.0.0 Level 2 (VTT Baseline) conformant.

   Badge:
     [![RDN 1.0.0 Level 2: VTT Baseline](https://notation.randsum.dev/badges/v1.0.0/level-2.svg)](https://notation.randsum.dev/v/1.0.0/#11-conformance-levels)
   ```

   Below the levels the report lists the spec version's conformance profiles, such as roll records and descriptions: add-ons claimed on top of any level, each with its own vectors and claim tests. A claimed profile that fails fails the claim; one you pass joins it, as in "RDN 1.0.0 Level 2 (VTT Baseline) conformant, with Records". RDN 1.0.0 defines Records (RDN Conformance Section C3.1), checked by `--records`; Descriptions (Section C3.2), checked by `--descriptions`; Seeded (Section C3.3), checked by `--seeded`; and a spelling profile for each tool whose spellings RDN accepts (Section C3.4), claimed with `--spellings`.

   Each row of the level table is one layer of the spec: the result vectors and claim tests whose notation uses a feature of that level (Table 11.1), and last the notation every level must reject. When the claim does not hold, the report lists why in place of the badge: required vectors or claim tests that fail, and any vector or test above the level that gave a wrong result rather than an error, since a feature you support beyond your level must behave as specified.

   When the claim does not hold, the report adds a feature table and a partial conformance statement. Each lexicon feature is judged on the vectors and claim tests that use it with nothing but Level 1 arithmetic on standard dice beside it (so a failure is the feature's own), and counted as passed, rejected or wrong. The features that pass all of theirs make the statement, as in "RDN 1.0.0 partially conformant: Plus, Minus, Multiply, Integer Divide". It carries no badge. `--json` gives the same as `summary.features` and `summary.partial`.

   No Node.js? Each [release](https://github.com/RANDSUM/notation-spec/releases) carries a standalone `rdn-conformance` binary for Linux and macOS (x64 and arm64) and Windows (x64), with the vectors and claim tests built in. A `package-v<version>` release matches the npm package of that version, and `SHA256SUMS` lists each binary's sum:

   ```sh
   ./rdn-conformance-linux-x64 --level 2 -- python3 adapter.py
   ```

   It exits 0 when the vectors reach the `--level` you asked for (default 1), and with `--require-claims` when every claim test that level requires passes too, so it can gate CI.

| Option | Meaning |
| --- | --- |
| `--level <1-4>` | The level you claim: exit non-zero unless the vectors reach it (default 1), and run the claim tests for it (default: the highest level reached) |
| `--vectors <file>` | A vectors file other than the bundled latest. The runner checks its shape first (ids, notations, levels, expected results) and stops with a usage error, naming what is wrong, on a file that is not one |
| `--claims <file>` | A claims file other than the bundled latest, checked the same way |
| `--version` | Print the package version and the RDN version it bundles, then exit |
| `--no-claims` | Run the vectors alone |
| `--require-claims` | Also exit non-zero unless every claim test the level requires passes, and none above it gives a wrong result |
| `--json` | Print the full report as JSON, with the final report under `summary` |
| `--records` | Check each roll record too, and exit non-zero unless the Records profile holds at the `--level` asked for (RDN Conformance Section C3.1) |
| `--descriptions` | Check each record step's description as well, and exit non-zero unless the Records and Descriptions profiles both hold (RDN Conformance Section C3.2) |
| `--seeded` | Roll with seeds too, and exit non-zero unless the Seeded profile holds (RDN Conformance Section C3.3) |
| `--spellings <list>` | RDN 1.0.0: claim spelling profiles, such as `foundry,d20` (RDN Conformance Section C3.4). A vector or claim test that uses another tool's spelling is required only when its profile is claimed; a spelling you accept but answer wrongly fails either way |
| `--timeout <ms>` | How long to wait for each answer (default 5000). An adapter that times out or exits mid-run is started again for the next request, up to 20 times, so one notation it hangs or crashes on fails only its own vector |

You don't have to use the runner: the vectors file stands alone, and RDN Conformance Section C4 says how to use it with your own test framework.

## Adapter protocol

The runner starts the adapter command once and talks to it in [JSON Lines](https://jsonlines.org/): one request per line on the adapter's stdin, one response per line on its stdout, in order. Anything the adapter writes to stderr is shown, not parsed. Escape U+2028 and U+2029 as `\u2028` and `\u2029` in what you write: JSON allows them raw, but some line readers end a line at them.

**Request:** the vector's `id` and `notation`, and the die values to replay in place of the random number generator. They are consumed in this order: `seedRolls` (the initial pool), then `rerollRolls`, `explodeRolls`, `compoundRolls`, `penetrateRolls`, and last `sequenceRolls`, each of which is the value on its own explode-sequence die. Only the fields a vector uses are present. A value is the face as shown on the die: `-1` for a Fate minus, `0` on a zero-bias die. On a custom faces die it is the 1-based position of the face in the list. When the notation has several pools (`2d6+1d8`), `seedRolls` feeds them in notation order.

```json
{"id":56,"notation":"3d6!","seedRolls":[6,4,6],"explodeRolls":[6,2,3]}
```

**Response:** one of

```json
{"id":56,"pool":[6,4,6,6,2,3],"total":27}
{"id":28,"error":"Invalid notation: 4d"}
{"id":33,"pool":[2,5,3],"total":10,"seeded":false}
```

- `pool` is the final dice pool after every modifier, in the order the spec defines, and for several pools it is the pools one after another in notation order; `total` is the final result, or `null` when there is none (custom string faces). Order counts: a pool with the right dice in another order fails, and the report says "the same dice in a different order".
- for a repeated notation (`4d6Lx2`), answer `results` instead: one `{"pool": [...], "total": n}` for each evaluation, in order, as in `{"id":106,"results":[{"pool":[6,3,2],"total":11},{"pool":[4,4,5],"total":13}]}`. The request's `seedRolls` feed the evaluations one after another
- `error` (a message, with no `pool`, `total` or `results` beside it) means the implementation rejected the notation. It passes an error vector and fails every other.
- `seeded: false` says the result was rolled without replaying the request's rolls. Custom faces and draw dice depend on how an implementation maps random numbers to faces and shuffles, so for vectors 31, 33 and 51 such a result is checked against the vector's `unseeded` field instead: the right number of dice, every value one of its faces, distinct where it says so, and a total that is the pool's sum, or `null` where the vector has none. On any other vector `seeded: false` relaxes nothing.
- `id` is optional; when present it must match the request.

### The Records profile

An implementation that reports what each roll did can claim the Records profile beside its level (RDN Conformance Section C3). Add `"record"` to each result, and to each entry of `results`: the roll's expression tree with each node's value, and for each die expression its steps, the dice as rolled, then one step per modifier with the pool after it, where each die was before it (`origins`), and the total where the step sets one.

```json
{"id":55,"pool":[4,3,6,2,5],"total":20,"record":{"expression":{"kind":"dice","pool":0,"value":20},"pools":[{"steps":[{"pool":[1,3,6,2],"origins":[null,null,null,null]},{"modifier":"Explode","pool":[1,3,6,2,5],"origins":[0,1,2,3,null]},{"modifier":"Reroll","pool":[4,3,6,2,5],"origins":[0,1,2,3,4]}]}]}}
```

Run with `--records` to check them against each vector's `expectedRecord`, and the claim tests that carry `expectRecord`. Members the spec does not define are ignored, so an adapter may pass its own record through with extra fields. Without `--records`, records are not checked and an adapter need not send them.

### The Descriptions profile

An implementation that also says what each step did, in words, can claim the Descriptions profile with Records (RDN Conformance Section C3.2). Give each step of the record, a pool group's steps included, a `"description"`: the English sentence Table 10.3 gives for it, such as `"Roll 4 6-sided dice"`, `"Reroll dice showing less than 3"` or `"Drop the lowest die"`. Your own interface may word or translate them as you like; the adapter gives the table's words.

Run with `--descriptions` to check them against the `description` of each step of the vectors' records, and the claim tests whose records carry one. It checks the Records profile too, and the claim names both. Without it, descriptions are ignored, so a Records adapter passes whether or not it sends them.

### The Seeded profile

An implementation that rolls from a seed can claim the Seeded profile (RDN Conformance Section C3.3): the same notation and seed always give the same result, and different seeds give independent results. The spec fixes no generator, so your seed need not roll what another implementation's does. When a request has `"seed"` (an integer from 0 to 4294967295) beside `"random": true`, roll with a generator started from that seed and nothing else.

Run with `--seeded` to check it. Seeded claim tests roll a notation with seeds 1 to N and then seed 1 again, and fail when the two rolls of seed 1 differ or two seeds give the same result (their notations have too many outcomes for independent rolls to repeat); others roll `1d6` with seeds 1 to 3600 and check, by a chi-squared test, that neighboring seeds give independent dice. A generator that takes the raw seed as its state, such as a bare linear congruential generator, fails that: its first die barely changes from one seed to the next. Mix the seed first (SplitMix is one way).

### Protocol additions for claim tests

Claim tests (below) use the same requests and responses, with four optional additions. An adapter that knows none of them still passes most claim tests.

- `"random": true` on a request: roll with your own random number generator and replay nothing. Accept and distribution tests use it.
- `"seed"` on a request, beside `"random": true`: an integer from 0 to 4294967295 to roll from, for the Seeded profile. Without that profile, ignore it.
- `"seedSides"` on a request: the die size of each `seedRolls` value, where the notation's dice differ in size (`1d20+2d6`, explode sequences, Inflation, Reduction); `0` means the size of the notation's first die. Ignore it if your adapter can tell the sizes itself.
- `"draws"` on a response: how many values your implementation drew from its random source, on a result or an error. Claim tests about limits (99 rerolls, 1000 explosions) and about rejecting before rolling check it; without it they are skipped, not failed.

In a claim test's `seedRolls`, the values are one queue in the order the dice are drawn: the initial dice, then each die a modifier rolls, as for a vector's roll fields joined in order.

## Claim tests

The vectors decide your level. The claim tests go further: [`claims/v1.0.0.json`](claims/v1.0.0.json) lists every claim the specification makes (each sentence, table row, example line and grammar rule of its normative text, with an id such as `8.7.1#2`, or `C3.1#4` in RDN Conformance), and says how each is checked:

- `test`: one or more claim tests cite it.
- `declaration`: only the implementation can state it, such as whether its random source is cryptographically secure, or what an API beyond notation does. Its `reason` says what to state.
- `document`: it describes the document, its files or its references.

Each test cites the claims it checks and is one of six kinds:

| `kind` | Passes when |
| --- | --- |
| `roll` | Replaying `rolls` gives each of `expectPool`, `expectTotal`, `expectResults`, `expectPoolSize`, `expectFaces`, `expectDistinct` and `expectDraws` that the test has |
| `reject` | The notation is rejected, with `rolls` replayed first where the error is found while rolling |
| `accept` | Rolled at random, the notation gives a result that meets each expectation the test has: `expectPool`, `expectTotal`, `expectPoolSize`, `expectFaces` and `expectDistinct` as for `roll`; `expectPoolSizeRange` and `expectTotalRange`, inclusive `[min, max]` ranges where `null` is no bound; and on a repeated notation `expectResultCount`, the number of results, each of which meets the rest. Every accept test has an expectation, or a `note` saying why acceptance is all its claims say |
| `same` | Every notation in `notations`, on the same `rolls`, gives the same answer, or all are rejected |
| `distribution` | Rolled at random `samples` times (or once with each of seeds 1 to `seeds`), the dice fit `expectFaces`, weighted by `expectWeights`, by Pearson's chi-squared test. `tally` says what is counted: each die (`faces`), successive dice two at a time (`pairs`), or each pass of `passSize` draws of a draw die (`passes`) |
| `seeded` | Rolled with seeds 1 to `seeds` and then seed 1 again, seed 1 gives the same result both times and no two seeds give the same result |

A distribution test fails when its statistic falls in the upper tail with probability below one in a million (`SIGNIFICANCE`): too far from the expected counts. With at least five degrees of freedom (`LOWER_TAIL_DF`) it also fails in the lower tail, too close to them to be random, as a source that cycles through the faces is; with fewer, whole-number counts hit the expected ones exactly too often for that tail to mean anything. Each outcome is expected at least 50 times (`MIN_EXPECTED`), so a correct random source fails a test about twice in a million runs. Distribution tests send no seed, so they check the random source your unseeded rolls use, and roll at most 1000 dice at a time. Seeded tests, and distribution tests with `seeds`, belong to the Seeded profile and run only with `--seeded`.

A roll value is the face shown; on a Custom Faces die (`d{...}`) it is the face's 1-based position in the list, and an entry may be a `[value, sides]` pair where the notation's dice differ in size.

Each test has a `conformanceLevel`: the highest level, in Table 11.1, of any feature its notations use (the lexicon's `level` for each token, so `4d6!!` is Level 3). A claimed level requires the tests at or below it. `reject` tests, and `same` tests with `expectRejected`, are required at every level, as error vectors are. Above the claimed level, a test whose notation you reject is reported as unsupported; one you answer wrongly still fails. The runner prints each claim as passing, failing, skipped, above the claimed level, for the implementation to declare, or about the document. To run the tests in your own test framework instead, read the file and apply the same rules; tests have ids from 10001, so they never share an id with a vector.

The runner also has a library API for implementations in JavaScript, which skips the process:

```ts
import { formatSummary, runClaims, runConformance, summarize } from '@randsum/notation-spec'
import vectors from '@randsum/notation-spec/vectors/v1.0.0.json' with { type: 'json' }
import claims from '@randsum/notation-spec/claims/v1.0.0.json' with { type: 'json' }

const evaluate = request => myAdapter(request)
const report = await runConformance(vectors, evaluate)
const claimReport = await runClaims(claims, evaluate, 2) // the level you claim
console.log(formatSummary(summarize(vectors, report, claims, claimReport, 2)))
```

## Implementations

Each of these runs the runner in its CI and claims RDN 1.0.0 Level 4 (Full), with Records, Descriptions, Seeded, Foundry spellings, Roll20 spellings, d20 spellings and rpg-dice-roller spellings:

| Implementation | Language |
| --- | --- |
| [`@randsum/roller`](https://www.npmjs.com/package/@randsum/roller), the reference implementation | TypeScript |
| [`randsum`](https://github.com/RANDSUM/randsum-rs) | Rust |
| [`randsum`](https://rubygems.org/gems/randsum) | Ruby |

The [conformance page](https://notation.randsum.dev/conformance/) lists them too. To add yours, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Claiming a level

Once the runner's report for your level says it holds, say so in the form "RDN 1.0.0 Level N (Name) conformant", adding ", with Records" when `--records` passes too (", with Records and Descriptions" when `--descriptions` does, and ", with Records, Descriptions and Seeded" when `--seeded` passes beside it), and show that level's badge, linked to the spec. Every badge, with Markdown and HTML to paste, is at https://notation.randsum.dev/conformance/.

## Versions and changes

The specification follows semantic versioning. A revision corrects a version in place; a conformance claim names the version, not the revision, and is made against the current one. Each revision is tagged here as `v<version>-rev.<n>` (for example `v0.9.0-rev.7`) and listed in the spec's document history (Appendix D from 1.0.0) and in [`CHANGELOG.md`](CHANGELOG.md).

## Feedback and contributing

Open an issue here for questions, errors in the text, feature proposals, dialect registrations and listings of other implementations; each has a template. [CONTRIBUTING.md](CONTRIBUTING.md) describes how each is handled. The specification, vectors, claims and runner are developed in this repository, and pull requests are welcome. The reference implementation, `@randsum/roller`, lives in [RANDSUM/randsum](https://github.com/RANDSUM/randsum) and runs this suite in its CI; this repository's CI also runs the suite against roller's latest code every day.

## Licence

The specification text in `spec/` is licensed under [CC BY 4.0](spec/LICENSE.md). The test vectors, schema, runner and examples are licensed under the [MIT licence](LICENSE).
