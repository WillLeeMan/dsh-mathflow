/** MathFlow's mixed text/formula composer, built on Lexical and MathLive. */
import * as React from 'react'
import katex from 'katex'
import {
  $addUpdateTag,
  $createParagraphNode,
  $createTextNode,
  $getNodeByKey,
  $getRoot,
  $getSelection,
  $isElementNode,
  $isLineBreakNode,
  $isRangeSelection,
  $isTextNode,
  BLUR_COMMAND,
  COMMAND_PRIORITY_CRITICAL,
  COPY_COMMAND,
  KEY_ENTER_COMMAND,
  KEY_ESCAPE_COMMAND,
  PASTE_COMMAND,
  RootNode,
  SELECTION_CHANGE_COMMAND,
  SKIP_DOM_SELECTION_TAG,
  type LexicalEditor,
  type NodeKey,
  type RangeSelection,
} from 'lexical'
import { LexicalComposer, type InitialConfigType } from '@lexical/react/LexicalComposer'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import { PlainTextPlugin } from '@lexical/react/LexicalPlainTextPlugin'
import { ContentEditable } from '@lexical/react/LexicalContentEditable'
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary'
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin'
import { MATH_CATEGORIES, matrixTemplate, findTemplate } from '../lib/templates'
import { templatePreviewTex, normalizeTex, renderTex } from '../lib/tex'
import { importClipboard, importPlainText, hasMath } from '../lib/importer'
import { linearToLatexDetailed } from '../lib/linear'
import { partsToBlocks, serializeBlocks } from '../lib/flow'
import { loadFavorites, newFavorite, saveFavorites } from '../lib/favorites'
import type { FavoriteTemplate, FlowPart, MathTemplate } from '../lib/types'
import type { RichEditorController } from '../client/state'
import { showToast } from '../client/state'
import { MathFlowEditorContext } from './context'
import { MathLiveField, type MathLiveFieldHandle } from './MathLiveField'
import { $createMathNode, $isMathNode, MathNode } from './MathNode'

export interface RichMathEditorProps {
  readonly sessionId: string
  /** Native draft text captured when the rich editor mounts. */
  readonly initialText: string
  readonly editable: boolean
  readonly onSerialize: (serialized: string) => void
  readonly onSubmit: (accelerated: boolean) => void
  readonly onDeactivate: () => void
  readonly registerController: (controller: RichEditorController | null) => void
}

interface EditingState {
  readonly nodeKey: NodeKey
  readonly initialValue: string
  readonly display: boolean
  readonly revision: number
}

interface MathEditorCommandHandlers {
  onSubmit: (accelerated: boolean) => void
  onDeactivate: () => void
}

const previewCache = new Map<string, string>()

function templatePreviewHtml(template: MathTemplate): string {
  const key = template.id + '\u0000' + template.tex
  const cached = previewCache.get(key)
  if (cached !== undefined) return cached
  let html: string
  try {
    const preview = templatePreviewTex(template.tex)
    html = katex.renderToString(preview, { displayMode: false, throwOnError: true, strict: 'ignore', trust: false })
  } catch {
    html = '<span class="mf-preview-fallback">' + template.label.replace(/[<>&]/g, '') + '</span>'
  }
  previewCache.set(key, html)
  return html
}

function makeEditorConfig(onError: (error: Error) => void): InitialConfigType {
  return {
    namespace: 'mathflow-composer',
    nodes: [MathNode],
    editable: true,
    theme: { paragraph: 'mf-paragraph' },
    onError: (error: Error) => { onError(error) },
  }
}

/** Build the initial Lexical state for a list of paragraph blocks. */
function $populateBlocks(blocks: readonly (readonly FlowPart[])[]): void {
  const root = $getRoot()
  root.clear()
  for (const block of blocks) {
    const paragraph = $createParagraphNode()
    for (const part of block) {
      if (part.type === 'text') {
        if (part.value !== '') paragraph.append($createTextNode(part.value))
      } else {
        paragraph.append($createMathNode(part.tex, part.display))
      }
    }
    root.append(paragraph)
  }
  if (root.getChildrenSize() === 0) root.append($createParagraphNode())
  root.selectEnd()
}

