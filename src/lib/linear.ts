/**
 * MathFlow's local "natural input" parser.
 *
 * It is only used while editing formulas. Ordinary chat text, code and paths
 * never pass through this module. The accepted grammar is a small subset of
 * calculator-style notation and builds real TeX structures (fractions,
 * radicals, scripts) rather than displaying syntax.
 */
import { isValidTex } from './tex'
import { installLinearParser, unicodeExpressionToLinear } from './importer'

export interface LinearParseSuccess {
  readonly ok: true
  readonly tex: string
}
export interface LinearParseFailure {
  readonly ok: false
  readonly error: string
}
export type LinearParseResult = LinearParseSuccess | LinearParseFailure

type Token =
  | { readonly k: 'num'; readonly v: string; readonly at: number }
  | { readonly k: 'atom'; readonly v: string; readonly at: number }
  | { readonly k: 'rel'; readonly v: string; readonly at: number }
  | { readonly k: 'op'; readonly v: string; readonly at: number }
  | { readonly k: 'lparen' | 'rparen' | 'lbrace' | 'rbrace' | 'lbracket' | 'rbracket' | 'comma'; readonly v: string; readonly at: number }

const GREEK = [
  'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta', 'theta', 'vartheta',
  'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'omicron', 'pi', 'varpi', 'rho', 'varrho',
  'sigma', 'varsigma', 'tau', 'upsilon', 'phi', 'varphi', 'chi', 'psi', 'omega',
  'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Upsilon', 'Phi', 'Psi', 'Omega',
]
const GREEK_COMMAND = new Set(GREEK)
const OPERATOR_WORDS = [
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh',
  'exp', 'ln', 'log', 'lg', 'lim', 'max', 'min', 'det', 'gcd', 'arg', 'Re', 'Im', 'sup',
  'sum', 'prod', 'int', 'iint', 'iiint', 'oint', 'partial', 'nabla', 'infty',
]
const RELATION_WORDS: Record<string, string> = {
  '>=': '\\geq', '<=': '\\leq', '!=': '\\neq', '==': '=', '->': '\\to', '=>': '\\Rightarrow',
  '~=': '\\approx', 'leq': '\\leq', 'geq': '\\geq', 'neq': '\\neq', 'approx': '\\approx',
  'equiv': '\\equiv', 'to': '\\to', 'leq ': '\\leq',
}
const MULTIPLICATION_WORDS: Record<string, string> = {
  '*': '\\cdot', '.*': '\\odot', 'times': '\\times', '/': '/', './': '/', 'div': '\\div',
}
const REL_COMMANDS = new Set(['leq', 'geq', 'neq', 'approx', 'equiv', 'to', 'Rightarrow', 'Leftrightarrow', 'in', 'notin', 'subset', 'subseteq', 'll', 'gg', 'propto'])
const MUL_COMMANDS = new Set(['cdot', 'times', 'div', 'odot', 'oslash'])

