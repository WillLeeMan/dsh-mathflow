import { describe, expect, it } from 'vitest'
import { importPlainText } from '../src/lib/importer'
import '../src/lib/linear'
import { partsToBlocks, serializeBlocks, serializeFlow } from '../src/lib/flow'
import { FAVORITES_STORAGE_KEY, loadFavorites, newFavorite, parseFavorites, saveFavorites } from '../src/lib/favorites'
import { formulaClipboardHtml } from '../src/lib/clipboard'

describe('paragraph and display-math serialization', () => {
  it('round-trips mixed Chinese text, inline math and display math', () => {
    const source = '第一段含 $a^2+b^2=c^2$。\n\n第二段是独立公式：\n$$\n\\frac{10}{s^2+3s+2}\n$$\n结束。'
    const parts = importPlainText(source)
    expect(serializeFlow(parts)).toBe(source)
  })

  it('emits valid display delimiters around a block mixed with text', () => {
    const blocks = [
      [{ type: 'text' as const, value: '设 ' }, { type: 'math' as const, tex: 'G(s)=\\frac{a}{b}', display: true }, { type: 'text' as const, value: '，则成立' }],
      [{ type: 'text' as const, value: '下一段 ' }, { type: 'math' as const, tex: 'x^2', display: false }],
    ]
    const serialized = serializeBlocks(blocks)
    expect(serialized).toContain('设 \n$$\nG(s)=\\frac{a}{b}\n$$\n，则成立\n下一段 $x^2$')
    expect(serializeFlow(importPlainText(serialized))).toBe(serialized)
  })

  it('preserves blank paragraphs and inline/display distinction through parse → blocks → serialize', () => {
    const source = '前\n\n中\n$$\nx_i^2\n$$\n后\n\n尾'
    const blocks = partsToBlocks(importPlainText(source))
    expect(serializeBlocks(blocks)).toBe(source)
  })

  it('removes editor placeholders before serialization', () => {
    const parts = [
      { type: 'math' as const, tex: '\\frac{\\placeholder{}}{\\placeholder{}}', display: false },
      { type: 'text' as const, value: '完成' },
    ]
    expect(serializeFlow(parts)).toBe('$\\frac{}{}$完成')
  })

  it('never lets two adjacent inline formulas collapse into an ambiguous $$ boundary', () => {
    const serialized = serializeFlow([
      { type: 'math', tex: 'G(s)=1', display: false },
      { type: 'math', tex: 'H(s)=2', display: false },
      { type: 'math', tex: 'x^2', display: false },
    ])
    expect(serialized).toBe('$G(s)=1$ $H(s)=2$ $x^2$')
    const reparsed = importPlainText(serialized)
    expect(reparsed.filter(part => part.type === 'math')).toHaveLength(3)
  })
})

describe('local favorites', () => {
  it('stores and restores user templates without touching any network service', () => {
    const memory = new Map<string, string>()
    const storage = {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => { memory.set(key, value) },
    }
    const favorite = newFavorite('我的控制器', '\\frac{K_p}{s}', false)
    expect(saveFavorites([favorite], storage)).toBe(true)
    expect(memory.has(FAVORITES_STORAGE_KEY)).toBe(true)
    expect(loadFavorites(storage)).toEqual([favorite])
    expect(loadFavorites({ getItem: () => '{not json' })).toEqual([])
  })

  it('ignores malformed or empty favorites', () => {
    expect(parseFavorites('[null,{"id":"x","name":"bad","tex":"   "},{"id":"ok","name":" 名称 ","tex":"x^2"}]')).toEqual([
      { id: 'ok', name: '名称', tex: 'x^2', createdAt: 0 },
    ])
  })

  it('keeps display preference and sanitizes editor-only placeholders', () => {
    const favorite = newFavorite('', '\\frac{\\placeholder{}}{1}', true)
    expect(favorite.name).toBe('我的公式')
    expect(favorite.tex).toBe('\\frac{}{1}')
    expect(favorite.display).toBe(true)
  })
})

describe('rich clipboard HTML', () => {
  it('contains KaTeX MathML and the original TeX annotation for round-trip', () => {
    const html = formulaClipboardHtml('G(s)=\\frac{10}{s^2+3s+2}', false)
    expect(html).toContain('class="katex"')
    expect(html).toContain('data-mathflow-copy="true"')
    expect(html).toContain('annotation encoding="application/x-tex"')
    expect(html).toContain('G(s)=\\frac{10}{s^2+3s+2}')
  })

  it('marks display math for rich clipboard consumers', () => {
    const html = formulaClipboardHtml('\\sum_{i=1}^{n} i', true)
    expect(html).toContain('katex-display')
    expect(html).toContain('\\sum_{i=1}^{n} i')
  })
})