/** Read the current Lexical state into plain paragraph blocks. Call inside a read/update. */
function $readBlocks(): FlowPart[][] {
  const blocks: FlowPart[][] = []
  for (const top of $getRoot().getChildren()) {
    if ($isElementNode(top)) {
      const block: FlowPart[] = []
      for (const child of top.getChildren()) {
        if ($isTextNode(child)) {
          const value = child.getTextContent()
          if (value !== '') block.push({ type: 'text', value })
        } else if ($isMathNode(child)) {
          block.push({ type: 'math', tex: child.getTex(), display: child.getDisplay() })
        } else if ($isLineBreakNode(child)) {
          block.push({ type: 'text', value: '\n' })
        }
      }
      blocks.push(block)
    } else if ($isMathNode(top)) {
      blocks.push([{ type: 'math', tex: top.getTex(), display: top.getDisplay() }])
    } else if ($isTextNode(top)) {
      blocks.push([{ type: 'text', value: top.getTextContent() }])
    }
  }
  return blocks
}

function serializeEditor(editor: LexicalEditor): string {
  return editor.getEditorState().read(() => serializeBlocks($readBlocks()))
}

function $ensureRangeSelection(): RangeSelection | null {
  let selection = $getSelection()
  if (!$isRangeSelection(selection)) {
    const root = $getRoot()
    if (root.getChildrenSize() === 0) root.append($createParagraphNode())
    root.selectEnd()
    selection = $getSelection()
  }
  return $isRangeSelection(selection) ? selection : null
}

/** Replace a collapsed/non-collapsed selection with pasted paragraph blocks. */
function $insertBlocksAtSelection(blocks: readonly (readonly FlowPart[])[]): void {
  let selection = $ensureRangeSelection()
  if (selection === null) return
  if (!selection.isCollapsed()) selection.removeText()
  for (let index = 0; index < blocks.length; index += 1) {
    if (index > 0) {
      selection.insertParagraph()
      const next = $getSelection()
      if ($isRangeSelection(next)) selection = next
    }
    const block = blocks[index]
    if (block.length === 0) continue
    const nodes = block.map(part => part.type === 'text'
      ? $createTextNode(part.value)
      : $createMathNode(part.tex, part.display))
    selection.insertNodes(nodes)
    const next = $getSelection()
    if ($isRangeSelection(next)) selection = next
  }
}

/** Put the caret after a formula node when editing finishes. */
function $selectAfterNode(key: NodeKey): void {
  const node = $getNodeByKey(key)
  if (node === null) return
  const parent = node.getParent()
  if (parent !== null && $isElementNode(parent)) {
    const index = node.getIndexWithinParent()
    parent.select(index + 1, index + 1)
  } else {
    node.selectNext()
  }
}

