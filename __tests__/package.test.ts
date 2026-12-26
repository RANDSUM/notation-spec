/**
 * What the npm package ships must work from the package alone: an example whose
 * relative imports point at files the tarball leaves out would fail for anyone
 * who installs it. The reference adapter in examples/randsum-roller imports the
 * runner's source and the vendored roller, so it stays in the repository.
 */
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'

const ROOT = join(import.meta.dir, '..')

const shipped = (): readonly string[] => {
  const proc = Bun.spawnSync(['npm', 'pack', '--dry-run', '--json', '--ignore-scripts'], {
    cwd: ROOT
  })
  const [pack] = JSON.parse(new TextDecoder().decode(proc.stdout)) as {
    files: { path: string }[]
  }[]
  return pack?.files.map(file => file.path) ?? []
}

describe('the npm package', () => {
  const files = shipped()

  test('ships the skeleton adapter and not the reference adapter', () => {
    expect(files).toContain('examples/skeleton/adapter.py')
    expect(files.filter(file => file.startsWith('examples/randsum-roller/'))).toEqual([])
  })

  test('every relative import of a shipped TypeScript or JavaScript source resolves inside it', () => {
    const sources = files.filter(file => /\.(?:ts|js)$/.test(file) && !file.endsWith('.d.ts'))
    const missing = sources.flatMap(file => {
      const text = readFileSync(join(ROOT, file), 'utf8')
      return [...text.matchAll(/from '(\.{1,2}\/[^']+)'/g)]
        .map(match => normalize(join(dirname(file), match[1] ?? '')))
        .filter(target => !files.some(f => f === target || f.startsWith(`${target}.`)))
        .map(target => `${file} -> ${target}`)
    })
    expect(missing).toEqual([])
  })
})
