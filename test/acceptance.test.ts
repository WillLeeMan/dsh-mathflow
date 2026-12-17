import { describe, expect, it } from 'vitest'
import { importPlainText } from '../src/lib/importer'
import '../src/lib/linear'
import { serializeFlow } from '../src/lib/flow'
import { isValidTex } from '../src/lib/tex'

const ACCEPTANCE_FORMULAS = [
  'G(s)=\\frac{10}{s^2+3s+2}',
  '\\int_0^\\infty e^{-st}f(t)\\,dt',
  '\\frac{\\partial^2 u}{\\partial x^2}',
  '\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}',
  '\\dot{x}=Ax+Bu',
  '\\sum_{i=1}^{n}\\frac{x_i^2}{1+x_i}',
  '\\frac{K_p s^2+K_i s+K_d}{s(s+1)}',
]

describe('required seven-formula acceptance pipeline', () => {
  for (const [index, formula] of ACCEPTANCE_FORMULAS.entries()) {
    it(`#${index + 1} validates, imports inline/display, and serializes with its delimiters`, () => {
      expect(isValidTex(formula, false), formula).toBe(true)
      expect(isValidTex(formula, true), formula).toBe(true)

      const inline = `$${formula}$`
      const inlineParts = importPlainText(inline)
      expect(inlineParts).toEqual([{ type: 'math', tex: formula, display: false }])
      expect(serializeFlow(inlineParts)).toBe(inline)

      const display = `$$\n${formula}\n$$`
      const displayParts = importPlainText(display)
      expect(displayParts).toEqual([{ type: 'math', tex: formula, display: true }])
      expect(serializeFlow(displayParts)).toBe(display)
    })

    it(`#${index + 1} survives Chinese mixed text in original order`, () => {
      const mixed = `已知中文条件，设 $${formula}$，由此可得结论。`
      const parts = importPlainText(mixed)
      const maths = parts.filter(part => part.type === 'math')
      expect(maths).toHaveLength(1)
      expect(maths[0]).toMatchObject({ tex: formula, display: false })
      expect(serializeFlow(parts)).toBe(mixed)
      expect(serializeFlow(importPlainText(serializeFlow(parts)))).toBe(mixed)
    })
  }

  it('all seven coexist with text in a single mixed message and keep order through a round-trip', () => {
    const message = `验收：设 $${ACCEPTANCE_FORMULAS[0]}$，且 $${ACCEPTANCE_FORMULAS[1]}$，以及 $${ACCEPTANCE_FORMULAS[2]}$。矩阵 $${ACCEPTANCE_FORMULAS[3]}$，状态 $${ACCEPTANCE_FORMULAS[4]}$，求和 $${ACCEPTANCE_FORMULAS[5]}$，控制器 $${ACCEPTANCE_FORMULAS[6]}$。`
    const parts = importPlainText(message)
    expect(parts.filter(part => part.type === 'math').map(part => part.tex)).toEqual(ACCEPTANCE_FORMULAS)
    expect(serializeFlow(parts)).toBe(message)
    // Parse the exported draft a second time, mirroring a page reload.
    expect(serializeFlow(importPlainText(serializeFlow(parts)))).toBe(message)
  })
})
