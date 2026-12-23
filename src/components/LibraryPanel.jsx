import React, { useRef, useEffect, useState, useMemo } from 'react'
import { Search, ChevronDown, ChevronUp, Filter, Info } from 'lucide-react'
import * as d3 from 'd3'
import MathExpression from './MathExpression'

// Build library for N features (client-side for visualization)
function buildLibrary(X, polyOrder, includeTrig = true, includeInteraction = true) {
  if (!X || X.length === 0 || !X[0]) {
    return { terms: [], termNames: [], termValues: [] }
  }
  const n = X.length
  const d = X[0].length
  const terms = []
  const termNames = []
  const termValues = []

  // Constant
  terms.push('constant')
  termNames.push('1')
  termValues.push(new Array(n).fill(1))

  // Linear
  for (let i = 0; i < d; i++) {
    terms.push(`x${i}`)
    termNames.push(`x${i+1}`)
    termValues.push(X.map(row => row[i]))
  }

  // Polynomial
  for (let order = 2; order <= polyOrder; order++) {
    const generateCombos = (start, remaining, current) => {
      if (remaining === 0) {
        const name = current.map(idx => `x${idx+1}`).join('')
        const vals = X.map(row => current.reduce((prod, idx) => prod * row[idx], 1))
        terms.push(current.join(','))
        termNames.push(name)
        termValues.push(vals)
        return
      }
      for (let i = start; i < d; i++) {
        generateCombos(i, remaining - 1, [...current, i])
      }
    }
    generateCombos(0, order, [])
  }

  // Trigonometric
  if (includeTrig) {
    for (let i = 0; i < d; i++) {
      terms.push(`sin(x${i})`)
      termNames.push(`sin(x${i+1})`)
      termValues.push(X.map(row => Math.sin(row[i])))
      terms.push(`cos(x${i})`)
      termNames.push(`cos(x${i+1})`)
      termValues.push(X.map(row => Math.cos(row[i])))
    }
  }

  // Interactions
  if (includeInteraction && d >= 2) {
    for (let i = 0; i < d; i++) {
      for (let j = 0; j < d; j++) {
        if (i !== j) {
          terms.push(`x${i}*sin(x${j})`)
          termNames.push(`x${i+1}·sin(x${j+1})`)
          termValues.push(X.map(row => row[i] * Math.sin(row[j])))
          terms.push(`x${i}*cos(x${j})`)
          termNames.push(`x${i+1}·cos(x${j+1})`)
          termValues.push(X.map(row => row[i] * Math.cos(row[j])))
        }
      }
    }
  }

  return { terms, termNames, termValues }
}

// Get polynomial order from term
const getTermOrder = (term) => {
  if (term === 'constant') return 0
  if (term.startsWith('sin') || term.startsWith('cos')) return 1
  if (term.includes('*')) return 2
  return term.split('').filter(c => c === 'x').length
}

function termToLatex(term) {
  if (term === 'constant') return '1'

  const interaction = term.match(/^x(\d+)\*(sin|cos)\(x(\d+)\)$/)
  if (interaction) {
    return `x_{${Number(interaction[1]) + 1}}\\,\\${interaction[2]}\\left(x_{${Number(interaction[3]) + 1}}\\right)`
  }

  const trigonometric = term.match(/^(sin|cos)\(x(\d+)\)$/)
  if (trigonometric) {
    return `\\${trigonometric[1]}\\left(x_{${Number(trigonometric[2]) + 1}}\\right)`
  }

  if (/^\d+(,\d+)+$/.test(term)) {
    return term.split(',').map(index => `x_{${Number(index) + 1}}`).join('')
  }

  const linear = term.match(/^x(\d+)$/)
  return linear ? `x_{${Number(linear[1]) + 1}}` : '1'
}