/** Install the editor commands and return their disposer. */
function registerEditorCommands(editor: LexicalEditor, handlers: MathEditorCommandHandlers): () => void {
  const disposers: (() => void)[] = []
  disposers.push(editor.registerCommand(KEY_ENTER_COMMAND, (event) => {
    if (event === null) return false
    // Shift+Enter keeps the native line break.
    if (event.shiftKey === true) return false
    // IME confirmation must stay with the input method.
    if (event.isComposing || event.keyCode === 229) return true
    event.preventDefault()
    if (event.repeat === true) return true
    handlers.onSubmit(event.ctrlKey === true || event.metaKey === true)
    return true
  }, COMMAND_PRIORITY_CRITICAL))
  disposers.push(editor.registerCommand(KEY_ESCAPE_COMMAND, (event) => {
    if (event.isComposing || event.keyCode === 229) return false
    event.preventDefault()
    handlers.onDeactivate()
    return true
  }, COMMAND_PRIORITY_CRITICAL))
  disposers.push(editor.registerCommand(PASTE_COMMAND, (event) => {
    const clipboard = event !== null ? (event as ClipboardEvent).clipboardData : null
    if (clipboard === null || clipboard === undefined) return false
    if (clipboard.files !== undefined && clipboard.files.length > 0) {
      showToast('附件请使用输入框的回形针按钮添加，或按 Esc 返回原生输入框后粘贴', 'info')
      event.preventDefault()
      return true
    }
    const html = clipboard.getData('text/html')
    const plain = clipboard.getData('text/plain')
    if (plain === '' && html === '') return false
    const parts = importClipboard({ html, plain })
    if (!hasMath(parts)) return false // ordinary text keeps Lexical's own paste.
    event.preventDefault()
    editor.update(() => { $insertBlocksAtSelection(partsToBlocks(parts)) }, { discrete: true })
    return true
  }, COMMAND_PRIORITY_CRITICAL))
  disposers.push(editor.registerCommand(COPY_COMMAND, (event) => {
    if (event === null) return false
    const text = editor.getEditorState().read(() => {
      const selection = $getSelection()
      if (!$isRangeSelection(selection)) return ''
      const selected = selection.getTextContent()
      // A full-document copy must use the same canonical paragraph/display
      // serialization as sending. Lexical's raw selection text does not add
      // the line boundaries DSH's display-math grammar requires.
      if (selected === $getRoot().getTextContent()) return serializeBlocks($readBlocks())
      return selected
    })
    if (text === '') return false
    try {
      ;(event as ClipboardEvent).clipboardData?.setData('text/plain', text)
      event.preventDefault()
      return true
    } catch {
      return false
    }
  }, COMMAND_PRIORITY_CRITICAL))
  return () => { for (const dispose of disposers) dispose() }
}

/**
 * Lexical normally restores its stored DOM selection after a programmatic
 * update. While MathLive (or another control) owns keyboard focus, updating a
 * MathNode therefore made the rich editor reclaim focus after the first typed
 * character. This mirrors DSH's own composer guard: an update made while the
 * rich root does not contain the active element skips DOM selection work.
 */
function registerExternalSelectionGuard(editor: LexicalEditor): () => void {
  const preserveExternalSelection = (): false => {
    const root = editor.getRootElement()
    if (root !== null && !root.contains(root.ownerDocument.activeElement)) {
      $addUpdateTag(SKIP_DOM_SELECTION_TAG)
    }
    return false
  }
  const disposers = [
    editor.registerNodeTransform(RootNode, preserveExternalSelection),
    editor.registerCommand(SELECTION_CHANGE_COMMAND, preserveExternalSelection, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(BLUR_COMMAND, () => {
      // Finish this update before a later explicit focus can restore its
      // selection, matching DSH's composer runtime.
      editor.update(preserveExternalSelection, { discrete: true })
      return false
    }, COMMAND_PRIORITY_CRITICAL),
  ]
  return () => { for (const dispose of disposers) dispose() }
}

interface NaturalInputRowProps {
  readonly onConvert: (tex: string) => void
  readonly disabled?: boolean
}

/** A linear-math sidecar that only exists while a formula is being edited. */
export function NaturalInputRow({ onConvert, disabled = false }: NaturalInputRowProps): React.ReactElement {
  const [value, setValue] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const inputId = React.useId()
  const convert = (): void => {
    if (value.trim() === '') return
    const result = linearToLatexDetailed(value)
    if (result.ok) {
      setError(null)
      onConvert(result.tex)
      setValue('')
    } else {
      setError(result.error)
    }
  }
  return (
    <div className="mf-natural">
      <label className="mf-natural-label" htmlFor={inputId}>自然输入</label>
      <input
        id={inputId}
        className="mf-natural-input"
        type="text"
        value={value}
        disabled={disabled}
        placeholder="例如 a/b、sqrt(x)、x^2、alpha、omega、>="
        title="仅在此公式输入框内生效；按回车转换为可编辑的数学公式"
        onChange={event => { setValue(event.target.value); setError(null) }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault()
            convert()
          }
        }}
      />
      <button
        type="button"
        className="mf-small-button"
        onMouseDown={event => { event.preventDefault() }}
        onClick={convert}
        disabled={disabled || value.trim() === ''}
      >
        转换
      </button>
      {error !== null && <span className="mf-natural-error" role="alert">{error}</span>}
    </div>
  )
}