class ParseError extends Error {
  constructor(message: string, readonly at: number) {
    super(message)
  }
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  const isDigit = (c: string | undefined): boolean => c !== undefined && c >= '0' && c <= '9'
  while (i < input.length) {
    const ch = input[i]
    if (/\s/.test(ch)) { i += 1; continue }
    const at = i
    const rest = input.slice(i)
    const multi = /^(>=|<=|!=|==|->|=>|~=|\.\*|\.\/|\.\^)/.exec(rest)
    if (multi !== null) {
      const raw = multi[1]
      if (raw === '.^') { tokens.push({ k: 'op', v: '^', at }); i += 2; continue }
      if (raw in RELATION_WORDS) tokens.push({ k: 'rel', v: RELATION_WORDS[raw], at })
      else if (raw in MULTIPLICATION_WORDS) tokens.push({ k: 'op', v: MULTIPLICATION_WORDS[raw], at })
      else throw new ParseError(`无法识别运算符 “${raw}”`, at)
      i += raw.length
      continue
    }
    if (ch === '\\') {
      const m = /^\\([A-Za-z]+)/.exec(rest)
      if (m === null) {
        if (rest[1] === ',' || rest[1] === ';' || rest[1] === ' ' || rest[1] === '!') { i += 2; continue }
        throw new ParseError('反斜杠后缺少命令名', at)
      }
      const name = m[1]
      if (REL_COMMANDS.has(name)) tokens.push({ k: 'rel', v: `\\${name}`, at })
      else if (MUL_COMMANDS.has(name)) tokens.push({ k: 'op', v: `\\${name}`, at })
      else if (GREEK_COMMAND.has(name) || OPERATOR_WORDS.includes(name)) tokens.push({ k: 'atom', v: `\\${name}`, at })
      else throw new ParseError(`不支持的 TeX 命令 \\${name}，请直接用图形按钮或自然输入`, at)
      i += m[0].length
      continue
    }
    if (isDigit(ch) || (ch === '.' && isDigit(input[i + 1]))) {
      const m = /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(rest)!
      tokens.push({ k: 'num', v: m[0], at })
      i += m[0].length
      continue
    }
    if (/[A-Za-z]/.test(ch)) {
      const m = /^[A-Za-z]+/.exec(rest)!
      const word = m[0]
      if (word in RELATION_WORDS) tokens.push({ k: 'rel', v: RELATION_WORDS[word], at })
      else if (word in MULTIPLICATION_WORDS) tokens.push({ k: 'op', v: MULTIPLICATION_WORDS[word], at })
      else if (GREEK_COMMAND.has(word)) tokens.push({ k: 'atom', v: `\\${word}`, at })
      else if (word === 'inf' || word === 'infty') tokens.push({ k: 'atom', v: '\\infty', at })
      else if (OPERATOR_WORDS.includes(word)) tokens.push({ k: 'atom', v: `\\${word}`, at })
      else tokens.push({ k: 'atom', v: word, at })
      i += word.length
      continue
    }
    if (ch === '(' || ch === ')') { tokens.push({ k: ch === '(' ? 'lparen' : 'rparen', v: ch, at }); i += 1; continue }
    if (ch === '[' || ch === ']') { tokens.push({ k: ch === '[' ? 'lbracket' : 'rbracket', v: ch, at }); i += 1; continue }
    if (ch === '{' || ch === '}') { tokens.push({ k: ch === '{' ? 'lbrace' : 'rbrace', v: ch, at }); i += 1; continue }
    if (ch === ',') { tokens.push({ k: 'comma', v: ch, at }); i += 1; continue }
    if (ch === '+' || ch === '-') { tokens.push({ k: 'op', v: ch, at }); i += 1; continue }
    if (ch === '*' || ch === '/') { tokens.push({ k: 'op', v: MULTIPLICATION_WORDS[ch] ?? ch, at }); i += 1; continue }
    if (ch === '^' || ch === '_' || ch === '!') { tokens.push({ k: 'op', v: ch, at }); i += 1; continue }
    if (ch === '=' || ch === '<' || ch === '>') { tokens.push({ k: 'rel', v: ch, at }); i += 1; continue }
    if (ch === '%') { tokens.push({ k: 'atom', v: '\\%', at }); i += 1; continue }
    throw new ParseError(`不支持的字符 “${ch}”`, at)
  }
  return tokens
}

function startsAtom(token: Token | undefined): boolean {
  return token !== undefined && (token.k === 'num' || token.k === 'atom' || token.k === 'lparen' || token.k === 'lbrace' || token.k === 'lbracket')
}

function endsWithControlWord(tex: string): boolean {
  return /\\[A-Za-z]+$/.test(tex)
}

function joinImplicit(left: string, right: string): string {
  if (left === '') return right
  if (right === '') return left
  if (endsWithControlWord(left) && /^[A-Za-z0-9]/.test(right)) return `${left} ${right}`
  return `${left}${right}`
}

/** Remove one pair of outer grouping delimiters when they wrap the whole expression. */
function stripOuterGroup(tex: string): string {
  const t = tex.trim()
  if (t.startsWith('\\left') && t.endsWith('\\right)')) {
    // Only remove the delimiters when the opening \left at index 0 is matched
    // by the closing \right at the very end (not `(a)+(b)`).
    let depth = 0
    for (let i = 0; i < t.length; i += 1) {
      if (t.startsWith('\\left', i)) { depth += 1; i += 4; continue }
      if (t.startsWith('\\right', i)) {
        depth -= 1
        if (depth === 0) {
          if (i + 7 === t.length) return t.slice('\\left('.length, -'\\right)'.length).trim()
          break
        }
        i += 5
      }
    }
  }
  if (t.startsWith('\\left[') && t.endsWith('\\right]')) {
    let depth = 0
    for (let i = 0; i < t.length; i += 1) {
      if (t.startsWith('\\left', i)) { depth += 1; i += 4; continue }
      if (t.startsWith('\\right', i)) {
        depth -= 1
        if (depth === 0) {
          if (i + 7 === t.length) return t.slice('\\left['.length, -'\\right]'.length).trim()
          break
        }
        i += 5
      }
    }
  }
  if (t.startsWith('{') && t.endsWith('}')) {
    let depth = 0
    let closesAtEnd = false
    for (let i = 0; i < t.length; i += 1) {
      if (t[i] === '\\') { i += 1; continue }
      if (t[i] === '{') depth += 1
      else if (t[i] === '}') {
        depth -= 1
        if (depth === 0) { closesAtEnd = i === t.length - 1; break }
      }
    }
    if (closesAtEnd) return t.slice(1, -1).trim()
  }
  return t
}

