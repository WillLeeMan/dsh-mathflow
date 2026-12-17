/** Built-in MathFlow formula palette and engineering templates. */
import type { MathTemplate, TemplateCategory } from './types'

const p = '\\placeholder{}'
const t = (id: string, label: string, tex: string, display?: boolean): MathTemplate =>
  display === undefined ? { id, label, tex } : { id, label, tex, display }

const fraction = `\\frac{${p}}{${p}}`
const subscript = `\\placeholder{}_{${p}}`
const superscript = `\\placeholder{}^{${p}}`
const subSup = `\\placeholder{}_{${p}}^{${p}}`

export const MATH_CATEGORIES: readonly TemplateCategory[] = [
  {
    id: 'basic',
    label: '基础',
    templates: [
      t('plus', '加号', '+'), t('minus', '减号', '-'), t('times', '乘号', '\\times'),
      t('divide', '除号', '\\div'), t('cdot', '点乘', '\\cdot'), t('equals', '等于', '='),
      t('neq', '不等于', '\\neq'), t('approx', '约等于', '\\approx'), t('equiv', '恒等于', '\\equiv'),
      t('pm', '正负号', '\\pm'), t('mp', '负正号', '\\mp'), t('infty', '无穷大', '\\infty'),
      t('leq', '小于等于', '\\leq'), t('geq', '大于等于', '\\geq'), t('ll', '远小于', '\\ll'),
      t('gg', '远大于', '\\gg'), t('propto', '正比于', '\\propto'), t('in', '属于', '\\in'),
      t('notin', '不属于', '\\notin'), t('forall', '任意', '\\forall'), t('exists', '存在', '\\exists'),
      t('Rightarrow', '推出', '\\Rightarrow'), t('Leftrightarrow', '等价于', '\\Leftrightarrow'),
      t('to', '趋于', '\\to'), t('degree', '度数', '^{\\circ}'), t('percent', '百分号', '\\%'),
    ],
  },
  {
    id: 'fraction',
    label: '分数',
    templates: [
      t('frac', '普通分数', fraction), t('frac-nested', '嵌套分数', `\\frac{${p}}{\\frac{${p}}{${p}}}`),
      t('differential', '微分', `\\frac{\\mathrm{d}${p}}{\\mathrm{d}${p}}`),
      t('partial', '偏微分', `\\frac{\\partial ${p}}{\\partial ${p}}`),
      t('second-differential', '二阶微分', `\\frac{\\mathrm{d}^{2}${p}}{\\mathrm{d}${p}^{2}}`),
      t('second-partial', '二阶偏导', `\\frac{\\partial^{2}${p}}{\\partial ${p}^{2}}`),
      t('mixed-partial', '混合偏导', `\\frac{\\partial^{2}${p}}{\\partial ${p}\\,\\partial ${p}}`),
      t('rational', '有理分式', `\\frac{${p}}{${p}^{2}+${p}${p}+${p}}`),
      t('continued', '连分数', `a_0+\\cfrac{1}{a_1+\\cfrac{1}{a_2+\\cdots}}`),
    ],
  },
  {
    id: 'scripts',
    label: '上下标',
    templates: [
      t('sup2', '平方', `\\placeholder{}^{2}`), t('sup-n', 'n 次方', `\\placeholder{}^{n}`),
      t('sup', '上标', superscript), t('sub', '下标', subscript), t('subsup', '上下标组合', subSup),
      t('exp', '指数函数', `e^{${p}}`), t('inverse', '逆', `\\placeholder{}^{-1}`),
      t('transpose', '转置', `\\placeholder{}^{\\mathsf{T}}`), t('dot', '一阶导数点', `\\dot{${p}}`),
      t('ddot', '二阶导数点', `\\ddot{${p}}`), t('hat', '估计值', `\\hat{${p}}`),
      t('bar', '平均值', `\\bar{${p}}`), t('tilde', '波浪号', `\\tilde{${p}}`),
      t('vector', '向量', `\\vec{${p}}`), t('overline', '上划线', `\\overline{${p}}`),
      t('prime', '导数撇号', `\\placeholder{}'`), t('factorial', '阶乘', `\\placeholder{}!`),
    ],
  },
  {
    id: 'radical',
    label: '根式',
    templates: [
      t('sqrt', '平方根', `\\sqrt{${p}}`), t('cbrt', '立方根', `\\sqrt[3]{${p}}`),
      t('nth-root', 'n 次根式', `\\sqrt[${p}]{${p}}`), t('sqrt-frac', '分式平方根', `\\sqrt{\\frac{${p}}{${p}}}`),
      t('nested-root', '嵌套根式', `\\sqrt{${p}+\\sqrt{${p}}}`),
    ],
  },
  {
    id: 'integral',
    label: '积分',
    templates: [
      t('int-indef', '不定积分', `\\int ${p}\\,\\mathrm{d}${p}`),
      t('int-def', '定积分', `\\int_{${p}}^{${p}} ${p}\\,\\mathrm{d}${p}`),
      t('int-improper', '无穷区间积分', `\\int_{${p}}^{\\infty} ${p}\\,\\mathrm{d}${p}`),
      t('iint', '二重积分', `\\iint_{${p}} ${p}\\,\\mathrm{d}${p}\\,\\mathrm{d}${p}`),
      t('iiint', '三重积分', `\\iiint_{${p}} ${p}\\,\\mathrm{d}${p}\\,\\mathrm{d}${p}\\,\\mathrm{d}${p}`),
      t('oint', '闭合曲线积分', `\\oint_{${p}} ${p}\\,\\mathrm{d}${p}`),
      t('int-by-parts', '分部积分', `\\int u\\,\\mathrm{d}v=uv-\\int v\\,\\mathrm{d}u`),
      t('int-gaussian', '高斯积分', `\\int_{-\\infty}^{\\infty}e^{-x^{2}}\\,\\mathrm{d}x=\\sqrt{\\pi}`),
    ],
  },
  {
    id: 'largeop',
    label: '大型运算符',
    templates: [
      t('sum', '求和', `\\sum_{${p}}^{${p}} ${p}`),
      t('prod', '求积', `\\prod_{${p}}^{${p}} ${p}`),
      t('lim', '极限', `\\lim_{${p}\\to ${p}} ${p}`),
      t('lim-inf', '趋于无穷的极限', `\\lim_{${p}\\to\\infty} ${p}`),
      t('bigcup', '并集', `\\bigcup_{${p}}^{${p}} ${p}`),
      t('bigcap', '交集', `\\bigcap_{${p}}^{${p}} ${p}`),
      t('max', '最大值', `\\max_{${p}} ${p}`), t('min', '最小值', `\\min_{${p}} ${p}`),
      t('argmax', '最大点', `\\operatorname*{arg\\,max}_{${p}} ${p}`),
      t('argmin', '最小点', `\\operatorname*{arg\\,min}_{${p}} ${p}`),
      t('coprod', '余积', `\\coprod_{${p}}^{${p}} ${p}`),
      t('bigoplus', '直和', `\\bigoplus_{${p}} ${p}`),
    ],
  },
  {
    id: 'function',
    label: '函数',
    templates: [
      t('sin', '正弦', `\\sin(\\placeholder{})`), t('cos', '余弦', `\\cos(\\placeholder{})`),
      t('tan', '正切', `\\tan(\\placeholder{})`), t('cot', '余切', `\\cot(\\placeholder{})`),
      t('sec', '正割', `\\sec(\\placeholder{})`), t('csc', '余割', `\\csc(\\placeholder{})`),
      t('arcsin', '反正弦', `\\arcsin(\\placeholder{})`), t('arccos', '反余弦', `\\arccos(\\placeholder{})`),
      t('arctan', '反正切', `\\arctan(\\placeholder{})`), t('sinh', '双曲正弦', `\\sinh(\\placeholder{})`),
      t('cosh', '双曲余弦', `\\cosh(\\placeholder{})`), t('tanh', '双曲正切', `\\tanh(\\placeholder{})`),
      t('exp', '指数', `\\exp(\\placeholder{})`), t('ln', '自然对数', `\\ln(\\placeholder{})`),
      t('log', '常用对数', `\\log(\\placeholder{})`), t('log-base', '换底对数', `\\log_{${p}}(\\placeholder{})`),
      t('sin2', '正弦平方', `\\sin^{2}(\\placeholder{})`), t('abs', '绝对值函数', `\\left|${p}\\right|`),
      t('sgn', '符号函数', `\\operatorname{sgn}(\\placeholder{})`), t('erf', '误差函数', `\\operatorname{erf}(\\placeholder{})`),
    ],
  },
  {
    id: 'matrix',
    label: '矩阵',
    templates: [
      t('bmatrix2', '2×2 矩阵', `\\begin{bmatrix}${p}&${p}\\\\${p}&${p}\\end{bmatrix}`),
      t('bmatrix3', '3×3 矩阵', `\\begin{bmatrix}${p}&${p}&${p}\\\\${p}&${p}&${p}\\\\${p}&${p}&${p}\\end{bmatrix}`),
      t('pmatrix2', '圆括号矩阵', `\\begin{pmatrix}${p}&${p}\\\\${p}&${p}\\end{pmatrix}`),
      t('vmatrix2', '二阶行列式', `\\begin{vmatrix}${p}&${p}\\\\${p}&${p}\\end{vmatrix}`),
      t('vmatrix3', '三阶行列式', `\\begin{vmatrix}${p}&${p}&${p}\\\\${p}&${p}&${p}\\\\${p}&${p}&${p}\\end{vmatrix}`),
      t('identity2', '二阶单位矩阵', `\\begin{bmatrix}1&0\\\\0&1\\end{bmatrix}`),
      t('identity3', '三阶单位矩阵', `\\begin{bmatrix}1&0&0\\\\0&1&0\\\\0&0&1\\end{bmatrix}`),
      t('rect23', '2×3 矩阵', `\\begin{bmatrix}${p}&${p}&${p}\\\\${p}&${p}&${p}\\end{bmatrix}`),
      t('rect32', '3×2 矩阵', `\\begin{bmatrix}${p}&${p}\\\\${p}&${p}\\\\${p}&${p}\\end{bmatrix}`),
      t('row', '行向量', `\\begin{bmatrix}${p}&${p}&\\cdots&${p}\\end{bmatrix}`),
      t('column', '列向量', `\\begin{bmatrix}${p}\\\\${p}\\\\\\vdots\\\\${p}\\end{bmatrix}`),
      t('block', '分块矩阵', `\\left[\\begin{array}{c|c}A&B\\\\\\hline C&D\\end{array}\\right]`),
      t('augmented', '增广矩阵', `\\left[\\begin{array}{cc|c}${p}&${p}&${p}\\\\${p}&${p}&${p}\\end{array}\\right]`),
    ],
  },
  {
    id: 'bracket',
    label: '括号',
    templates: [
      t('paren', '圆括号', `\\left(${p}\\right)`), t('square', '方括号', `\\left[${p}\\right]`),
      t('brace', '大括号', `\\left\\{${p}\\right\\}`), t('abs', '绝对值', `\\left|${p}\\right|`),
      t('norm', '范数', `\\left\\|${p}\\right\\|`), t('angle', '夹角括号', `\\left\\langle ${p}\\right\\rangle`),
      t('floor', '向下取整', `\\left\\lfloor ${p}\\right\\rfloor`),
      t('ceil', '向上取整', `\\left\\lceil ${p}\\right\\rceil`),
      t('interval', '闭区间', `\\left[${p},${p}\\right]`),
      t('open-interval', '开区间', `\\left(${p},${p}\\right)`),
      t('paren-frac', '分式圆括号', `\\left(\\frac{${p}}{${p}}\\right)`),
      t('set', '集合', `\\left\\{${p}\\mid ${p}\\right\\}`),
    ],
  },
  {
    id: 'greek',
    label: '希腊字母',
    templates: [
      t('alpha', 'alpha', '\\alpha'), t('beta', 'beta', '\\beta'), t('gamma', 'gamma', '\\gamma'),
      t('delta', 'delta', '\\delta'), t('epsilon', 'epsilon', '\\epsilon'), t('varepsilon', 'varepsilon', '\\varepsilon'),
      t('zeta', 'zeta', '\\zeta'), t('eta', 'eta', '\\eta'), t('theta', 'theta', '\\theta'),
      t('vartheta', 'vartheta', '\\vartheta'), t('iota', 'iota', '\\iota'), t('kappa', 'kappa', '\\kappa'),
      t('lambda', 'lambda', '\\lambda'), t('mu', 'mu', '\\mu'), t('nu', 'nu', '\\nu'),
      t('xi', 'xi', '\\xi'), t('omicron', 'omicron', '\\omicron'), t('pi', 'pi', '\\pi'),
      t('varpi', 'varpi', '\\varpi'), t('rho', 'rho', '\\rho'), t('varrho', 'varrho', '\\varrho'),
      t('sigma', 'sigma', '\\sigma'), t('varsigma', 'varsigma', '\\varsigma'), t('tau', 'tau', '\\tau'),
      t('upsilon', 'upsilon', '\\upsilon'), t('phi', 'phi', '\\phi'), t('varphi', 'varphi', '\\varphi'),
      t('chi', 'chi', '\\chi'), t('psi', 'psi', '\\psi'), t('omega', 'omega', '\\omega'),
      t('Gamma', '大写 Gamma', '\\Gamma'), t('Delta', '大写 Delta', '\\Delta'), t('Theta', '大写 Theta', '\\Theta'),
      t('Lambda', '大写 Lambda', '\\Lambda'), t('Xi', '大写 Xi', '\\Xi'), t('Pi', '大写 Pi', '\\Pi'),
      t('Sigma', '大写 Sigma', '\\Sigma'), t('Upsilon', '大写 Upsilon', '\\Upsilon'), t('Phi', '大写 Phi', '\\Phi'),
      t('Psi', '大写 Psi', '\\Psi'), t('Omega', '大写 Omega', '\\Omega'),
    ],
  },
  {
    id: 'engineering',
    label: '工程数学',
    templates: [
      t('transfer-function', '传递函数', `G(s)=\\frac{${p}}{${p}}`),
      t('closed-loop', '闭环传递函数', `\\Phi(s)=\\frac{G(s)}{1+G(s)H(s)}`),
      t('pid', 'PID 控制器', `u(t)=K_p e(t)+K_i\\int_0^t e(\\tau)\\,\\mathrm{d}\\tau+K_d\\frac{\\mathrm{d}e(t)}{\\mathrm{d}t}`),
      t('state-space', '状态空间方程', `\\dot{x}=Ax+Bu,\\qquad y=Cx+Du`, true),
      t('ode', '微分方程', `\\ddot{y}+2\\zeta\\omega_n\\dot{y}+\\omega_n^2y=\\omega_n^2u(t)`),
      t('second-order', '二阶系统', `G(s)=\\frac{\\omega_n^2}{s^2+2\\zeta\\omega_n s+\\omega_n^2}`),
      t('characteristic', '特征方程', `\\det(\\lambda I-A)=0`),
      t('lyapunov', '李雅普诺夫函数', `V(x)=x^{\\mathsf{T}}Px>0,\\qquad \\dot{V}(x)=-x^{\\mathsf{T}}Qx<0`, true),
      t('jacobian', '雅可比矩阵', `J=\\begin{bmatrix}\\frac{\\partial f_1}{\\partial x_1}&\\cdots&\\frac{\\partial f_1}{\\partial x_n}\\\\\\vdots&\\ddots&\\vdots\\\\\\frac{\\partial f_m}{\\partial x_1}&\\cdots&\\frac{\\partial f_m}{\\partial x_n}\\end{bmatrix}`, true),
      t('laplace', '拉普拉斯变换', `F(s)=\\mathcal{L}\\{f(t)\\}=\\int_0^{\\infty}e^{-st}f(t)\\,\\mathrm{d}t`, true),
      t('fourier', '傅里叶变换', `\\hat{f}(\\xi)=\\mathcal{F}\\{f(t)\\}=\\int_{-\\infty}^{\\infty}f(t)e^{-2\\pi i\\xi t}\\,\\mathrm{d}t`, true),
      t('optimization', '优化目标函数', `\\min_{x\\in\\mathbb{R}^n}\\ f(x)\\quad \\text{s.t.}\\quad g_i(x)\\le 0,\\ h_j(x)=0`, true),
    ],
  },
]

/** Build an arbitrary n×m matrix template with empty MathLive placeholders. */
export function matrixTemplate(rows: number, columns: number, env: 'bmatrix' | 'pmatrix' | 'vmatrix' = 'bmatrix'): string {
  const r = Math.max(1, Math.min(8, Math.round(rows)))
  const c = Math.max(1, Math.min(8, Math.round(columns)))
  const lines: string[] = []
  for (let i = 0; i < r; i += 1) lines.push(Array.from({ length: c }, () => p).join('&'))
  return `\\begin{${env}}${lines.join('\\\\')}\\end{${env}}`
}

/** Look up a palette template by its stable id. */
export function findTemplate(id: string): MathTemplate | undefined {
  for (const category of MATH_CATEGORIES) {
    const match = category.templates.find(template => template.id === id)
    if (match !== undefined) return match
  }
  return undefined
}