function MatrixBuilder({ onInsert }: { readonly onInsert: (tex: string, display: boolean) => void }): React.ReactElement {
  const [rows, setRows] = React.useState(2)
  const [columns, setColumns] = React.useState(2)
  const [env, setEnv] = React.useState<'bmatrix' | 'pmatrix' | 'vmatrix'>('bmatrix')
  return (
    <div className="mf-matrix-builder">
      <span className="mf-matrix-title">自定义矩阵</span>
      <label>
        行
        <input type="number" min={1} max={8} value={rows} onChange={event => { setRows(Math.max(1, Math.min(8, Number(event.target.value) || 1))) }} />
      </label>
      <label>
        列
        <input type="number" min={1} max={8} value={columns} onChange={event => { setColumns(Math.max(1, Math.min(8, Number(event.target.value) || 1))) }} />
      </label>
      <label>
        括号
        <select value={env} onChange={event => { setEnv(event.target.value as 'bmatrix' | 'pmatrix' | 'vmatrix') }}>
          <option value="bmatrix">方括号</option>
          <option value="pmatrix">圆括号</option>
          <option value="vmatrix">行列式</option>
        </select>
      </label>
      <button
        type="button"
        className="mf-small-button"
        onMouseDown={event => { event.preventDefault() }}
        onClick={() => { onInsert(matrixTemplate(rows, columns, env), true) }}
      >
        插入 {rows}×{columns}
      </button>
    </div>
  )
}

interface PaletteButtonProps {
  readonly template: MathTemplate
  readonly onInsert: (template: MathTemplate) => void
}

function PaletteButton({ template, onInsert }: PaletteButtonProps): React.ReactElement {
  const html = templatePreviewHtml(template)
  return (
    <button
      type="button"
      className="mf-template-button"
      data-template-id={template.id}
      title={template.label}
      aria-label={template.label}
      onMouseDown={event => { event.preventDefault() }}
      onClick={() => { onInsert(template) }}
    >
      <span className="mf-template-preview" dangerouslySetInnerHTML={{ __html: html }} />
      <span className="mf-template-caption">{template.label}</span>
    </button>
  )
}

