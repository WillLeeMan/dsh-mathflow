// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { flowToPlain, importClipboard, importPlainText, mathmlToLatex } from '../src/lib/importer'
import '../src/lib/linear'

const mathParts = (parts: ReturnType<typeof importPlainText>) => parts.filter(p => p.type === 'math')
const textOf = (parts: ReturnType<typeof importPlainText>) => parts.filter(p => p.type === 'text').map(p => p.value).join('')

describe('plain Markdown and LaTeX delimiters', () => {
  it('restores every delimiter form', () => {
    const parts = importPlainText('前 $a^2$ 中 $$\\frac{b}{c}$$ 后 \\(d_1\\) 与 \\[\\sum_{i=1}^n i\\]')
    expect(mathParts(parts).map(p => p.tex)).toEqual(['a^2', '\\frac{b}{c}', 'd_1', '\\sum_{i=1}^n i'])
    expect(mathParts(parts).map(p => p.display)).toEqual([false, true, false, true])
    expect(textOf(parts)).toBe('前  中  后  与 ')
  })

  it('restores a whole answer and preserves order of text and multiple formulas', () => {
    const source = '由 $G(s)=\\frac{10}{s^2+3s+2}$ 可得 $\\dot{x}=Ax+Bu$，其中 $\\alpha>0$。'
    const parts = importPlainText(source)
    expect(mathParts(parts).map(p => p.tex)).toEqual([
      'G(s)=\\frac{10}{s^2+3s+2}', '\\dot{x}=Ax+Bu', '\\alpha>0',
    ])
    expect(textOf(parts)).toBe('由  可得 ，其中 。')
    expect(flowToPlain(parts)).toBe(source)
  })

  it('does not treat currency, shell variables or escaped dollars as formulas', () => {
    for (const text of ['价格为 $5 和 $6。', 'echo $HOME and $PATH', '价格 \\$x\\$ 保持原样']) {
      const parts = importPlainText(text)
      expect(mathParts(parts), text).toHaveLength(0)
      expect(textOf(parts)).toBe(text)
    }
  })

  it('leaves math-like text inside inline code and fenced code literal', () => {
    const inline = importPlainText('用 `$a^2$` 表示，实际公式为 $b^2$。')
    expect(mathParts(inline).map(p => p.tex)).toEqual(['b^2'])
    expect(textOf(inline)).toBe('用 `$a^2$` 表示，实际公式为 。')
    const fenced = importPlainText('```tex\n$a^2$ \\frac{a}{b}\n```\n外面的 $x$')
    expect(mathParts(fenced).map(p => p.tex)).toEqual(['x'])
    expect(textOf(fenced)).toContain('```tex\n$a^2$ \\frac{a}{b}\n```')
  })

  it('keeps invalid or unbalanced delimiters literal for manual conversion', () => {
    for (const text of ['$\\frac{1}{$', '$ x$', '$$\\definitelyNotDefined{x}$$', '$x']) {
      expect(mathParts(importPlainText(text)), text).toHaveLength(0)
      expect(textOf(importPlainText(text))).toBe(text)
    }
  })

  it('recognizes bare TeX copied without delimiters', () => {
    const parts = importPlainText('G(s)=\\frac{10}{s^2+3s+2}')
    expect(parts).toHaveLength(1)
    expect(parts[0]).toMatchObject({ type: 'math', display: false })
    const matrix = importPlainText('\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}')
    expect(matrix[0]).toMatchObject({ type: 'math' })
  })

  it('recognizes Unicode math without converting ordinary prose', () => {
    const prose = importPlainText('DeepSeek Harness 的中文界面很简洁，v1.2 works well。')
    expect(mathParts(prose)).toHaveLength(0)
    const mixed = importPlainText('由欧拉公式可知 α + β ≤ γ，并且 x² + y² = 1。')
    expect(mathParts(mixed).length).toBeGreaterThanOrEqual(2)
    expect(textOf(mixed)).toContain('由欧拉公式可知')
    expect(textOf(mixed)).toContain('，并且')
    expect(flowToPlain(mixed)).toContain('$\\alpha+\\beta \\leq \\gamma$')
    const sum = importPlainText('∑ᵢ₌₁ⁿ i² = n(n+1)²/...')
    expect(mathParts(sum).length).toBeGreaterThanOrEqual(1)
  })
})