function LibraryPanel({ data, results, config, active, loading, featureNames, timeColumn }) {
  const chartRef = useRef(null)
  const zoomRef = useRef(null)
  const [filterTerm, setFilterTerm] = useState('')
  const [selectedOrder, setSelectedOrder] = useState('all')
  const [expandedTerms, setExpandedTerms] = useState(new Set())

  // Build X matrix from data
  const X = useMemo(() => {
    if (!data || !featureNames.length) return []
    return data.map(d => featureNames.map(f => d[f]))
  }, [data, featureNames])

  // Build library
  const { terms, termNames } = useMemo(
    () => buildLibrary(X, config?.polyOrder || 3),
    [X, config?.polyOrder]
  )

  const coefficients = results?.model?.coefficients || []
  const nEquations = featureNames.length
  const activeCount = coefficients.flat().filter(c => Math.abs(c) > 1e-10).length

  // Render library matrix
  useEffect(() => {
    if (!active || !data || !chartRef.current || X.length === 0) return
    renderLibraryMatrix()
    return () => {
      d3.select('body').selectAll('.library-chart-tooltip').remove()
      zoomRef.current = null
    }
  }, [active, data, config?.polyOrder, filterTerm, selectedOrder, featureNames, timeColumn, coefficients])

  const renderLibraryMatrix = () => {
    const container = chartRef.current
    if (!container) return

    d3.select(container).selectAll('*').remove()
    d3.select('body').selectAll('.library-chart-tooltip').remove()

    if (nEquations === 0) return

    const margin = { top: 40, right: 150, bottom: 60, left: 200 }
    const cellSize = 18
    const filteredIndices = terms
      .map((_, i) => i)
      .filter(i => {
        const name = termNames[i].toLowerCase()
        const order = getTermOrder(terms[i])
        const matchesFilter = name.includes(filterTerm.toLowerCase())
        const matchesOrder = selectedOrder === 'all' ||
          (selectedOrder === 'trig' && (terms[i].startsWith('sin') || terms[i].startsWith('cos'))) ||
          (selectedOrder === 'interaction' && terms[i].includes('*')) ||
          order === parseInt(selectedOrder)
        return matchesFilter && matchesOrder
      })
    const width = Math.max(600, nEquations * cellSize * 2 + margin.left + margin.right)
    const height = Math.max(400, filteredIndices.length * cellSize + margin.top + margin.bottom)
    const viewportWidth = Math.max(320, container.clientWidth || 900)
    const viewportHeight = Math.max(320, container.clientHeight || 500)

    const rootSvg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('viewBox', `0 0 ${viewportWidth} ${viewportHeight}`)
      .attr('role', 'img')
      .attr('aria-label', 'Interactive coefficient heatmap. Scroll to zoom and drag to pan.')

    rootSvg.append('rect')
      .attr('width', viewportWidth)
      .attr('height', viewportHeight)
      .attr('fill', 'transparent')
      .style('pointer-events', 'all')

    const zoomLayer = rootSvg.append('g')
    const svg = zoomLayer.append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    const zoomBehavior = d3.zoom()
      .scaleExtent([0.3, 12])
      .extent([[0, 0], [viewportWidth, viewportHeight]])
      .translateExtent([[0, 0], [width, height]])
      .on('zoom', event => zoomLayer.attr('transform', event.transform))
    rootSvg.call(zoomBehavior)
    zoomRef.current = { selection: rootSvg, behavior: zoomBehavior }

    const allCoefs = coefficients.flat().map(Math.abs)
    const maxCoef = d3.max(allCoefs) || 1
    const colorScale = d3.scaleSequential()
      .domain([0, maxCoef])
      .interpolator(d3.interpolateViridis)

    // Y scale
    const y = d3.scaleBand()
      .domain(filteredIndices)
      .range([0, filteredIndices.length * cellSize])
      .padding(0.1)

    // X scale for equations (N equations)
    const eqNames = featureNames.map(f => `d${f}/dt`)
    const x = d3.scaleBand()
      .domain(eqNames)
      .range([0, eqNames.length * cellSize * 2])
      .padding(0.2)

    // Draw cells - flatten for N equations
    const cellData = filteredIndices.flatMap(i =>
      eqNames.map((eq, eqIdx) => ({
        termIdx: i,
        eq,
        eqIdx,
        coef: coefficients[eqIdx]?.[i] || 0
      }))
    )

    const cell = svg.selectAll('.library-cell')
      .data(cellData)
      .enter()
      .append('g')
      .attr('class', 'library-cell')
      .attr('transform', d => `translate(${x(d.eq)}, ${y(d.termIdx)})`)

    cell.append('rect')
      .attr('width', x.bandwidth())
      .attr('height', y.bandwidth())
      .attr('fill', d => d.coef === 0 ? 'var(--border)' : colorScale(Math.abs(d.coef)))
      .attr('stroke', d => Math.abs(d.coef) > 1e-10 ? 'var(--accent-primary)' : 'transparent')
      .attr('stroke-width', d => Math.abs(d.coef) > 1e-10 ? 2 : 0)
      .attr('rx', 3)
      .style('cursor', 'pointer')
      .on('mouseover', function(event, d) {
        d3.select(this).attr('stroke', 'var(--fg-primary)').attr('stroke-width', 2)
        showTooltip(event, d)
      })
      .on('mouseout', function(event, d) {
        d3.select(this)
          .attr('stroke', Math.abs(d.coef) > 1e-10 ? 'var(--accent-primary)' : 'transparent')
          .attr('stroke-width', Math.abs(d.coef) > 1e-10 ? 2 : 0)
        hideTooltip()
      })

    cell.append('text')
      .attr('x', x.bandwidth() / 2)
      .attr('y', y.bandwidth() / 2 + 4)
      .attr('text-anchor', 'middle')
      .attr('fill', d => Math.abs(d.coef) > maxCoef * 0.5 ? 'var(--bg-primary)' : 'var(--fg-primary)')
      .style('font-size', '10px')
      .style('font-family', 'monospace')
      .text(d => d.coef === 0 ? '0' : d.coef.toFixed(3))

    // Y axis - term names
    svg.append('g')
      .call(d3.axisLeft(y).tickFormat(i => termNames[i]).tickSize(0))
      .selectAll('text')
      .attr('fill', 'var(--fg-secondary)')
      .style('font-size', '11px')
      .style('font-family', 'monospace')

    // X axis - equations
    svg.append('g')
      .attr('transform', `translate(0, ${filteredIndices.length * cellSize})`)
      .call(d3.axisBottom(x).tickSize(0))
      .selectAll('text')
      .attr('fill', 'var(--accent-primary)')
      .style('font-size', '11px')
      .style('font-weight', '600')

    // Title
    svg.append('text')
      .attr('x', width / 2 - margin.left)
      .attr('y', -15)
      .attr('text-anchor', 'middle')
      .attr('fill', 'var(--fg-primary)')
      .style('font-size', '13px')
      .style('font-weight', '600')
      .text(`Feature Library Θ(x) - ${terms.length} Candidate Terms, ${nEquations} Equations`)

    // Colorbar
    const colorbarWidth = 120
    const colorbarHeight = 10
    const colorbarX = width - margin.left - margin.right - colorbarWidth
    const colorbarY = -30

    const defs = svg.append('defs')
    const gradient = defs.append('linearGradient').attr('id', 'colorbar-gradient')
    gradient.selectAll('stop')
      .data(d3.range(0, 1.01, 0.1))
      .enter()
      .append('stop')
      .attr('offset', d => `${d * 100}%`)
      .attr('stop-color', d => colorScale(d * maxCoef))

    svg.append('rect')
      .attr('x', colorbarX)
      .attr('y', colorbarY)
      .attr('width', colorbarWidth)
      .attr('height', colorbarHeight)
      .style('fill', 'url(#colorbar-gradient)')

    svg.append('text')
      .attr('x', colorbarX)
      .attr('y', colorbarY - 5)
      .attr('fill', 'var(--fg-secondary)')
      .style('font-size', '10px')
      .text('|Coefficient|')

    svg.append('text')
      .attr('x', colorbarX)
      .attr('y', colorbarY + colorbarHeight + 15)
      .attr('fill', 'var(--fg-muted)')
      .style('font-size', '9px')
      .text('0')

    svg.append('text')
      .attr('x', colorbarX + colorbarWidth - 20)
      .attr('y', colorbarY + colorbarHeight + 15)
      .attr('fill', 'var(--fg-muted)')
      .style('font-size', '9px')
      .attr('text-anchor', 'end')
      .text(maxCoef.toFixed(2))

    // Tooltip
    const tooltip = d3.select('body').append('div')
      .attr('class', 'chart-tooltip library-chart-tooltip')
      .style('opacity', 0)
      .style('position', 'absolute')
      .style('background', 'var(--bg-secondary)')
      .style('border', '1px solid var(--border)')
      .style('border-radius', '8px')
      .style('padding', '0.75rem 1rem')
      .style('font-size', '0.8rem')
      .style('pointer-events', 'none')
      .style('z-index', 1000)

    function showTooltip(event, d) {
      const termIdx = d.termIdx
      tooltip.style('opacity', 1)
        .html(`
          <div class="tooltip-title">Term: ${termNames[termIdx]}</div>
          <div class="tooltip-row"><span class="tooltip-label">Library Index:</span><span class="tooltip-value">${terms[termIdx]}</span></div>
          <div class="tooltip-row"><span class="tooltip-label">Equation:</span><span class="tooltip-value">${d.eq}</span></div>
          <div class="tooltip-row"><span class="tooltip-label">Coefficient:</span><span class="tooltip-value" style="color: ${d.coef === 0 ? 'var(--fg-muted)' : 'var(--accent-primary)'}">${d.coef === 0 ? '0 (inactive)' : d.coef.toFixed(6)}</span></div>
          <div class="tooltip-row"><span class="tooltip-label">Status:</span><span class="tooltip-value" style="color: ${Math.abs(d.coef) > 1e-10 ? 'var(--success)' : 'var(--fg-muted)'}">${Math.abs(d.coef) > 1e-10 ? 'ACTIVE' : 'THRESHOLDED'}</span></div>
        `)
        .style('left', (event.pageX + 15) + 'px')
        .style('top', (event.pageY - 10) + 'px')
    }

    function hideTooltip() {
      tooltip.style('opacity', 0)
    }
  }

  const resetZoom = () => {
    const zoom = zoomRef.current
    if (zoom) {
      zoom.selection.call(zoom.behavior.transform, d3.zoomIdentity)
    }
  }

  if (!active) return null

  return (
    <div className="panel active" role="tabpanel" aria-label="Feature Library">
      <div className="card" style={{marginBottom: '1.5rem'}}>
        <div className="card-header">
          <div className="card-title">
            <Search className="w-5 h-5" />
            Feature Library Construction Θ(x)
          </div>
          <div style={{display: 'flex', gap: '0.5rem', alignItems: 'center'}}>
            <span className="badge badge-primary">{terms.length} Terms</span>
            <span className="badge badge-success">{activeCount} Active</span>
            <span className="badge badge-info">{nEquations} Equations</span>
          </div>
        </div>

        <div style={{marginBottom: '1rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center'}}>
          <div style={{flex: 1, minWidth: '200px'}}>
            <label className="label" style={{marginBottom: '0.25rem', display: 'block'}}>Filter Terms</label>
            <input
              type="text"
              className="input"
              placeholder="Search terms (e.g., sin, x1, x1x2)..."
              value={filterTerm}
              onChange={(e) => setFilterTerm(e.target.value)}
            />
          </div>
          <div style={{display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
            <label className="label" style={{marginBottom: 0}}>Show:</label>
            <select
              className="input"
              value={selectedOrder}
              onChange={(e) => setSelectedOrder(e.target.value)}
              style={{width: 'auto', minWidth: '120px'}}
            >
              <option value="all">All Orders</option>
              <option value="0">Order 0 (Constant)</option>
              <option value="1">Order 1 (Linear)</option>
              <option value="2">Order 2 (Quadratic)</option>
              <option value="3">Order 3 (Cubic)</option>
              <option value="4">Order 4 (Quartic)</option>
              <option value="5">Order 5 (Quintic)</option>
              <option value="trig">Trigonometric</option>
              <option value="interaction">Interactions</option>
            </select>
          </div>
        </div>

        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem'}}>
          <span style={{fontSize: '0.8rem', color: 'var(--fg-muted)'}}>Scroll to zoom · drag to pan</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={resetZoom}>Reset view</button>
        </div>
        <div className="chart-container" style={{height: '500px', position: 'relative', minHeight: '400px', overflow: 'hidden'}}>
          <div ref={chartRef} style={{width: '100%', height: '100%'}} />
        </div>
      </div>

      {/* Library Terms Table */}
      <div className="card" style={{marginBottom: '1.5rem'}}>
        <div className="card-header">
          <div className="card-title">
            <Filter className="w-5 h-5" />
            Candidate Function Library Details
          </div>
        </div>
        <div className="table-container library-table-scroll" style={{maxHeight: '420px', overflow: 'auto'}}>
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>Term</th>
                <th>Mathematical Form</th>
                <th>Order</th>
                <th>Type</th>
                {featureNames.map(f => (
                  <th key={f} style={{fontFamily: 'monospace'}}>d{f}/dt Coef</th>
                ))}
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {terms.map((term, i) => {
                const order = getTermOrder(term)
                let type = 'Polynomial'
                if (term === 'constant') type = 'Constant'
                else if (term.startsWith('sin') || term.startsWith('cos')) type = 'Trigonometric'
                else if (term.includes('*')) type = 'Interaction'
                else if (order === 1) type = 'Linear'

                const matchesFilter = termNames[i].toLowerCase().includes(filterTerm.toLowerCase())
                const matchesOrder = selectedOrder === 'all' ||
                  (selectedOrder === 'trig' && type === 'Trigonometric') ||
                  (selectedOrder === 'interaction' && type === 'Interaction') ||
                  order === parseInt(selectedOrder)

                if (!matchesFilter || !matchesOrder) return null

                const isActive = coefficients.some((coef, eqIdx) => Math.abs(coef[i] || 0) > 1e-10)

                return (
                  <tr key={i} style={{opacity: isActive ? 1 : 0.6}}>
                    <td><code>{i}</code></td>
                    <td><code>{term}</code></td>
                    <td><MathExpression latex={termToLatex(term)} /></td>
                    <td><span className="badge badge-neutral">{order}</span></td>
                    <td><span className="badge badge-primary">{type}</span></td>
                    {featureNames.map((f, eqIdx) => {
                      const coef = coefficients[eqIdx]?.[i] || 0
                      return (
                        <td key={f} style={{fontFamily: 'monospace', color: Math.abs(coef) > 1e-10 ? 'var(--accent-primary)' : 'var(--fg-muted)'}}>
                          {coef === 0 ? '0' : coef.toFixed(4)}
                        </td>
                      )
                    })}
                    <td>
                      <span className={isActive ? 'badge badge-success' : 'badge badge-neutral'}>
                        {isActive ? 'Active' : 'Thresholded'}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mathematical Explanation */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <Info className="w-5 h-5" />
            Library Construction Mathematics
          </div>
        </div>
        <div style={{fontSize: '0.85rem', color: 'var(--fg-secondary)', lineHeight: '1.8'}}>
          <p>The SINDy library constructs candidate functions from the state vector:</p>
          <MathExpression displayMode latex={String.raw`\mathbf{x}=[x_1,x_2,\ldots,x_n]`} />

          <div className="equation-block" style={{margin: '1rem 0', fontSize: '0.95rem', overflowX: 'auto'}}>
            <MathExpression
              displayMode
              latex={String.raw`\Theta(\mathbf{x})=\left[1,x_1,\ldots,x_n,x_1^2,x_1x_2,\ldots,x_n^2,\ldots,x_1^p,\sin(x_1),\cos(x_1),\ldots,\sin(x_n),\cos(x_n),x_1\sin(x_2),x_1\cos(x_2),\ldots\right]`}
            />
          </div>

          <h4 style={{color: 'var(--fg-primary)', marginTop: '1rem', marginBottom: '0.5rem'}}>Term Categories:</h4>
          <ul style={{paddingLeft: '1.5rem', marginTop: '0.5rem', lineHeight: '2'}}>
            <li><strong>Constant:</strong> 1 (1 term)</li>
            <li><strong>Linear:</strong> x₁, x₂, ..., xₙ (n terms)</li>
            <li><strong>Polynomial (order k):</strong> All monomials of degree k (combinations with replacement)</li>
            <li><strong>Trigonometric:</strong> sin(xᵢ), cos(xᵢ) for each feature (2n terms)</li>
            <li><strong>Interactions:</strong> xᵢ·sin(xⱼ), xᵢ·cos(xⱼ) for i≠j (2n(n-1) terms)</li>
          </ul>
          <p style={{marginTop: '0.5rem'}}>Total for poly_order={config?.polyOrder || 3}, n={nEquations}: <strong>{terms.length} candidate terms</strong></p>

          <h4 style={{color: 'var(--fg-primary)', marginTop: '1rem', marginBottom: '0.5rem'}}>The SINDy Ansatz:</h4>
          <div className="equation-block" style={{margin: '1rem 0', overflowX: 'auto'}}>
            <MathExpression displayMode latex={String.raw`\dot{\mathbf{x}}=f(\mathbf{x})=\Theta(\mathbf{x})\,\mathbf{\Xi}`} />
          </div>
          <p>Here, <MathExpression latex={String.raw`\mathbf{\Xi}`} /> is a sparse coefficient matrix of size (number of terms × number of states). STLSQ discovers which terms are active in each governing equation.</p>
        </div>
      </div>
    </div>
  )
}

export default LibraryPanel