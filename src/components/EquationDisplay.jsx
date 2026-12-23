import React, { useState, useEffect, useRef } from 'react'
import { Copy, Check, Code, Eye, Minus, Plus, Download } from 'lucide-react'
import katex from 'katex'

// Dynamic color scale generator
function generateColors(n) {
  const baseColors = [
    '#22d3ee', '#a855f7', '#f472b6', '#fbbf24', '#4ade80',
    '#fb923c', '#818cf8', '#f87171', '#34d399', '#f472b6'
  ]
  if (n <= baseColors.length) return baseColors.slice(0, n)

  const colors = [...baseColors]
  for (let i = baseColors.length; i < n; i++) {
    const hue = (i * 137.5) % 360
    colors.push(`hsl(${hue}, 70%, 55%)`)
  }
  return colors
}

// KatexEquation component for rendering LaTeX with KaTeX
function KatexEquation({ latex }) {
  const ref = useRef(null)
  useEffect(() => {
    if (ref.current && latex) {
      try {
        katex.render(latex, ref.current, {
          throwOnError: false,
          displayMode: true,
          strict: false
        })
      } catch (e) {
        console.warn('KaTeX render error:', e)
        ref.current.textContent = latex
      }
    }
  }, [latex])
  return <div ref={ref} style={{overflow: 'auto'}} />
}

// Parse SINDy equation string into LaTeX for N features
function parseEquationToLatex(eq, featureNames) {
  const parts = eq.split('=');
  if (parts.length !== 2) return eq;
  const lhs = parts[0].trim();
  const rhs = parts[1].trim();

  // Extract variable name from lhs (e.g., "dx1/dt" -> "x1")
  const lhsVar = lhs.replace('d', '').replace('/dt', '').trim();

  let latex = rhs
    .replace(/·/g, '\\cdot ')
    .replace(/\*/g, '\\cdot ');

  // Replace library terms like x1, x2 with proper subscripts using featureNames
  latex = latex.replace(/x(\d+)/g, (match, num) => {
    const idx = parseInt(num) - 1;
    if (featureNames && idx < featureNames.length) {
      // Format feature name with subscripts if it has numbers
      return featureNames[idx].replace(/([a-zA-Z]+)(\d+)/, '$1_{$2}').replace(/([a-zA-Z])$/, '{$1}');
    }
    return `x_{${num}}`;
  });

  // Handle interaction terms like x1x2 -> x_1 x_2
  latex = latex.replace(/x_\{(\d)\}x_\{(\d)\}/g, 'x_{$1} x_{$2}');

  // Handle coefficients
  latex = latex.replace(/([+-]?)\s*(\d*\.?\d+)\s*\\cdot/g, '$1 $2 \\cdot');

  // Clean up signs
  latex = latex.replace(/\+\s*-/g, '- ');
  latex = latex.replace(/\+\s+/g, ' + ');
  latex = latex.replace(/-\s+/g, ' - ');

  return `\\frac{d${lhsVar}}{dt} = ${latex}`;
}

// Parse SINDy equation string into HTML (fallback for non-LaTeX view)
function formatEquationHTML(eq, index, featureNames) {
  const colors = generateColors(featureNames?.length || 2)
  const color = colors[index % colors.length];

  const parts = eq.split('=');
  if (parts.length !== 2) return eq;

  const lhs = parts[0].trim() + ' =';
  const rhs = parts[1].trim();

  const termRegex = /([+-]?)\s*(\d*\.?\d+)?\s*([·*])?\s*([a-zA-Z][a-zA-Z0-9]*(?:[·*][a-zA-Z][a-zA-Z0-9]*)*)/g;

  let html = `<span style="color: ${color}; font-weight: 600">${lhs}</span> `;
  let lastIndex = 0;
  let match;

  while ((match = termRegex.exec(rhs)) !== null) {
    const [full, sign, coeff, multOp, vars] = match;

    const before = rhs.slice(lastIndex, match.index);
    if (before.trim()) {
      html += before.replace(/([+-])/g, '<span style="color: var(--fg-muted)"> $1 </span>');
    }

    const signStr = sign || '+';
    const coeffStr = coeff || '1';
    const varsStr = vars || '';

    html += `<span style="color: var(--fg-muted)"> ${signStr} </span>`;
    html += `<span style="color: var(--accent-tertiary); font-weight: 600">${coeffStr}</span>`;

    if (multOp || varsStr) {
      html += `<span style="color: var(--fg-muted)">·</span>`;
      if (varsStr) {
        const varParts = varsStr.split(/[·*]/);
        html += varParts.map(v => `<span style="color: var(--fg-primary); font-style: italic">${v}</span>`).join('<span style="color: var(--fg-muted)">·</span>');
      }
    }

    lastIndex = match.index + full.length;
  }

  const remaining = rhs.slice(lastIndex);
  if (remaining.trim()) {
    html += remaining.replace(/([+-])/g, '<span style="color: var(--fg-muted)"> $1 </span>');
  }

  return html;
}