describe('HTML, KaTeX, MathJax and MathML', () => {
  const tex = '\\frac{a+b}{c}'
  const katexHtml = `<span class="katex"><span class="katex-html"></span><math><semantics><annotation encoding="application/x-tex">${tex}</annotation></semantics></math></span>`

  it('extracts the original TeX annotation from KaTeX markup', () => {
    const parts = importClipboard({ html: `<p>前文 ${katexHtml} 后文</p>`, plain: '前文 rendered-garbage 后文' })
    expect(mathParts(parts).map(p => p.tex)).toEqual([tex])
    expect(mathParts(parts)[0]).toMatchObject({ display: false })
    expect(textOf(parts)).toBe('前文  后文')
  })

  it('marks .katex-display as display math', () => {
    const parts = importClipboard({ html: `<div class="katex-display">${katexHtml}</div>` })
    expect(mathParts(parts)).toEqual([{ type: 'math', tex, display: true }])
  })

  it('extracts MathJax container annotations', () => {
    const html = `<mjx-container display="true"><mjx-assistive-mml><math><semantics><annotation encoding="application/x-tex">\\int_0^\\infty e^{-st}dt</annotation></semantics></math></mjx-assistive-mml><mjx-mrow>garbage</mjx-mrow></mjx-container>`
    const parts = importClipboard({ html })
    expect(parts).toHaveLength(1)
    expect(parts[0]).toMatchObject({ type: 'math', tex: '\\int_0^\\infty e^{-st}dt', display: true })
  })

  it('converts structural MathML when no TeX annotation exists', () => {
    const math = new DOMParser().parseFromString(
      '<math><mfrac><mrow><mi>a</mi><mo>+</mo><mi>b</mi></mrow><msqrt><mi>c</mi></msqrt></mfrac></math>', 'text/html',
    ).querySelector('math')!
    expect(mathmlToLatex(math)).toBe('\\frac{a+b}{\\sqrt{c}}')
    const parts = importClipboard({ html: '<p>结果：<math><mfrac><mi>a</mi><mi>b</mi></mfrac></math></p>' })
    expect(mathParts(parts).map(p => p.tex)).toEqual(['\\frac{a}{b}'])
  })

  it('understands the HTML produced by DSH copyTeXAsTex (formulas as $...$ text)', () => {
    const html = '<div><p>设 <span>$G(s)=\\frac{10}{s^2+3s+2}$</span>，则 <span>$$\\dot{x}=Ax+Bu$$</span>。</p></div>'
    const parts = importClipboard({ html, plain: 'ignored' })
    expect(mathParts(parts).map(p => p.tex)).toEqual(['G(s)=\\frac{10}{s^2+3s+2}', '\\dot{x}=Ax+Bu'])
    expect(mathParts(parts).map(p => p.display)).toEqual([false, true])
    expect(textOf(parts)).toContain('设 ')
    expect(textOf(parts)).toContain('，则 ')
  })

  it('keeps code blocks as fenced text while restoring math later in the answer', () => {
    const html = '<p>示例代码：</p><pre><code class="language-js">const x = "$a$";</code></pre><p>公式 $b^2$。</p>'
    const parts = importClipboard({ html })
    expect(mathParts(parts).map(p => p.tex)).toEqual(['b^2'])
    const plain = flowToPlain(parts)
    expect(plain).toContain('```js\nconst x = "$a$";\n```')
    expect(plain).toContain('公式 $b^2$')
  })

  it('falls back to plain text when HTML has no math', () => {
    const parts = importClipboard({ html: '<p>普通文本</p>', plain: '由 $a/b$ 出发' })
    expect(mathParts(parts).map(p => p.tex)).toEqual(['a/b'])
  })
})
