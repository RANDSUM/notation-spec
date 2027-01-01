/**
 * README.md is written for roller authors, so it must name the files and the RDN
 * version they get: the one the runner bundles, the newest published version. It
 * also names the package version, which differs from the RDN version, so both are
 * held to their sources here.
 */
import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import manifest from '../package.json'
import { LEXICON_VERSION } from '../src/lex'

const ROOT = join(import.meta.dir, '..')
const README = readFileSync(join(ROOT, 'README.md'), 'utf8')

/** The version the runner bundles: the newest published one. */
const newest = LEXICON_VERSION

describe('README.md', () => {
  test('names the newest RDN version and the package version', () => {
    expect(newest).toBeDefined()
    expect(README).toContain(
      `**Version:** RDN ${newest} (community specification), in the npm package \`@randsum/notation-spec\` ${manifest.version}.`
    )
    expect(README).toContain(
      `rdn-conformance: @randsum/notation-spec ${manifest.version}, RDN ${newest}`
    )
  })

  test('every versioned file, badge and spec link it names is the newest version', () => {
    const versions = [
      ...README.matchAll(/(?:vectors|claims|lexicon|badges|\/v)\/v?(\d+\.\d+\.\d+)/g),
      ...README.matchAll(/RDN (\d+\.\d+\.\d+)/g)
    ].map(match => match[1])
    expect(versions.length).toBeGreaterThan(5)
    expect(versions.filter(version => version !== newest)).toEqual([])
  })

  test('every file it links to exists', () => {
    const links = [...README.matchAll(/\]\(((?:\.\/)?[a-z][\w./-]*)\)/g)]
      .map(match => match[1] ?? '')
      .filter(link => !link.includes('://'))
    expect(links.length).toBeGreaterThan(5)
    expect(links.filter(link => !existsSync(join(ROOT, link)))).toEqual([])
  })
})
