# Contributing to RDN

This repository holds the RANDSUM Dice Notation (RDN) specification, its conformance vectors, claims and lexicon, and the `rdn-conformance` runner. Issues and pull requests are welcome from anyone who writes, uses or implements dice notation.

## Reporting a problem in the specification

Open an issue with the **Specification error** template. Give the section or claim id (such as `8.5.1#2`), what the text says, and why it is wrong or unclear. A notation that two implementations roll differently is the most useful evidence.

A fix that changes no notation's meaning is made as a revision of the current version: the version file is edited in place, its `revision` goes up, and Section 1.5 and `CHANGELOG.md` gain a row. A revision never changes what a notation means (Section 1.4 of the specification).

## Proposing a new feature

Open an issue with the **Extension proposal** template. Appendix C.1 of the specification sets four criteria, and a proposal must meet all of them:

1. **Mechanical:** it acts on die values, the pool or the total.
2. **Game-agnostic:** it can be explained without naming a game system.
3. **Precedented:** at least two other dice platforms support it, or at least three published games use it.
4. **Composable:** it works with the existing modifiers, and fits a verb and stage of Appendix B.

A new feature takes a reserved character or name (Section 4.5), or a spelling that is an error in the current version, so that no valid notation changes meaning. An accepted feature ships in a new minor version, with its vectors, its claims and claim tests, and its lexicon entries, in one pull request.

## Registering a dialect

A dialect gives notation that declares it (`caith:4d6k3`) the meaning another tool gives a form RDN reads differently (Appendix C.2). Dialect names are registered first come, first served. Open an issue with the **Dialect registration** template, then a pull request that adds `dialects/<name>/v<version>.json`, with a contact in the file. `schema/dialect.schema.json` describes the file, and the tests hold it to the rules of Appendix C.2.

## Listing an implementation

The [conformance page](https://notation.randsum.dev/conformance/) lists the implementations that claim a level. To add yours, open an issue with the **Implementation listing** template. Include the output of the runner against your adapter, for example:

```sh
npx @randsum/notation-spec --level 4 --require-claims --descriptions --seeded -- <your adapter>
```

The [README](README.md) explains the adapter protocol and each profile.

## Pull requests

- Run `bun install`, then `bun run build`, `bun run lint`, `bun run typecheck` and `bun run test` before you push.
- Every claim of the specification text is backed by a claim test, or marked `declaration` or `document` with a reason. After editing `spec/`, run `bun scripts/claims-sync.ts` and back each new claim it lists. [AGENTS.md](AGENTS.md) describes the layout and the checks in full.
- Titles use conventional commits (`fix(spec):`, `feat(vectors):`, `docs:`). Pull requests are squash-merged once CI is green.

By contributing you agree that your contribution is licensed under this repository's licences: the specification text under `spec/LICENSE.md`, and everything else under `LICENSE`.

## Conduct

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).