function MathFlowInner(props: RichMathEditorProps): React.ReactElement {
  const { sessionId, editable } = props
  const [editor] = useLexicalComposerContext()
  const propsRef = React.useRef(props)
  propsRef.current = props
  const mathApiRef = React.useRef<MathLiveFieldHandle | null>(null)
  const editingRef = React.useRef<EditingState | null>(null)
  const [editing, setEditingState] = React.useState<EditingState | null>(null)
  const setEditing = React.useCallback((next: EditingState | null): void => {
    editingRef.current = next
    setEditingState(next)
  }, [])
  const [activeCategory, setActiveCategory] = React.useState('basic')
  const [favorites, setFavorites] = React.useState<FavoriteTemplate[]>(() => loadFavorites())
  const [favoriteName, setFavoriteName] = React.useState('')
  const [empty, setEmpty] = React.useState(true)
  const lastSerializedRef = React.useRef<string | null>(null)
  const suppressSerializeRef = React.useRef(false)
  const [hydrated, setHydrated] = React.useState(false)

  const reportError = React.useCallback((error: unknown): void => {
    const message = error instanceof Error ? error.message : String(error)
    console.error('[MathFlow] editor error:', error)
    showToast(`公式编辑器出错：${message}`, 'error')
  }, [])

  const focusEditor = React.useCallback((): void => {
    requestAnimationFrame(() => {
      if (!editor.isEditable()) return
      try { editor.focus() } catch { /* the root may be unmounting */ }
    })
  }, [editor])

  const setNodeFormula = React.useCallback((nodeKey: NodeKey, tex: string, display?: boolean): void => {
    const root = editor.getRootElement()
    const active = root?.ownerDocument.activeElement ?? null
    const externalFocus = root !== null && (active === null || !root.contains(active))
    editor.update(() => {
      const node = $getNodeByKey(nodeKey)
      if ($isMathNode(node)) node.setFormula(tex, display ?? node.getDisplay())
    }, externalFocus ? { discrete: true, tag: SKIP_DOM_SELECTION_TAG } : { discrete: true })
  }, [editor])

  const removeNodeIfEmpty = React.useCallback((nodeKey: NodeKey): boolean => {
    let removed = false
    editor.update(() => {
      const node = $getNodeByKey(nodeKey)
      if (!$isMathNode(node)) return
      if (node.getTex() !== '') return
      const parent = node.getParent()
      if (parent !== null) {
        const index = node.getIndexWithinParent()
        node.remove()
        if ($isElementNode(parent)) {
          const at = Math.min(index, parent.getChildrenSize())
          parent.select(at, at)
        }
      } else node.remove()
      removed = true
    }, { discrete: true })
    return removed
  }, [editor])

  const finishEditing = React.useCallback((): void => {
    const current = editingRef.current
    if (current === null) return
    setEditing(null)
    mathApiRef.current = null
    const removed = removeNodeIfEmpty(current.nodeKey)
    if (!removed) {
      editor.update(() => { $selectAfterNode(current.nodeKey) }, { discrete: true })
    }
    focusEditor()
  }, [editor, focusEditor, removeNodeIfEmpty, setEditing])

  const openFormulaEditor = React.useCallback((nodeKey: NodeKey): void => {
    let info: { tex: string; display: boolean } | null = null
    editor.getEditorState().read(() => {
      const node = $getNodeByKey(nodeKey)
      if ($isMathNode(node)) info = { tex: node.getTex(), display: node.getDisplay() }
    })
    const found = info as { tex: string; display: boolean } | null
    if (found === null) return
    setEditing({ nodeKey, initialValue: found.tex, display: found.display, revision: Date.now() })
  }, [editor, setEditing])

  const insertNewFormula = React.useCallback((tex: string, display: boolean, editNow: boolean, rawForEditor?: string): void => {
    let newKey: NodeKey | null = null
    const clean = normalizeTex(tex)
    editor.update(() => {
      const selection = $ensureRangeSelection()
      if (selection === null) return
      if (!selection.isCollapsed()) selection.removeText()
      const node = $createMathNode(clean, display)
      selection.insertNodes([node])
      newKey = node.getKey()
    }, { discrete: true })
    if (newKey !== null && editNow) {
      setEditing({ nodeKey: newKey, initialValue: rawForEditor ?? clean, display, revision: Date.now() })
    } else {
      focusEditor()
    }
  }, [editor, focusEditor, setEditing])

  const insertParts = React.useCallback((parts: readonly FlowPart[]): void => {
    editor.update(() => { $insertBlocksAtSelection(partsToBlocks(parts)) }, { discrete: true })
    focusEditor()
  }, [editor, focusEditor])

  const insertTemplate = React.useCallback((tex: string, display: boolean): void => {
    const current = editingRef.current
    if (current !== null && mathApiRef.current !== null) {
      // Keep the current formula node and let MathLive insert the structure at
      // its caret, moving to the first newly inserted placeholder.
      mathApiRef.current.insert(tex)
      mathApiRef.current.focus()
      return
    }
    insertNewFormula(tex, display, true, tex)
  }, [insertNewFormula])

  const handleTemplateClick = React.useCallback((template: MathTemplate): void => {
    insertTemplate(template.tex, template.display === true)
  }, [insertTemplate])

  // Install editor updates, commands, hydration, and the controller exposed to slot bridges.
  React.useEffect(() => {
    let active = true
    const unregisterExternalSelectionGuard = registerExternalSelectionGuard(editor)
    const blocks = partsToBlocks(importPlainText(propsRef.current.initialText))
    suppressSerializeRef.current = true
    editor.update(() => { $populateBlocks(blocks) }, { discrete: true })
    suppressSerializeRef.current = false
    const initialSerialized = serializeEditor(editor)
    lastSerializedRef.current = initialSerialized
    setEmpty(initialSerialized.trim() === '')
    setHydrated(true)
    editor.setEditable(propsRef.current.editable)
    if (propsRef.current.editable) focusEditor()

    const unregisterUpdate = editor.registerUpdateListener(({ editorState }) => {
      if (suppressSerializeRef.current) return
      const serialized = editorState.read(() => serializeBlocks($readBlocks()))
      if (serialized === lastSerializedRef.current) return
      lastSerializedRef.current = serialized
      setEmpty(serialized.trim() === '')
      propsRef.current.onSerialize(serialized)
    })
    const unregisterCommands = registerEditorCommands(editor, {
      onSubmit: accelerated => { propsRef.current.onSubmit(accelerated) },
      onDeactivate: () => { finishEditing(); propsRef.current.onDeactivate() },
    })
    const controller: RichEditorController = {
      insertFormula(tex, display, options) {
        insertNewFormula(tex, display, options?.editNow === true)
      },
      insertParts,
      focus() { focusEditor() },
      deactivate() { finishEditing(); propsRef.current.onDeactivate() },
      openLiveEditorForCurrent() { insertNewFormula('', false, true, '') },
    }
    propsRef.current.registerController(controller)
    return () => {
      active = false
      void active
      unregisterExternalSelectionGuard()
      unregisterUpdate()
      unregisterCommands()
      propsRef.current.registerController(null)
      mathApiRef.current = null
    }
    // InitialText is a mount snapshot; the Session layer remounts this tree for external changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor])

  React.useEffect(() => {
    editor.setEditable(editable)
    if (editable && editingRef.current === null) focusEditor()
  }, [editable, editor, focusEditor])

  if (!hydrated) {
    // LexicalComposer children mount before the effect above; still render the
    // stable editor shell so Lexical can attach its contenteditable root.
  }

  const currentEditing = editing
  const activeCategoryDefinition = MATH_CATEGORIES.find(category => category.id === activeCategory)

  const onMathLiveChange = React.useCallback((tex: string): void => {
    const current = editingRef.current
    if (current === null) return
    setNodeFormula(current.nodeKey, tex)
    if (tex.trim() === '') setEmpty(true)
  }, [setNodeFormula])

  const onNaturalConvert = React.useCallback((tex: string): void => {
    if (mathApiRef.current === null) return
    mathApiRef.current.setLatex(tex)
    mathApiRef.current.focus()
    showToast('自然输入已转换为数学公式', 'success')
  }, [])

  const toggleDisplay = React.useCallback((): void => {
    const current = editingRef.current
    if (current === null) return
    let display = !current.display
    let tex = ''
    editor.getEditorState().read(() => {
      const node = $getNodeByKey(current.nodeKey)
      if ($isMathNode(node)) { tex = node.getTex(); display = !node.getDisplay() }
    })
    setNodeFormula(current.nodeKey, tex, display)
    setEditing({ ...current, display })
  }, [editor, setEditing, setNodeFormula])

  const saveFavorite = (): void => {
    const current = editingRef.current
    if (current === null) {
      showToast('先双击编辑一个公式，再收藏为模板', 'info')
      return
    }
    let tex = ''
    let display = current.display
    editor.getEditorState().read(() => {
      const node = $getNodeByKey(current.nodeKey)
      if ($isMathNode(node)) { tex = node.getTex(); display = node.getDisplay() }
    })
    if (normalizeTex(tex) === '') {
      showToast('空公式不能收藏，请先填写内容', 'info')
      return
    }
    const name = favoriteName.trim() || `我的公式 ${favorites.length + 1}`
    const next = [...favorites, newFavorite(name, tex, display)]
    if (!saveFavorites(next)) {
      showToast('无法写入本地收藏：浏览器存储不可用', 'error')
      return
    }
    setFavorites(next)
    setFavoriteName('')
    showToast(`已收藏「${name}」`, 'success')
  }

  const deleteFavorite = (id: string): void => {
    const next = favorites.filter(item => item.id !== id)
    if (!saveFavorites(next)) { showToast('无法更新本地收藏', 'error'); return }
    setFavorites(next)
  }

  function renderFavoritesPanel(): React.ReactElement {
    return (
      <div className="mf-favorites">
        <div className="mf-favorite-create">
          <input
            className="mf-favorite-name"
            type="text"
            value={favoriteName}
            placeholder="模板名称（可选）"
            aria-label="收藏模板名称"
            onChange={event => { setFavoriteName(event.target.value) }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); saveFavorite() }
            }}
          />
          <button
            type="button"
            className="mf-small-button mf-small-primary"
            onMouseDown={event => { event.preventDefault() }}
            onClick={saveFavorite}
            title="收藏当前正在编辑的公式为可复用模板（保存在本机浏览器）"
          >
            {currentEditing === null ? '先编辑公式再收藏' : '收藏当前公式'}
          </button>
        </div>
        {favorites.length === 0
          ? <div className="mf-favorites-empty">还没有自定义模板。双击一个公式开始编辑，然后点击“收藏当前公式”。模板仅保存在此浏览器本地。</div>
          : <div className="mf-favorites-list">
            {favorites.map((favorite) => {
              const favoriteHtml = renderTex(favorite.tex, false)
              return (
              <div className="mf-favorite-card" key={favorite.id}>
                <button
                  type="button"
                  className="mf-favorite-insert"
                  title={`插入模板：${favorite.name}`}
                  onMouseDown={event => { event.preventDefault() }}
                  onClick={() => { insertTemplate(favorite.tex, favorite.display === true) }}
                >
                  {favoriteHtml !== null
                    ? <span className="mf-template-preview" dangerouslySetInnerHTML={{ __html: favoriteHtml }} />
                    : <span className="mf-template-caption">{favorite.tex}</span>}
                  <span className="mf-template-caption">{favorite.name}</span>
                </button>
                <button type="button" className="mf-favorite-delete" title="删除这个收藏" aria-label={`删除 ${favorite.name}`} onClick={() => { deleteFavorite(favorite.id) }}>×</button>
              </div>
              )
            })}
          </div>}
      </div>
    )
  }

  function renderPalette(): React.ReactElement {
    if (activeCategory === 'favorites') return renderFavoritesPanel()
    const category = activeCategoryDefinition ?? MATH_CATEGORIES[0]
    const templates = category.templates
    // The Greek category is a compact symbol grid; structural templates include a caption.
    const isSymbolOnly = category.id === 'greek' || category.id === 'basic'
    return (
      <>
        <div className={`mf-template-grid${isSymbolOnly ? ' mf-template-grid-symbols' : ''}`} role="tabpanel" aria-label={category.label}>
          {templates.map(template => <PaletteButton key={template.id} template={template} onInsert={handleTemplateClick} />)}
        </div>
        {category.id === 'matrix' && <MatrixBuilder onInsert={(tex, display) => { insertTemplate(tex, display) }} />}
      </>
    )
  }

  return (
    <MathFlowEditorContext.Provider value={{ openFormulaEditor }}>
      <div className="mf-composer" data-mathflow-editor="" data-session-id={sessionId}>
        <div className="mf-toolbar" data-mathflow-toolbar="" onMouseDown={event => {
          // Keep the caret in the text editor or MathLive when clicking palette controls.
          const target = event.target as Element
          if (target.closest('input, select') === null) event.preventDefault()
        }}>
          <div className="mf-toolbar-head">
            <span className="mf-brand"><span className="mf-fx">fx</span><span>MathFlow</span></span>
            <span className="mf-tagline">数学公式增强助手 · 所见即所得</span>
            <span className="mf-head-spacer" />
            <button
              type="button"
              className="mf-head-button"
              title="在当前光标处插入一个空公式并编辑（快捷键 Alt+=）"
              onClick={() => { insertNewFormula('', false, true, '') }}
            >
              ＋ 空公式
            </button>
            <button type="button" className="mf-head-button mf-head-close" title="收起公式工具栏并返回原生输入框（Esc）" onClick={() => { finishEditing(); props.onDeactivate() }}>
              收起
            </button>
          </div>
          <div className="mf-tabs" role="tablist" aria-label="公式分类">
            {MATH_CATEGORIES.map(category => (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={activeCategory === category.id}
                className={`mf-tab${activeCategory === category.id ? ' mf-tab-active' : ''}`}
                onClick={() => { setActiveCategory(category.id) }}
              >
                {category.label}
              </button>
            ))}
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === 'favorites'}
              className={`mf-tab${activeCategory === 'favorites' ? ' mf-tab-active' : ''}`}
              onClick={() => { setActiveCategory('favorites') }}
            >
              收藏{favorites.length > 0 ? ` ${favorites.length}` : ''}
            </button>
          </div>
          <div className="mf-palette">
            {renderPalette()}
          </div>
        </div>
        {currentEditing !== null && (
          <div className="mf-live-editor" data-mf-live-editor>
            <div className="mf-live-head">
              <span className="mf-live-title">编辑公式</span>
              <label className="mf-check" title="作为独立公式发送为 $$...$$；取消则作为行内公式发送为 $...$">
                <input type="checkbox" checked={currentEditing.display} onChange={toggleDisplay} />
                <span>独立公式</span>
              </label>
              <span className="mf-live-hint">Tab / Shift+Tab 切换占位框 · Esc 完成</span>
              <button
                type="button"
                className="mf-small-button mf-small-primary"
                onMouseDown={event => { event.preventDefault() }}
                onClick={finishEditing}
              >
                完成
              </button>
            </div>
            <MathLiveField
              key={`${currentEditing.nodeKey}:${currentEditing.revision}`}
              initialValue={currentEditing.initialValue}
              onChange={onMathLiveChange}
              onEscape={finishEditing}
              onCommit={(event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { finishEditing(); return true }
                return false
              }}
              apiRef={mathApiRef}
              ariaLabel="数学公式编辑器：直接输入数学符号，Tab 在占位框之间切换"
              disabled={!editable}
            />
            <NaturalInputRow onConvert={onNaturalConvert} disabled={!editable} />
            {!editable && <div className="mf-live-disabled">正在发送，公式暂不可编辑。</div>}
          </div>
        )}
        <div className="mf-editor-shell" data-empty={empty ? 'true' : 'false'}>
          <PlainTextPlugin
            contentEditable={
              <ContentEditable
                className="mf-editor-input"
                aria-label="MathFlow 数学公式与文本输入区"
                aria-multiline="true"
                role="textbox"
                spellCheck={false}
                data-mathflow-input=""
              />
            }
            placeholder={null}
            ErrorBoundary={LexicalErrorBoundary}
          />
          {empty && editable && (
            <div className="mf-placeholder" aria-hidden>输入文字，或点击上方模板插入公式…</div>
          )}
        </div>
        <HistoryPlugin />
      </div>
    </MathFlowEditorContext.Provider>
  )
}

/** Outer LexicalComposer wrapper. Remount via React key for external draft changes. */
export function RichMathEditor(props: RichMathEditorProps): React.ReactElement {
  const [config] = React.useState<InitialConfigType>(() => makeEditorConfig((error) => {
    console.error('[MathFlow] Lexical error:', error)
    showToast(`公式编辑器出错：${error.message}`, 'error')
  }))
  return (
    <LexicalComposer initialConfig={config}>
      <MathFlowInner {...props} />
    </LexicalComposer>
  )
}