function EquationDisplay({ results, config, featureNames, dataMetadata }) {
  const [expanded, setExpanded] = useState(true)
  const [copied, setCopied] = useState(false)
  const [showLaTeX, setShowLaTeX] = useState(false)

  if (!results) return null

  const equations = results.model?.equationsRaw || results.model?.equations_raw || []
  const rawMetrics = results.metrics || {}
  const summary = results.summary || {}
  const fnames = featureNames || results.data?.featureNames || ['x1', 'x2']
  const colors = generateColors(fnames.length)

  // Map feature_0, feature_1 to named metrics
  const metrics = {}
  fnames.forEach((name, i) => {
    metrics[name] = rawMetrics[`feature_${i}`] || {}
  })

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const getLaTeX = () => {
    return equations.map(eq => parseEquationToLatex(eq, fnames)).join(' \\\\ ')
  }

  const getPlainText = () => {
    return equations.join('\n')
  }

  // Compute total active terms
  const totalActiveTerms = results.model?.active_terms?.reduce((a, b) => a + b, 0) ||
                          summary.active_terms?.reduce((a, b) => a + b, 0) ||
                          fnames.length * 2

  // Compute average R²
  const avgR2 = fnames.length > 0
    ? (fnames.reduce((sum, f) => sum + (metrics[f]?.R2 || 0), 0) / fnames.length).toFixed(3)
    : 'N/A'

  return (
    <div className="equation-display" style={{
      paddingTop: '2rem',
      paddingBottom: '2rem'
    }}>
      <div className="container">
        <div className="card" style={{
          border: '2px solid var(--accent-primary)',
          boxShadow: '0 -4px 30px rgba(34, 211, 238, 0.2)',
          maxWidth: '1000px',
          margin: '0 auto'
        }}>
          {/* Header */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '1rem 1.5rem',
            borderBottom: '1px solid var(--border)',
            background: 'rgba(34, 211, 238, 0.05)'
          }}>
            <div style={{display: 'flex', alignItems: 'center', gap: '1rem'}}>
              <div style={{
                width: '40px', height: '40px', borderRadius: '10px',
                background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <span style={{color: '#0a0e17'}}><Code className="w-5 h-5" /></span>
              </div>
              <div>
                <h3 style={{fontSize: '1.1rem', fontWeight: '700'}}>Discovered Governing Equations</h3>
                <p style={{fontSize: '0.75rem', color: 'var(--fg-muted)'}}>
                  SINDy • λ={results?.model?.threshold ?? config.threshold} • {totalActiveTerms} active terms total • Avg R²≈{avgR2}
                </p>
              </div>
            </div>
            <div style={{display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setExpanded(!expanded)}
                aria-label={expanded ? 'Collapse' : 'Expand'}
              >
                {expanded ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              </button>
              <button
                className={`btn btn-sm ${showLaTeX ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setShowLaTeX(!showLaTeX)}
              >
                {showLaTeX ? <Eye className="w-4 h-4" /> : <span style={{color: '#f59e0b'}}><Code className="w-4 h-4" /></span>}
                {showLaTeX ? 'Rendered' : 'LaTeX'}
              </button>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => copyToClipboard(showLaTeX ? getLaTeX() : getPlainText())}
              >
                <Copy className="w-4 h-4" /> {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
          </div>

          {/* Equations */}
          <div style={{
            maxHeight: expanded ? '400px' : '0',
            overflow: expanded ? 'auto' : 'hidden',
            transition: 'max-height 0.3s ease',
            padding: expanded ? '1.5rem' : '0 1.5rem'
          }}>
            {showLaTeX ? (
              <div style={{fontSize: '1.2rem', lineHeight: '2.3', fontFamily: 'Georgia, serif'}}>
                {equations.map((eq, i) => (
                  <div key={i} style={{
                    marginBottom: '1rem',
                    padding: '1rem',
                    background: 'var(--bg-tertiary)',
                    borderRadius: 'var(--radius-md)',
                    border: `1px solid ${colors[i % colors.length]}`,
                    position: 'relative'
                  }}>
                    <div style={{
                      position: 'absolute',
                      top: '0.5rem',
                      right: '0.5rem',
                      fontSize: '0.7rem',
                      color: 'var(--fg-muted)',
                      background: 'var(--bg-primary)',
                      padding: '0.125rem 0.5rem',
                      borderRadius: '4px'
                    }}>
                      d{fnames[i]}/dt
                    </div>
                    <KatexEquation latex={parseEquationToLatex(eq, fnames)} />
                  </div>
                ))}
              </div>
            ) : (
              <div style={{fontFamily: 'monospace', fontSize: '1rem', lineHeight: '2'}}>
                {equations.map((eq, i) => (
                  <div key={i} style={{
                    marginBottom: '0.75rem',
                    padding: '0.75rem 1rem',
                    background: 'var(--bg-tertiary)',
                    borderRadius: 'var(--radius-md)',
                    borderLeft: `3px solid ${colors[i % colors.length]}`
                  }}>
                    {eq
                      .split(' ')
                      .map((token, idx) => {
                        if (/^\d+\.?\d*$/.test(token)) return <span key={`num-${idx}`} style={{color: 'var(--accent-tertiary)', fontWeight: '600'}}>{token}</span>
                        if (/^[+-]$/.test(token)) return <span key={`sign-${idx}`} style={{color: 'var(--fg-muted)'}}>{token}</span>
                        if (/^[a-zA-Z]+\d*$/.test(token)) return <span key={`var-${idx}`} style={{color: 'var(--fg-primary)', fontStyle: 'italic'}}>{token}</span>
                        if (token === '=') return <span key={`eq-${idx}`} style={{color: 'var(--fg-secondary)'}}>{token}</span>
                        if (token === '*') return <span key={`mul-${idx}`} style={{color: 'var(--fg-muted)'}}>·</span>
                        return <span key={`other-${idx}`}>{token}</span>
                      })
                    }
                  </div>
                ))}
              </div>
            )}

            {/* Metrics Summary - Dynamic for N features */}
            <div style={{marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--border)'}}>
              <h4 style={{marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                <span style={{color: '#f59e0b'}}><Code className="w-4 h-4" /></span>
                Model Quality Metrics
              </h4>
              <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem', fontSize: '0.85rem'}}>
                {/* Overall metrics */}
                <div style={{padding: '0.5rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-sm)'}}>
                  <div style={{color: 'var(--fg-muted)', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em'}}>
                    Overall R²
                  </div>
                  <div style={{fontWeight: '600', color: 'var(--success)', fontFamily: 'monospace'}}>
                    {((fnames.reduce((sum, f) => sum + (metrics[f]?.R2 || 0), 0)) / Math.max(1, fnames.length)).toFixed(4)}
                  </div>
                </div>
                <div style={{padding: '0.5rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-sm)'}}>
                  <div style={{color: 'var(--fg-muted)', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em'}}>
                    Overall RMSE
                  </div>
                  <div style={{fontWeight: '600', color: 'var(--accent-primary)', fontFamily: 'monospace'}}>
                    {((fnames.reduce((sum, f) => sum + (metrics[f]?.RMSE || 0), 0)) / Math.max(1, fnames.length)).toFixed(4)}
                  </div>
                </div>
                <div style={{padding: '0.5rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-sm)'}}>
                  <div style={{color: 'var(--fg-muted)', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em'}}>
                    AIC (avg)
                  </div>
                  <div style={{fontWeight: '600', color: 'var(--accent-primary)', fontFamily: 'monospace'}}>
                    {((fnames.reduce((sum, f) => sum + (metrics[f]?.AIC || 0), 0)) / Math.max(1, fnames.length)).toFixed(1)}
                  </div>
                </div>
                <div style={{padding: '0.5rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-sm)'}}>
                  <div style={{color: 'var(--fg-muted)', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em'}}>
                    BIC (avg)
                  </div>
                  <div style={{fontWeight: '600', color: 'var(--accent-secondary)', fontFamily: 'monospace'}}>
                    {((fnames.reduce((sum, f) => sum + (metrics[f]?.BIC || 0), 0)) / Math.max(1, fnames.length)).toFixed(1)}
                  </div>
                </div>
                <div style={{padding: '0.5rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-sm)'}}>
                  <div style={{color: 'var(--fg-muted)', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em'}}>
                    Total Active Terms
                  </div>
                  <div style={{fontWeight: '600', color: 'var(--fg-primary)', fontFamily: 'monospace'}}>
                    {totalActiveTerms}
                  </div>
                </div>
                <div style={{padding: '0.5rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-sm)'}}>
                  <div style={{color: 'var(--fg-muted)', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em'}}>
                    Threshold λ
                  </div>
                  <div style={{fontWeight: '600', color: 'var(--accent-tertiary)', fontFamily: 'monospace'}}>
                    {results?.model?.threshold ?? config.threshold}
                  </div>
                </div>

                {/* Per-feature metrics */}
                {fnames.map((f, i) => (
                  <React.Fragment key={f}>
                    <div style={{padding: '0.5rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-sm)', borderLeft: `3px solid ${colors[i % colors.length]}`}}>
                      <div style={{color: 'var(--fg-muted)', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em'}}>
                        R² ({f})
                      </div>
                      <div style={{fontWeight: '600', color: 'var(--success)', fontFamily: 'monospace'}}>
                        {metrics[f]?.R2?.toFixed(4) || 'N/A'}
                      </div>
                    </div>
                    <div style={{padding: '0.5rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-sm)', borderLeft: `3px solid ${colors[i % colors.length]}`}}>
                      <div style={{color: 'var(--fg-muted)', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em'}}>
                        RMSE ({f})
                      </div>
                      <div style={{fontWeight: '600', color: colors[i % colors.length], fontFamily: 'monospace'}}>
                        {metrics[f]?.RMSE?.toFixed(4) || 'N/A'}
                      </div>
                    </div>
                    <div style={{padding: '0.5rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-sm)', borderLeft: `3px solid ${colors[i % colors.length]}`}}>
                      <div style={{color: 'var(--fg-muted)', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em'}}>
                        Active Terms ({f})
                      </div>
                      <div style={{fontWeight: '600', color: colors[i % colors.length], fontFamily: 'monospace'}}>
                        {metrics[f]?.active_terms || summary?.active_terms?.[i] || 0}
                      </div>
                    </div>
                  </React.Fragment>
                ))}
              </div>
            </div>

            {/* LaTeX Source */}
            <div style={{marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--border)'}}>
              <h4 style={{marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                <span style={{color: '#f59e0b'}}><Code className="w-4 h-4" /></span>
                LaTeX Source
              </h4>
              <div style={{
                background: 'var(--bg-primary)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                padding: '1rem',
                fontSize: '0.8rem',
                fontFamily: 'monospace',
                overflow: 'auto',
                whiteSpace: 'pre'
              }}>
{getLaTeX()}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default EquationDisplay