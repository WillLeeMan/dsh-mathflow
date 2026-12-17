import { describe, expect, it } from 'vitest'
import { linearToLatex, linearToLatexDetailed } from '../src/lib/linear'

describe('natural formula input', () => {
  const cases: [string, string][] = [
    ['a/b', '\\frac{a}{b}'],
    ['(a+b)/(c+d)', '\\frac{a+b}{c+d}'],
    ['x^2', 'x^{2}'],
    ['x_1', 'x_{1}'],
    ['x_i^2', 'x_{i}^{2}'],
    ['sqrt(x)', '\\sqrt{x}'],
    ['sqrt(x^2+1)', '\\sqrt{x^{2}+1}'],
    ['alpha', '\\alpha'],
    ['beta', '\\beta'],
    ['omega', '\\omega'],
    ['pi', '\\pi'],
    ['inf', '\\infty'],
    ['x >= y', 'x \\geq y'],
    ['x <= y', 'x \\leq y'],
    ['x != y', 'x \\neq y'],
    ['x -> y', 'x \\to y'],
    ['root(3,x)', '\\sqrt[3]{x}'],
    ['frac(a+b,c)', '\\frac{a+b}{c}'],
    ['abs(x-1)', '\\left|x-1\\right|'],
    ['sin(x)', '\\sin\\left(x\\right)'],
    ['K_p s^2', 'K_{p}s^{2}'],
    ['e^{-st} f(t)', 'e^{-st}f\\left(t\\right)'],
    ['alpha x + beta', '\\alpha x+\\beta'],
    ['(a)+(b)/c', '\\left(a\\right)+\\frac{b}{c}'],
    ['((a)+(b))/c', '\\frac{\\left(a\\right)+\\left(b\\right)}{c}'],
    ['a/b/c', '\\frac{\\frac{a}{b}}{c}'],
    ['2x', '2x'],
    ['2.*x', '2 \\odot x'],
    ['sin^2(x)+cos^2(x)=1', '\\sin^{2}\\left(x\\right)+\\cos^{2}\\left(x\\right) = 1'],
    ['f(x,y)', 'f\\left(x, y\\right)'],
  ]
  for (const [input, expected] of cases) {
    it(`${input} → ${expected}`, () => {
      expect(linearToLatex(input)).toBe(expected)
    })
  }

  it('reports an error without throwing or altering the caller input', () => {
    for (const bad of ['x +', '(x+1', 'x ** 2', '\\unknown{x}', 'sin(', 'x /']) {
      const result = linearToLatexDetailed(bad)
      expect(result.ok, bad).toBe(false)
      if (!result.ok) expect(result.error.length).toBeGreaterThan(2)
    }
  })

  it('accepts Unicode symbols typed directly in the natural input field', () => {
    expect(linearToLatex('α + β ≤ γ')).toBe('\\alpha+\\beta \\leq \\gamma')
    expect(linearToLatex('x² + y² = r²')).toBe('x^{2}+y^{2} = r^{2}')
  })
})
