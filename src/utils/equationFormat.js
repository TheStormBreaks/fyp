export function equationToLatex(equation, featureNames = []) {
  const [lhsText, ...rhsParts] = equation.split('=')
  if (!rhsParts.length) return equation

  const featureName = index => featureNames[Number(index) - 1] || `x${index}`
  const escapeName = name => String(name)
    .replace(/\\/g, '\\backslash ')
    .replace(/([#$%&_{}])/g, '\\$1')
    .replace(/\s+/g, '\\ ')
  const lhsMatch = lhsText.trim().match(/^d(.+)\/dt$/)
  const lhsName = lhsMatch
    ? lhsMatch[1].replace(/^x(\d+)$/, (_, index) => featureName(index))
    : lhsText.trim()

  const rawRhs = rhsParts.join('=').trim()
    .replace(/\s*\+\s*-\s*/g, ' - ')
    .replace(/\s*-\s*-\s*/g, ' + ')
  const terms = []
  let termStart = 0
  let parentheses = 0
  for (let index = 0; index < rawRhs.length; index += 1) {
    const character = rawRhs[index]
    if (character === '(') parentheses += 1
    if (character === ')') parentheses -= 1
    const exponentSign = /[eE]/.test(rawRhs[index - 1] || '') && /\d/.test(rawRhs[index - 2] || '')
    if (parentheses === 0 && index > termStart && (character === '+' || character === '-') && !exponentSign) {
      terms.push(rawRhs.slice(termStart, index).trim())
      termStart = index
    }
  }
  terms.push(rawRhs.slice(termStart).trim())

  const termToLatex = term => {
    let latex = term
      .replace(/x(\d+)(?:x\1)+/g, (match, index) => `x${index}^{${(match.match(/x/g) || []).length}}`)
      .replace(/·|\*/g, '\\,\\cdot\\,')
      .replace(/\b(sin|cos)\s*\(/g, '\\$1\\left(')
      .replace(/\)/g, '\\right)')
      .replace(/x(\d+)/g, (_, index) => `\\mathrm{${escapeName(featureName(index))}}`)
    latex = latex.replace(/(\\mathrm\{[^}]+\})(?=\\mathrm\{)/g, '$1\\,')
    return latex
  }

  const rows = []
  for (let index = 0; index < terms.length; index += 2) {
    const rowTerms = terms.slice(index, index + 2).map(termToLatex).join(' ')
    rows.push(index === 0
      ? `\\frac{d\\mathrm{${escapeName(lhsName)}}}{dt} &= ${rowTerms}`
      : `&\\quad ${rowTerms}`)
  }
  return `\\begin{aligned}${rows.join('\\\\')}\\end{aligned}`
}