function relationalSymbol(v: string): string {
  return v === '==' ? '=' : v
}

class Parser {
  private pos = 0
  constructor(private readonly tokens: Token[]) {}

  private peek(): Token | undefined { return this.tokens[this.pos] }
  private take(): Token {
    const token = this.tokens[this.pos]
    if (token === undefined) throw new ParseError('表达式不完整', this.tokens[this.tokens.length - 1]?.at ?? 0)
    this.pos += 1
    return token
  }

  parse(): string {
    if (this.tokens.length === 0) throw new ParseError('请输入一个数学表达式', 0)
    const result = this.parseExpression()
    const next = this.peek()
    if (next !== undefined) throw new ParseError(`“${next.v}” 前缺少运算符`, next.at)
    return result
  }

  private parseExpression(): string {
    return this.parseRelation()
  }

  private parseRelation(): string {
    let left = this.parseAdd()
    while (this.peek()?.k === 'rel') {
      const op = this.take() as Extract<Token, { k: 'rel' }>
      const right = this.parseAdd()
      left = `${left} ${relationalSymbol(op.v)} ${right}`
    }
    return left
  }

  private parseAdd(): string {
    let left = this.parseMultiplicative()
    for (;;) {
      const token = this.peek()
      if (token?.k !== 'op' || (token.v !== '+' && token.v !== '-')) break
      this.take()
      const right = this.parseMultiplicative()
      left = `${left}${token.v}${right}`
    }
    return left
  }

  private parseMultiplicative(): string {
    let left = this.parseUnary()
    for (;;) {
      const token = this.peek()
      if (token?.k === 'op' && (token.v === '\\cdot' || token.v === '\\times' || token.v === '\\div' || token.v === '\\odot' || token.v === '\\oslash')) {
        this.take()
        const right = this.parseUnary()
        left = token.v === '\\div'
          ? `\\frac{${stripOuterGroup(left)}}{${stripOuterGroup(right)}}`
          : `${left} ${token.v} ${right}`
        continue
      }
      if (token?.k === 'op' && token.v === '/') {
        this.take()
        const right = this.parseUnary()
        left = `\\frac{${stripOuterGroup(left)}}{${stripOuterGroup(right)}}`
        continue
      }
      if (startsAtom(token)) {
        const right = this.parseUnary()
        left = joinImplicit(left, right)
        continue
      }
      break
    }
    return left
  }

  private parseUnary(): string {
    const token = this.peek()
    if (token?.k === 'op' && token.v === '-') {
      this.take()
      return `-${this.parseUnary()}`
    }
    if (token?.k === 'op' && token.v === '+') { this.take(); return this.parseUnary() }
    return this.parsePostfix()
  }

  private parsePostfix(): string {
    let base = this.parseAtom()
    for (;;) {
      const token = this.peek()
      if (token?.k !== 'op') break
      if (token.v === '^' || token.v === '_') {
        this.take()
        const script = this.parseScriptOperand()
        base = `${base}${token.v === '^' ? '^' : '_'}{${script}}`
        continue
      }
      if (token.v === '!') {
        this.take()
        base = `${base}!`
        continue
      }
      break
    }
    return base
  }

  /** Raw group content (without size wrappers) for a script operand. */
  private parseScriptOperand(): string {
    const token = this.peek()
    if (token?.k === 'lbrace') {
      this.take()
      const inner = this.parseRelation()
      const close = this.take()
      if (close.k !== 'rbrace') throw new ParseError('缺少右花括号 }', close.at)
      return inner
    }
    if (token?.k === 'lparen' || token?.k === 'lbracket') {
      const open = this.take()
      const inner = this.parseRelation()
      const close = this.take()
      const expected = open.k === 'lparen' ? 'rparen' : 'rbracket'
      if (close.k !== expected) throw new ParseError('上下标里的括号不匹配', close.at)
      return inner
    }
    const sign = this.peek()
    if (sign?.k === 'op' && (sign.v === '-' || sign.v === '+')) {
      this.take()
      return sign.v === '-' ? `-${this.parseAtom()}` : this.parseAtom()
    }
    return this.parseAtom()
  }

