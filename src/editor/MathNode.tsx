/** A Lexical DecoratorNode that renders a visual formula and edits through MathLive. */
import * as React from 'react'
import {
  $applyNodeReplacement,
  DecoratorNode,
  type EditorConfig,
  type EditorThemeClasses,
  type LexicalNode,
  type NodeKey,
  type SerializedLexicalNode,
  type Spread,
} from 'lexical'
import { renderTex, normalizeTex } from '../lib/tex'
import { MathFlowEditorContext } from './context'

export type SerializedMathNode = Spread<{
  tex: string
  display: boolean
}, SerializedLexicalNode>

export interface MathNodeViewProps {
  readonly nodeKey: NodeKey
  readonly tex: string
  readonly display: boolean
}

/** React body rendered into the DecoratorNode host through Lexical's React decorator portal. */
export function MathNodeView({ nodeKey, tex, display }: MathNodeViewProps): React.ReactElement {
  const { openFormulaEditor } = React.useContext(MathFlowEditorContext)
  const html = React.useMemo(() => renderTex(tex, display), [tex, display])
  const onDoubleClick = (event: React.MouseEvent): void => {
    event.preventDefault()
    event.stopPropagation()
    openFormulaEditor(nodeKey)
  }
  const onKeyDown = (event: React.KeyboardEvent): void => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      event.stopPropagation()
      openFormulaEditor(nodeKey)
    }
  }
  return (
    <span
      className={`mf-formula${display ? ' mf-formula-display' : ''}`}
      data-mathflow-formula=""
      data-node-key={nodeKey}
      data-display={display ? 'true' : 'false'}
      data-tex={tex}
      role="button"
      tabIndex={0}
      title="双击编辑公式"
      onDoubleClick={onDoubleClick}
      onKeyDown={onKeyDown}
    >
      {html === null
        ? <span className="mf-formula-fallback">{tex === '' ? '空公式' : tex}</span>
        : <span className="mf-formula-render" dangerouslySetInnerHTML={{ __html: html }} />}
    </span>
  )
}

export class MathNode extends DecoratorNode<React.ReactElement> {
  __tex: string
  __display: boolean

  static getType(): string { return 'mathflow-math' }

  static clone(node: MathNode): MathNode {
    return new MathNode(node.__tex, node.__display, node.__key)
  }

  constructor(tex = '', display = false, key?: NodeKey) {
    super(key)
    this.__tex = normalizeTex(tex)
    this.__display = display
  }

  static importJSON(serialized: SerializedMathNode): MathNode {
    return new MathNode(serialized.tex ?? '', serialized.display === true)
  }

  exportJSON(): SerializedMathNode {
    return { ...super.exportJSON(), type: MathNode.getType(), version: 1, tex: this.__tex, display: this.__display }
  }

  createDOM(_config: EditorConfig): HTMLElement {
    const element = document.createElement('span')
    element.className = 'mf-math-host'
    // The React DecoratorNode is only rendered through the decorator portal;
    // keep the host inline and free of editable text.
    element.contentEditable = 'false'
    return element
  }

  updateDOM(_prevNode: MathNode, _dom: HTMLElement, _config: EditorConfig): boolean { return false }

  decorate(): React.ReactElement {
    return <MathNodeView nodeKey={this.__key} tex={this.__tex} display={this.__display} />
  }

  getTextContent(): string {
    return this.__display ? `$$\n${this.__tex}\n$$` : `$${this.__tex}$`
  }

  getTextContentSize(): number { return this.getTextContent().length }
  isInline(): boolean { return true }
  isKeyboardSelectable(): boolean { return true }
  canBeEmpty(): boolean { return false }

  getTex(): string { return this.getLatest().__tex }
  getDisplay(): boolean { return this.getLatest().__display }

  setFormula(tex: string, display = this.__display): this {
    const writable = this.getWritable()
    writable.__tex = normalizeTex(tex)
    writable.__display = display
    return writable
  }
}

export function $createMathNode(tex = '', display = false): MathNode {
  return $applyNodeReplacement(new MathNode(tex, display))
}

export function $isMathNode(node: LexicalNode | null | undefined): node is MathNode {
  return node instanceof MathNode
}
