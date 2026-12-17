import * as React from 'react'

export interface MathFlowEditorContextValue {
  /** Open the MathLive editing surface for a formula node. */
  openFormulaEditor: (nodeKey: string) => void
}

export const MathFlowEditorContext = React.createContext<MathFlowEditorContextValue>({
  openFormulaEditor: () => {},
})