  private parseAtom(): string {
    const token = this.take()
    switch (token.k) {
      case 'num': return token.v
      case 'atom': {
        const word = token.v
        // sqrt(x): a radical is not a prefix command in TeX; build the real
        // root rather than emitting `\sqrt` followed by a separate group.
        if (word === 'sqrt' || word === 'root' || word === 'frac' || word === 'abs' || word === 'norm') {
          return this.parseSpecialFunction(word, token.at)
        }
        return word
      }
      case 'lparen': {
        const inner = this.parseCommaList()
        const close = this.take()
        if (close.k !== 'rparen') throw new ParseError('缺少右圆括号 )', close.at)
        return `\\left(${inner}\\right)`
      }
      case 'lbracket': {
        const inner = this.parseCommaList()
        const close = this.take()
        if (close.k !== 'rbracket') throw new ParseError('缺少右方括号 ]', close.at)
        return `\\left[${inner}\\right]`
      }
      case 'lbrace': {
        const inner = this.parseCommaList()
        const close = this.take()
        if (close.k !== 'rbrace') throw new ParseError('缺少右花括号 }', close.at)
        return `{${inner}}`
      }
      default:
        throw new ParseError(`这里需要数字、变量或左括号，却遇到了 “${token.v}”`, token.at)
    }
  }

  private parseCommaList(): string {
    let result = this.parseRelation()
    while (this.peek()?.k === 'comma') {
      this.take()
      result += `, ${this.parseRelation()}`
    }
    return result
  }

  private parseSpecialFunction(name: string, at: number): string {
    const open = this.peek()
    if (open?.k !== 'lparen') {
      // Without a call it is just the variable/name the user typed.
      return name === 'sqrt' ? `\\mathrm{sqrt}` : `\\mathrm{${name}}`
    }
    this.take()
    const args: string[] = []
    if (this.peek()?.k !== 'rparen') {
      args.push(this.parseRelation())
      while (this.peek()?.k === 'comma') {
        this.take()
        args.push(this.parseRelation())
      }
    }
    const close = this.take()
    if (close.k !== 'rparen') throw new ParseError(`函数 ${name}(...) 缺少右括号`, at)
    if (name === 'sqrt') return `\\sqrt{${stripOuterGroup(args[0] ?? '')}}`
    if (name === 'abs') return `\\left|${stripOuterGroup(args[0] ?? '')}\\right|`
    if (name === 'norm') return `\\left\\|${stripOuterGroup(args[0] ?? '')}\\right\\|`
    if (name === 'frac') {
      if (args.length !== 2) throw new ParseError('frac 需要两个参数：frac(分子, 分母)', at)
      return `\\frac{${stripOuterGroup(args[0])}}{${stripOuterGroup(args[1])}}`
    }
    if (name === 'root') {
      if (args.length !== 2) throw new ParseError('root 需要两个参数：root(次数, 被开方数)', at)
      return `\\sqrt[${stripOuterGroup(args[0])}]{${stripOuterGroup(args[1])}}`
    }
    return name
  }
}

/**
 * Convert natural input into LaTeX structures. Returns a diagnostic instead of
 * throwing so the editor can keep the user's input on failure.
 */
export function linearToLatexDetailed(input: string): LinearParseResult {
  const normalized = unicodeExpressionToLinear(input)
  try {
    const parser = new Parser(tokenize(normalized))
    const tex = parser.parse().trim()
    if (!isValidTex(tex, false) && !isValidTex(tex, true)) {
      return { ok: false, error: '公式结构不完整，请检查括号、分式或上下标' }
    }
    return { ok: true, tex }
  } catch (error) {
    if (error instanceof ParseError) {
      const where = error.at > 0 ? `（第 ${error.at + 1} 个字符附近）` : ''
      return { ok: false, error: `${error.message}${where}` }
    }
    return { ok: false, error: '无法解析这个表达式' }
  }
}

/** Natural input → TeX, or null when the input cannot be parsed reliably. */
export function linearToLatex(input: string): string | null {
  const result = linearToLatexDetailed(input)
  return result.ok ? result.tex : null
}

installLinearParser(linearToLatex)

/** Shortcut map installed on every MathLive mathfield. */
export const MATHFLOW_INLINE_SHORTCUTS: Readonly<Record<string, string>> = {
  alpha: '\\alpha', beta: '\\beta', gamma: '\\gamma', delta: '\\delta', epsilon: '\\epsilon',
  theta: '\\theta', lambda: '\\lambda', mu: '\\mu', pi: '\\pi', rho: '\\rho', sigma: '\\sigma',
  tau: '\\tau', phi: '\\phi', chi: '\\chi', psi: '\\psi', omega: '\\omega',
  Gamma: '\\Gamma', Delta: '\\Delta', Theta: '\\Theta', Lambda: '\\Lambda', Pi: '\\Pi',
  Sigma: '\\Sigma', Phi: '\\Phi', Psi: '\\Psi', Omega: '\\Omega',
  inf: '\\infty', infty: '\\infty', '>=': '\\geq', '<=': '\\leq', '!=': '\\neq',
  '->': '\\to', '=>': '\\Rightarrow', '~=': '\\approx', '+-': '\\pm',
}
