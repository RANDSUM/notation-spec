/**
 * Splits the RDN specification into claims: the smallest pieces of normative
 * text that a test can confirm or refute. A claim is one sentence of a
 * paragraph or list item, one row of a table, one line of an example block, or
 * one rule of the ABNF grammar.
 *
 * Informative sections (a heading marked "(Informative)", and everything
 * under it), notes (`> **Note:**`), the Copyright Notice, the Authors'
 * Addresses and the headings themselves are not claims: the spec says they are
 * non-normative, or they are the document's own metadata.
 */

export interface SpecClaim {
  /**
   * The section number as the document writes it: `6.5.2`, `F`, `G.3`, `C3.1`,
   * or for an unnumbered section its first word (`abstract`), after any prefix.
   */
  readonly section: string
  /** The claim's text, whitespace collapsed. Matching is by this text. */
  readonly text: string
}

const SKIPPED_SECTIONS = new Set(['copyright', 'authors'])

/** Abbreviations that end in a period but never end a sentence in the spec. */
const ABBREVIATIONS = /(?:\b(?:e\.g|i\.e|etc|vs|rev|cf)\.|\bNo\.|(?:^|\s)[A-Z]\.)$/

export function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function sectionOf(heading: string, unnumberedPrefix: string): string {
  const title = heading.replace(/^#+\s*/, '').trim()
  const appendix = /^Appendix ([A-Z]{1,2})\b/.exec(title)
  if (appendix) return appendix[1] as string
  // `6.5.2`, `G.3` (an appendix's subsection) and `C3.1` (RDN Conformance).
  const numbered = /^(\d+(?:\.\d+)*|[A-Z]\.\d+(?:\.\d+)*|C\d+(?:\.\d+)*)\.?\s/.exec(title)
  if (numbered) return numbered[1] as string
  // An unnumbered section (Abstract, Status of This Document) is keyed by its
  // first word, so a claim id never holds a space. A second document prefixes
  // it, so its Abstract and the first document's never share ids.
  return unnumberedPrefix + (title.split(/[\s']/)[0] ?? title).toLowerCase()
}

/** Splits prose into sentences, keeping code spans and abbreviations whole. */
export function sentences(prose: string): readonly string[] {
  const text = normalize(prose)
  const out: string[] = []
  const state = { start: 0, inCode: false }
  Array.from(text).forEach((ch, i) => {
    if (ch === '`') {
      state.inCode = !state.inCode
      return
    }
    if (state.inCode || (ch !== '.' && ch !== '?' && ch !== '!')) return
    const next = text[i + 1]
    const after = text[i + 2]
    if (next !== ' ' || after === undefined) return
    if (!/[A-Z`"(*[]/.test(after)) return
    const sentence = text.slice(state.start, i + 1)
    if (ABBREVIATIONS.test(sentence)) return
    out.push(sentence.trim())
    state.start = i + 2
  })
  const rest = text.slice(state.start).trim()
  if (rest !== '') out.push(rest)
  return out
}

function tableRows(lines: readonly string[]): readonly string[] {
  // The first row is the header and the second the separator.
  return lines.slice(2).map(row => normalize(row))
}

function abnfRules(lines: readonly string[]): readonly string[] {
  const rules: string[] = []
  const state = { current: [] as string[] }
  const flush = (): void => {
    if (state.current.length > 0) rules.push(normalize(state.current.join(' ')))
    state.current = []
  }
  lines.forEach(line => {
    if (line.trim() === '') return flush()
    if (/^[A-Za-z][A-Za-z0-9-]*\s*=\/?/.test(line) || /^;/.test(line)) {
      if (/^[A-Za-z]/.test(line)) flush()
      else if (state.current.length > 0 && !/^;/.test(state.current[0] ?? '')) flush()
    }
    state.current.push(line)
  })
  flush()
  return rules
}

/**
 * The claims of one document. `unnumberedPrefix` keys its unnumbered sections
 * (RDN Conformance uses `conformance-`, so its Abstract is `conformance-abstract`).
 */
export function extractClaims(markdown: string, unnumberedPrefix = ''): readonly SpecClaim[] {
  const body = markdown.replace(/^---\n[\s\S]*?\n---\n/, '')
  const lines = body.split('\n')
  const claims: SpecClaim[] = []
  const headings: { level: number; informative: boolean; section: string; skipped: boolean }[] = []
  const block = {
    lines: [] as string[],
    kind: 'none' as 'none' | 'para' | 'table' | 'code',
    lang: ''
  }

  const current = (): { section: string; excluded: boolean } => {
    const top = headings[headings.length - 1]
    return {
      section: top?.section ?? '',
      excluded: headings.some(h => h.informative || h.skipped)
    }
  }

  const emit = (texts: readonly string[]): void => {
    const { section, excluded } = current()
    if (excluded || section === '') return
    texts.filter(t => t !== '').forEach(text => claims.push({ section, text }))
  }

  const flush = (): void => {
    const { kind } = block
    const content = block.lines
    block.lines = []
    block.kind = 'none'
    if (content.length === 0) return
    if (kind === 'table') {
      emit(tableRows(content))
      return
    }
    if (kind === 'code') {
      emit(block.lang === 'abnf' ? abnfRules(content) : content.map(normalize))
      return
    }
    // A paragraph may hold several list items; each is split on its own.
    const items: string[] = []
    content.forEach(line => {
      if (/^\s*(?:[-*]|\d+\.)\s/.test(line) || items.length === 0) items.push(line)
      else items[items.length - 1] += ` ${line}`
    })
    items.forEach(item => {
      const text = item.replace(/^\s*(?:[-*]|\d+\.)\s+/, '')
      if (/^>/.test(text)) return
      emit(sentences(text))
    })
  }

  lines.forEach(line => {
    if (block.kind === 'code') {
      if (/^```/.test(line)) return flush()
      block.lines.push(line)
      return
    }
    if (/^```/.test(line)) {
      flush()
      block.kind = 'code'
      block.lang = line.slice(3).trim()
      return
    }
    const heading = /^(#{2,6})\s/.exec(line)
    if (heading) {
      flush()
      const level = (heading[1] as string).length
      while ((headings[headings.length - 1]?.level ?? 0) >= level) headings.pop()
      const section = sectionOf(line, unnumberedPrefix)
      headings.push({
        level,
        section,
        informative: /\(Informative\)/.test(line),
        skipped: SKIPPED_SECTIONS.has(section)
      })
      return
    }
    if (line.trim() === '' || /^---+$/.test(line.trim())) return flush()
    if (/^>/.test(line)) {
      flush()
      return
    }
    if (/^\|/.test(line)) {
      if (block.kind !== 'table') flush()
      block.kind = 'table'
      block.lines.push(line)
      return
    }
    if (block.kind === 'table') flush()
    block.kind = 'para'
    block.lines.push(line)
  })
  flush()
  return claims
}
