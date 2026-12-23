import React, { useRef, useEffect, useState, useMemo } from 'react'
import { Download, Eye, Code, Table, Database, Info, ChevronDown, ChevronUp } from 'lucide-react'
import * as d3 from 'd3'
import katex from 'katex'
import MathExpression from './MathExpression'

function equationToLatex(equation, featureNames) {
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
      .replace(/·|\*/g, '\\,\\cdot\\,')
      .replace(/\b(sin|cos)\s*\(/g, '\\$1\\left(')
      .replace(/\)/g, '\\right)')
      .replace(/x(\d+)/g, (_, index) => `\\mathrm{${escapeName(featureName(index))}}`)
    return latex.replace(/(\\mathrm\{[^}]+\})(?=\\mathrm\{)/g, '$1\\,')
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

// Dynamic color scale generator
function generateColors(n) {
  const baseColors = [
    '#165693', '#008376', '#bc542a', '#8e5fa7', '#526260',
    '#836419', '#4c86a8', '#9c6f54', '#428d66', '#8a6ca5'
  ]
  if (n <= baseColors.length) return baseColors.slice(0, n)

  // Generate more colors using HSL
  const colors = [...baseColors]
  for (let i = baseColors.length; i < n; i++) {
    const hue = (i * 137.5) % 360 // Golden angle for good distribution
    colors.push(`hsl(${hue}, 70%, 55%)`)
  }
  return colors
}

function DataPanel({ data, results, active, loading, featureNames, timeColumn, dataMetadata, compact = false, onInspectData }) {
  const chartRef = useRef(null)
  const [viewMode, setViewMode] = useState('chart')
  const [selectedFeatures, setSelectedFeatures] = useState([])
  const [showInfo, setShowInfo] = useState(true)
  const [showEquations, setShowEquations] = useState(true)

  // Initialize selected features
  useEffect(() => {
    if (featureNames.length > 0 && selectedFeatures.length === 0) {
      setSelectedFeatures([...featureNames])
    }
  }, [featureNames])

  // Render chart when active
  useEffect(() => {
    if (!active || !data || !chartRef.current || selectedFeatures.length === 0) return
    renderChart()
  }, [active, data, results, compact, viewMode, selectedFeatures, timeColumn, featureNames])

  const renderChart = () => {
    const container = chartRef.current
    if (!container) return

    // Clear previous
    d3.select(container).selectAll('*').remove()

    const margin = { top: 30, right: 120, bottom: 60, left: 70 }
    const width = container.clientWidth - margin.left - margin.right
    const height = 400 - margin.top - margin.bottom

    if (width <= 0) return
    const trainEndIndex = results?.data?.trainEndIndex
    const validationEndIndex = results?.data?.validationEndIndex
    const overviewEndIndex = Number.isInteger(validationEndIndex) && validationEndIndex > 0
      ? validationEndIndex
      : data.length
    const chartRows = compact ? data.slice(0, overviewEndIndex) : data
    const sampleStride = Math.max(1, Math.ceil(chartRows.length / (width * 2)))
    const chartData = chartRows.filter((_, index) =>
      index % sampleStride === 0 || index === chartRows.length - 1
    )

    const svg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('viewBox', `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    // Time scale
    const x = d3.scaleLinear()
      .domain(d3.extent(chartRows, d => d[timeColumn]))
      .range([0, width])

    // Y scale - use all selected features
    const allValues = selectedFeatures.flatMap(f => chartRows.map(d => d[f]).filter(v => typeof v === 'number'))
    const yMin = d3.min(allValues)
    const yMax = d3.max(allValues)
    const yPadding = (yMax - yMin) * 0.1 || Math.abs(yMax) * 0.1 || 1

    const y = d3.scaleLinear()
      .domain([yMin - yPadding, yMax + yPadding])
      .nice()
      .range([height, 0])

    // Color scale
    const colors = generateColors(featureNames.length)
    const colorMap = {}
    featureNames.forEach((f, i) => { colorMap[f] = colors[i] })

    if (Number.isInteger(trainEndIndex) && trainEndIndex > 0 && trainEndIndex < chartRows.length) {
      svg.append('rect')
        .attr('x', x(chartRows[trainEndIndex][timeColumn]))
        .attr('y', 0)
        .attr('width', width - x(chartRows[trainEndIndex][timeColumn]))
        .attr('height', height)
        .attr('fill', '#eff6f2')

      svg.append('text')
        .attr('x', 8)
        .attr('y', 16)
        .attr('fill', 'var(--fg-secondary)')
        .style('font-size', '11px')
        .text('Training')
      svg.append('text')
        .attr('x', x(chartRows[trainEndIndex][timeColumn]) + 7)
        .attr('y', 16)
        .attr('fill', 'var(--fg-secondary)')
        .style('font-size', '11px')
        .text('Validation')
    }

    if (
      !compact &&
      Number.isInteger(validationEndIndex) &&
      validationEndIndex > 0 &&
      validationEndIndex < chartRows.length
    ) {
      const testStartX = x(chartRows[validationEndIndex][timeColumn])
      svg.append('rect')
        .attr('x', testStartX)
        .attr('y', 0)
        .attr('width', width - testStartX)
        .attr('height', height)
        .attr('fill', '#fff6eb')
      svg.append('text')
        .attr('x', testStartX + 7)
        .attr('y', 16)
        .attr('fill', 'var(--fg-secondary)')
        .style('font-size', '11px')
        .text('Test')
    }

    // Grid lines
    svg.append('g')
      .attr('class', 'grid')
      .call(d3.axisLeft(y).tickSize(-width).tickFormat(''))
      .selectAll('line')
      .attr('stroke', 'var(--border)')
      .attr('stroke-dasharray', '2,2')

    svg.append('g')
      .attr('class', 'grid')
      .attr('transform', `translate(0,${height})`)
      .call(d3.axisBottom(x).tickSize(-height).tickFormat(''))
      .selectAll('line')
      .attr('stroke', 'var(--border)')
      .attr('stroke-dasharray', '2,2')

    // Axes
    svg.append('g')
      .attr('transform', `translate(0,${height})`)
      .call(d3.axisBottom(x).ticks(10))
      .selectAll('text')
      .attr('fill', 'var(--fg-secondary)')
      .style('font-size', '11px')

    svg.append('g')
      .call(d3.axisLeft(y).ticks(6))
      .selectAll('text')
      .attr('fill', 'var(--fg-secondary)')
      .style('font-size', '11px')

    // Axis labels
    svg.append('text')
      .attr('x', width / 2)
      .attr('y', height + 45)
      .attr('text-anchor', 'middle')
      .attr('fill', 'var(--fg-secondary)')
      .style('font-size', '12px')
      .text(timeColumn)

    svg.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('x', -height / 2)
      .attr('y', -50)
      .attr('text-anchor', 'middle')
      .attr('fill', 'var(--fg-secondary)')
      .style('font-size', '12px')
      .text('Value')

    // Draw lines for each selected feature
    selectedFeatures.forEach(feature => {
      const featureLine = d3.line()
        .x(d => x(d[timeColumn]))
        .y(d => y(d[feature]))
        .curve(d3.curveMonotoneX)

      // Area
      svg.append('path')
        .datum(chartData)
        .attr('fill', colorMap[feature])
        .attr('fill-opacity', 0.1)
        .attr('stroke', 'none')
        .attr('d', d3.area()
          .x(d => x(d[timeColumn]))
          .y0(height)
          .y1(d => y(d[feature]))
          .curve(d3.curveMonotoneX)
        )

      // Line
      svg.append('path')
        .datum(chartData)
        .attr('fill', 'none')
        .attr('stroke', colorMap[feature])
        .attr('stroke-width', 2.5)
        .attr('stroke-linecap', 'round')
        .attr('stroke-linejoin', 'round')
        .attr('d', featureLine)

      // Points
      svg.selectAll(`.point-${feature}`)
        .data(chartData)
        .enter()
        .append('circle')
        .attr('class', `point-${feature}`)
        .attr('cx', d => x(d[timeColumn]))
        .attr('cy', d => y(d[feature]))
        .attr('r', 3)
        .attr('fill', colorMap[feature])
        .attr('stroke', 'var(--bg-primary)')
        .attr('stroke-width', 1.5)
        .style('opacity', 0)
        .on('mouseover', function(event, d) {
          d3.select(this).style('opacity', 1).attr('r', 5)
          showTooltip(event, d, feature)
        })
        .on('mousemove', (event) => moveTooltip(event))
        .on('mouseout', function() {
          d3.select(this).style('opacity', 0).attr('r', 3)
          hideTooltip()
        })
    })

    // Legend
    const legend = svg.append('g')
      .attr('transform', `translate(${width + 20}, 0)`)

    featureNames.forEach((feature, i) => {
      const isSelected = selectedFeatures.includes(feature)
      const g = legend.append('g')
        .attr('transform', `translate(0, ${i * 25})`)
        .style('cursor', 'pointer')
        .on('click', () => toggleFeature(feature))

      g.append('circle')
        .attr('cx', 0)
        .attr('cy', 0)
        .attr('r', 6)
        .attr('fill', colorMap[feature])
        .attr('opacity', isSelected ? 1 : 0.3)

      g.append('text')
        .attr('x', 15)
        .attr('y', 4)
        .attr('fill', isSelected ? 'var(--fg-primary)' : 'var(--fg-muted)')
        .style('font-size', '12px')
        .style('font-weight', isSelected ? '600' : '400')
        .text(feature)
    })

    // Title
    const datasetName = dataMetadata?.name || 'Time Series Data'
    svg.append('text')
      .attr('x', width / 2)
      .attr('y', -10)
      .attr('text-anchor', 'middle')
      .attr('fill', 'var(--fg-primary)')
      .style('font-size', '14px')
      .style('font-weight', '600')
      .text(datasetName)

    // Tooltip
    const tooltip = d3.select('body').append('div')
      .attr('class', 'chart-tooltip')
      .style('opacity', 0)
      .style('position', 'absolute')
      .style('background', 'var(--bg-secondary)')
      .style('border', '1px solid var(--border)')
      .style('border-radius', '8px')
      .style('padding', '0.75rem 1rem')
      .style('font-size', '0.85rem')
      .style('pointer-events', 'none')
      .style('z-index', 1000)
      .style('box-shadow', '0 8px 30px var(--shadow)')

    function showTooltip(event, d, feature) {
      tooltip.style('opacity', 1)
        .html(`
          <div style="color: ${colorMap[feature]}; font-weight: 600; margin-bottom: 0.5rem;">${feature}</div>
          <div>${timeColumn}: <span style="font-family: monospace; color: var(--fg-primary);">${d[timeColumn]}</span></div>
          <div>Value: <span style="font-family: monospace; color: var(--fg-primary);">${d[feature].toFixed(4)}</span></div>
        `)
      moveTooltip(event)
    }

    function moveTooltip(event) {
      tooltip.style('left', (event.pageX + 15) + 'px')
        .style('top', (event.pageY - 10) + 'px')
    }

    function hideTooltip() {
      tooltip.style('opacity', 0)
    }

    function toggleFeature(feature) {
      setSelectedFeatures(prev =>
        prev.includes(feature)
          ? prev.filter(f => f !== feature)
          : [...prev, feature]
      )
    }
  }

  // Export data as CSV
  const exportCSV = () => {
    if (!data) return
    const headers = [timeColumn, ...featureNames]
    const csv = [headers.join(',')]
    data.forEach(row => {
      csv.push(headers.map(h => row[h]).join(','))
    })
    const blob = new Blob([csv.join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${dataMetadata?.name || 'dataset'}_data.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  // Compute statistics
  const stats = useMemo(() => {
    if (!data || featureNames.length === 0) return {}
    const stats = {}
    featureNames.forEach(f => {
      const values = data.map(d => d[f]).filter(v => typeof v === 'number')
      const n = values.length
      if (n === 0) return
      const mean = values.reduce((a, b) => a + b, 0) / n
      const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / n
      const std = Math.sqrt(variance)
      const min = Math.min(...values)
      const max = Math.max(...values)
      stats[f] = { n, mean, std, min, max, variance }
    })
    return stats
  }, [data, featureNames])

  if (!active) return null

  const datasetTitle = dataMetadata?.name || 'Time Series Data'
  const datasetCategory = dataMetadata?.category || 'Dynamical System'
  const datasetDescription = dataMetadata?.description || 'Uploaded or built-in dynamical system data'
  const equations = results?.model?.equationsRaw || results?.model?.equations_raw || []
  const modelCoefficients = results?.model?.coefficients || []
  const activeCoefficientCount = modelCoefficients.flat().filter(value => Math.abs(value) > 1e-10).length
  const modelComparison = results?.comparison || {}
  const visibleOverviewSamples = Number.isInteger(results?.data?.validationEndIndex) && results.data.validationEndIndex > 0
    ? results.data.validationEndIndex
    : data.length

  if (compact) {
    const metrics = [
      { label: 'SINDy', value: modelComparison.governingEquation?.overall?.RMSE },
      { label: 'Ridge baseline', value: modelComparison.baseline?.overall?.RMSE }
    ]

    return (
      <div className="overview-dashboard">
        <section className="workspace-card overview-chart-card">
          <div className="overview-card-heading">
            <div>
              <h3>Observed dynamics</h3>
              <p>{featureNames.length} variables · {compact ? visibleOverviewSamples.toLocaleString() : data.length.toLocaleString()} visible samples · {results?.data?.X_test?.length || 0} reserved for testing</p>
            </div>
            <button type="button" className="workspace-text-button" onClick={onInspectData}>
              Inspect data <ChevronDown aria-hidden="true" />
            </button>
          </div>
          <div className="chart-container overview-chart">
            <div ref={chartRef} style={{width: '100%', height: '100%'}} />
          </div>
        </section>

        <div className="overview-summary-grid">
          <section className="workspace-card">
            <div className="overview-card-heading">
              <h3>Discovered equations</h3>
              {equations.length > 0 && (
                <button
                  type="button"
                  className="workspace-text-button"
                  onClick={() => navigator.clipboard?.writeText(equations.join('\n'))}
                >
                  Copy
                </button>
              )}
            </div>
            <div className="overview-equations">
              {equations.length > 0
                ? equations.map((equation, index) => (
                  <MathExpression
                    key={index}
                    displayMode
                    latex={equationToLatex(equation, featureNames)}
                  />
                ))
                : <p>Equations will appear after analysis finishes.</p>}
            </div>
            <p className="overview-card-footnote">
              {activeCoefficientCount} active coefficients · λ = {results?.model?.threshold ?? '—'}
            </p>
          </section>

          <section className="workspace-card">
            <div className="overview-card-heading">
              <h3>Test-set error</h3>
              <span className="overview-metric-caption">RMSE · lower is better</span>
            </div>
            <div className="overview-metrics">
              {metrics.map(metric => (
                <div className="overview-metric-row" key={metric.label}>
                  <span>{metric.label}</span>
                  <strong>{Number.isFinite(metric.value) ? metric.value.toPrecision(5) : '—'}</strong>
                </div>
              ))}
            </div>
            <p className="overview-card-footnote">Both models are evaluated on the same held-out time points.</p>
          </section>
        </div>
      </div>
    )
  }

  return (
    <div className="panel active" role="tabpanel" aria-label="Data Exploration">
      <div className="card" style={{marginBottom: '1.5rem'}}>
        <div className="card-header">
          <div className="card-title">
            <Database className="w-5 h-5" />
            {datasetTitle}
          </div>
          <div style={{display: 'flex', gap: '0.5rem', alignItems: 'center'}}>
            <button className="btn btn-ghost btn-sm" onClick={exportCSV} title="Download CSV">
              <Download className="w-4 h-4" />
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => setViewMode('chart')}
              style={{borderRadius: '6px 0 0 6px', borderRight: 'none'}}
              aria-pressed={viewMode === 'chart'}>
              <Eye className="w-4 h-4" />
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => setViewMode('table')}
              style={{borderRadius: '0 6px 6px 0'}}
              aria-pressed={viewMode === 'table'}>
              <Table className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div style={{marginBottom: '1rem', padding: '1rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)'}}>
          <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem'}}>
            <h4 style={{display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0}}>
              <span style={{color: '#22d3ee'}}><Info className="w-4 h-4" /></span>
              Dataset Information
            </h4>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setShowInfo(!showInfo)}
              style={{padding: '0.25rem'}}
            >
              {showInfo ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

          {showInfo && (
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1rem', fontSize: '0.85rem', color: 'var(--fg-secondary)'}}>
              <p><strong>Category:</strong> {datasetCategory}</p>
              <p><strong>Description:</strong> {datasetDescription}</p>
              <p><strong>Samples:</strong> {data?.length || 0}</p>
              {dataMetadata?.duplicateTimeRowsRemoved > 0 && (
                <p><strong>Duplicate time rows ignored:</strong> {dataMetadata.duplicateTimeRowsRemoved}</p>
              )}
              <p><strong>Features:</strong> {featureNames.length} ({featureNames.join(', ')})</p>
              <p><strong>Time Column:</strong> {timeColumn}</p>
              <p><strong>Time Range:</strong> {data?.length ? `${data[0][timeColumn].toFixed(2)} — ${data[data.length - 1][timeColumn].toFixed(2)}` : 'N/A'}</p>
            </div>
          )}
        </div>

        {viewMode === 'chart' ? (
          <div className="chart-container" style={{height: '400px', position: 'relative'}}>
            <div ref={chartRef} style={{width: '100%', height: '100%'}} />
          </div>
        ) : (
          <div className="table-container" style={{maxHeight: '400px', overflow: 'auto'}}>
            <table className="table">
              <thead>
                <tr>
                  <th>{timeColumn}</th>
                  {featureNames.map(f => <th key={f}>{f}</th>)}
                </tr>
              </thead>
              <tbody>
                {data?.slice(0, 100).map((row, i) => (
                  <tr key={i}>
                    <td><code>{row[timeColumn]}</code></td>
                    {featureNames.map(f => <td key={f}>{typeof row[f] === 'number' ? row[f].toFixed(4) : row[f]}</td>)}
                  </tr>
                ))}
                {data && data.length > 100 && (
                  <tr>
                    <td colSpan={1 + featureNames.length} style={{textAlign: 'center', color: 'var(--fg-muted)', fontStyle: 'italic'}}>
                      ... and {data.length - 100} more rows
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Statistics Summary */}
        <div style={{marginTop: '1.5rem', padding: '1rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)'}}>
          <h4 style={{marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
            <span style={{color: '#f59e0b'}}><Code className="w-4 h-4" /></span>
            Summary Statistics
          </h4>
          <div style={{overflowX: 'auto'}}>
            <table className="table" style={{fontSize: '0.8rem'}}>
              <thead>
                <tr>
                  <th>Feature</th>
                  <th>Count</th>
                  <th>Mean</th>
                  <th>Std Dev</th>
                  <th>Min</th>
                  <th>Max</th>
                </tr>
              </thead>
              <tbody>
                {featureNames.map(f => {
                  const s = stats[f]
                  return s ? (
                    <tr key={f}>
                      <td><strong>{f}</strong></td>
                      <td>{s.n}</td>
                      <td>{s.mean.toFixed(4)}</td>
                      <td>{s.std.toFixed(4)}</td>
                      <td>{s.min.toFixed(4)}</td>
                      <td>{s.max.toFixed(4)}</td>
                    </tr>
                  ) : null
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Known Equations (if available for built-in datasets) */}
        {dataMetadata?.equations && dataMetadata.equations.length > 0 && showEquations && (
          <div style={{marginTop: '1.5rem', padding: '1rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)'}}>
            <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem'}}>
              <h4 style={{margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                <span style={{color: '#f59e0b'}}><Code className="w-4 h-4" /></span>
                Known Governing Equations
              </h4>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setShowEquations(!showEquations)}
                style={{padding: '0.25rem'}}
              >
                <ChevronUp className="w-4 h-4" />
              </button>
            </div>
            {showEquations && (
              <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem'}}>
                <div>
                  <p style={{fontSize: '0.85rem', color: 'var(--fg-secondary)', marginBottom: '0.5rem'}}>
                    Ground truth equations for this system:
                  </p>
                  <div className="equation-block" style={{fontSize: '1rem'}}>
                    {dataMetadata.equations.map((eq, i) => (
                      <div key={i} style={{marginBottom: '0.5rem'}}>
                        <KatexEquation latex={eq} />
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <p style={{fontSize: '0.85rem', color: 'var(--fg-secondary)', marginBottom: '0.5rem'}}>
                    Parameters:
                  </p>
                  <ul style={{fontSize: '0.85rem', color: 'var(--fg-secondary)', paddingLeft: '1.5rem', lineHeight: '2'}}>
                    {dataMetadata.params && Object.entries(dataMetadata.params).map(([key, val]) => (
                      <li key={key}><code>{key}</code> = {val}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default DataPanel