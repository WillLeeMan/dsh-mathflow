import { describe, expect, it } from 'vitest'
import katex from 'katex'
import { MATH_CATEGORIES, findTemplate, matrixTemplate } from '../src/lib/templates'
import {
  delimitedMath, isValidTex, normalizeTex, removePlaceholderCommands, renderTex, templatePreviewTex,
} from '../src/lib/tex'

const ACCEPTANCE = [
  'G(s)=\\frac{10}{s^2+3s+2}',
  '\\int_0^\\infty e^{-st}f(t)\\,dt',
  '\\frac{\\partial^2 u}{\\partial x^2}',
  '\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}',
  '\\dot{x}=Ax+Bu',
  '\\sum_{i=1}^{n}\\frac{x_i^2}{1+x_i}',
  '\\frac{K_p s^2+K_i s+K_d}{s(s+1)}',
]

describe('TeX normalization', () => {
  it('validates every required acceptance formula', () => {
    for (const tex of ACCEPTANCE) {
      expect(isValidTex(tex), tex).toBe(true)
      expect(renderTex(tex)).toContain('class="katex"')
    }
  })

  it('removes MathLive placeholders and keeps their editable bodies', () => {
    expect(removePlaceholderCommands('\\frac{\\placeholder{}}{\\placeholder[den]{x+1}}')).toBe('\\frac{}{x+1}')
    expect(normalizeTex('  \\placeholder{}x^2\\mleft(x\\mright) ')).toBe('x^2\\left(x\\right)')
    expect(templatePreviewTex('\\frac{\\placeholder{}}{\\placeholder{}}')).toBe('\\frac{\\boxed{\\phantom{0}}}{\\boxed{\\phantom{0}}}')
  })

  it('distinguishes inline and display delimiters', () => {
    expect(delimitedMath('a^2', false)).toBe('$a^2$')
    expect(delimitedMath('\\frac{a}{b}', true)).toBe('$$\n\\frac{a}{b}\n$$')
  })

  it('renders invalid TeX as an explicit error rather than executing commands', () => {
    expect(renderTex('\\def\\x{\\href{javascript:alert(1)}{click}}\\x')).not.toContain('<a href="javascript:')
    expect(renderTex('\\frac{', false)).toContain('katex-error')
  })
})

describe('toolbar templates', () => {
  it('contains all requested palette categories', () => {
    expect(MATH_CATEGORIES.map(c => c.label)).toEqual([
      '基础', '分数', '上下标', '根式', '积分', '大型运算符', '函数', '矩阵', '括号', '希腊字母', '工程数学',
    ])
  })

  it('every preview typesets without a KaTeX error', () => {
    for (const category of MATH_CATEGORIES) {
      expect(category.templates.length, category.label).toBeGreaterThan(0)
      for (const template of category.templates) {
        const preview = templatePreviewTex(template.tex)
        expect(() => katex.renderToString(preview, { displayMode: false, throwOnError: true, strict: 'ignore' }), template.id).not.toThrow()
        expect(isValidTex(removePlaceholderCommands(template.tex), Boolean(template.display)), template.id).toBe(true)
      }
    }
  })

  it('contains every requested engineering template', () => {
    const labels = MATH_CATEGORIES.find(c => c.id === 'engineering')!.templates.map(t => t.label)
    for (const wanted of ['传递函数', '闭环传递函数', 'PID 控制器', '状态空间方程', '微分方程', '二阶系统', '特征方程', '李雅普诺夫函数', '雅可比矩阵', '拉普拉斯变换', '傅里叶变换', '优化目标函数']) {
      expect(labels).toContain(wanted)
    }
    expect(findTemplate('transfer-function')?.label).toBe('传递函数')
  })

  it('builds arbitrary row/column matrices and clamps to 1..8', () => {
    const matrix = matrixTemplate(3, 4)
    expect(matrix.match(/\\placeholder\{\}/g)?.length).toBe(12)
    expect(matrixTemplate(0, 99).match(/\\placeholder\{\}/g)?.length).toBe(8)
    expect(isValidTex(removePlaceholderCommands(matrix))).toBe(true)
  })
})
