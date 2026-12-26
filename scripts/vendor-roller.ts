/**
 * Refreshes vendor/roller/, the @randsum/roller build the reference adapter in
 * examples/randsum-roller/ runs against (`@randsum/roller` is
 * `file:./vendor/roller` in package.json):
 *
 *   bun scripts/vendor-roller.ts [--ref <git ref>] [--allow-unmerged]   # default: main
 *
 * It clones RANDSUM/randsum at the ref, builds roller there and copies the
 * build in, recording the full commit sha the ref resolved to. A spec change can
 * need a roller change before roller is released, so the reference adapter tests
 * the roller from a commit, not from npm: land the roller change in
 * RANDSUM/randsum, then vendor its commit here in the same pull request as the
 * spec change. CI's `roller-main` job runs the suite against roller's current
 * main the same way, without committing it.
 *
 * Run it against a commit on RANDSUM/randsum's main, after the roller change
 * has merged. RANDSUM/randsum squash-merges, so a pull request branch's commits
 * never reach main and the recorded commit would name nothing anyone can find.
 * The script refuses a commit main does not contain, unless --allow-unmerged
 * is given (for trying a roller branch locally; never commit that build).
 */
import { $ } from 'bun'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const args = process.argv.slice(2)
const refIndex = args.indexOf('--ref')
const ref = refIndex === -1 ? 'main' : args[refIndex + 1]
const allowUnmerged = args.includes('--allow-unmerged')
if (ref === undefined || ref.startsWith('--')) {
  console.error('Usage: bun scripts/vendor-roller.ts [--ref <git ref>] [--allow-unmerged]')
  process.exit(2)
}

const ROOT = join(import.meta.dir, '..')
const VENDOR = join(ROOT, 'vendor/roller')
const work = mkdtempSync(join(tmpdir(), 'randsum-'))
const repo = join(work, 'randsum')

try {
  await $`git clone --quiet --filter=blob:none --no-checkout https://github.com/RANDSUM/randsum ${repo}`
  await $`git -C ${repo} checkout --quiet ${ref}`
  const commit = (await $`git -C ${repo} rev-parse HEAD`.text()).trim()
  const merged =
    (await $`git -C ${repo} merge-base --is-ancestor ${commit} origin/main`.nothrow().quiet())
      .exitCode === 0
  if (!merged && !allowUnmerged) {
    console.error(
      `${ref} resolves to RANDSUM/randsum@${commit}, which is not on main. Squash merges leave a branch's commits off main, so vendor the merged commit instead (default: --ref main), or pass --allow-unmerged to try it without committing the build.`
    )
    process.exit(1)
  }
  await $`bun install --frozen-lockfile`.cwd(repo).quiet()
  await $`bun run --filter @randsum/roller build`.cwd(repo).quiet()

  const roller = join(repo, 'packages/roller')
  const manifest = JSON.parse(readFileSync(join(roller, 'package.json'), 'utf8')) as Record<
    string,
    unknown
  >
  rmSync(VENDOR, { recursive: true, force: true })
  cpSync(join(roller, 'dist'), join(VENDOR, 'dist'), {
    recursive: true,
    filter: source => !source.endsWith('.map')
  })
  cpSync(join(roller, 'LICENSE'), join(VENDOR, 'LICENSE'))
  writeFileSync(
    join(VENDOR, 'package.json'),
    `${JSON.stringify(
      {
        name: manifest['name'],
        description: `${String(manifest['description'])}. Built from RANDSUM/randsum@${commit} for the reference adapter.`,
        gitHead: commit,
        version: manifest['version'],
        private: true,
        type: manifest['type'],
        sideEffects: manifest['sideEffects'],
        exports: manifest['exports'],
        license: manifest['license'],
        repository: manifest['repository']
      },
      null,
      2
    )}\n`
  )
  writeFileSync(
    join(VENDOR, 'README.md'),
    `# vendor/roller

The \`@randsum/roller\` build from [RANDSUM/randsum@${commit.slice(0, 7)}](https://github.com/RANDSUM/randsum/tree/${commit}/packages/roller) (\`${commit}\`, ${merged ? 'on main' : 'NOT on main: do not commit this build'}), written by \`scripts/vendor-roller.ts\`. The reference adapter in \`examples/randsum-roller/\` runs against it, so the vectors and claim tests are tested against a roller commit, released or not. Install \`@randsum/roller\` from npm to use the roller itself. MIT, see \`LICENSE\`.
`
  )
  console.warn(`vendor/roller is now RANDSUM/randsum@${commit} (${ref}).`)
} finally {
  rmSync(work, { recursive: true, force: true })
}
