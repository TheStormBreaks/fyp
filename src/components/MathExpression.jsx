import React, { useMemo } from 'react'
import katex from 'katex'

function MathExpression({ latex, displayMode = false, className = '' }) {
  const markup = useMemo(() => katex.renderToString(latex, {
    throwOnError: false,
    displayMode,
    trust: false
  }), [latex, displayMode])
  const Element = displayMode ? 'div' : 'span'

  return (
    <Element
      className={`math-expression${displayMode ? ' math-expression-display' : ''}${className ? ` ${className}` : ''}`}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  )
}

export default MathExpression
