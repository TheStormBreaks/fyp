import React, { useRef, useEffect, useState, useMemo } from 'react'
import { Zap, TrendingUp, Filter, SlidersHorizontal, Target, RefreshCw } from 'lucide-react'
import * as d3 from 'd3'
import MathExpression from './MathExpression'
import { equationToLatex } from '../utils/equationFormat'

function RegressionPanel({ data, results, config, active, loading, featureNames, timeColumn, onConfigChange }) {
  const chartRef = useRef(null)
  const sparsityRef = useRef(null)
  const [selectedEqIdx, setSelectedEqIdx] = useState(0)
  const [showPath, setShowPath] = useState(true)

  // Render coefficient paths
  useEffect(() => {
    if (!active || !results || !chartRef.current) return
    renderCoefficientPath()
    renderSparsityProfile()
  }, [active, data, results, config, selectedEqIdx, featureNames])

  const renderCoefficientPath = () => {
    const container = chartRef.current
    if (!container) return

    d3.select(container).selectAll('*').remove()

    if (!featureNames[selectedEqIdx]) return

    const coefficientPaths = results?.visualization?.coefficientPaths || {}
    const thresholds = coefficientPaths.thresholds || []
    const paths = coefficientPaths.paths?.[selectedEqIdx] || []
    const termNames = results?.model?.libraryNames || results?.model?.library_names || []
    if (!thresholds.length || !paths.length) return

    // Filter to terms that are ever active
    const activeTermIndices = new Set()
    paths.forEach(path => {
      path.forEach((coef, i) => { if (Math.abs(coef) > 1e-10) activeTermIndices.add(i) })
    })
    const activeIndices = Array.from(activeTermIndices).sort((a, b) => a - b)

    const margin = { top: 30, right: 220, bottom: 60, left: 70 }
    const width = container.clientWidth - margin.left - margin.right
    const height = 400 - margin.top - margin.bottom

    if (width <= 0) return

    const svg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('viewBox', `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    const x = d3.scaleLog()
      .domain(d3.extent(thresholds))
      .range([0, width])

    const maxCoef = d3.max(paths.flat().map(Math.abs)) || 1
    const yScale = d3.scaleLinear()
      .domain([-maxCoef * 1.1, maxCoef * 1.1])
      .nice()
      .range([height, 0])

    const colors = d3.scaleOrdinal(d3.schemeTableau10).domain(activeIndices)

    // Grid
    svg.append('g')
      .attr('class', 'grid')
      .call(d3.axisLeft(yScale).tickSize(-width).tickFormat(''))
      .selectAll('line').attr('stroke', 'var(--border)').attr('stroke-dasharray', '2,2')

    svg.append('g')
      .attr('class', 'grid')
      .call(d3.axisBottom(x).tickSize(-height).tickFormat(''))
      .selectAll('line').attr('stroke', 'var(--border)').attr('stroke-dasharray', '2,2')

    // Axes
    svg.append('g')
      .call(d3.axisLeft(yScale).ticks(6))
      .selectAll('text').attr('fill', 'var(--fg-secondary)').style('font-size', '11px')

    svg.append('g')
      .attr('transform', `translate(0,${height})`)
      .call(d3.axisBottom(x).ticks(6, '.0e'))
      .selectAll('text').attr('fill', 'var(--fg-secondary)').style('font-size', '11px')

    // Axis labels
    svg.append('text')
      .attr('x', width/2).attr('y', height + 45)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-secondary)')
      .style('font-size', '12px').text('Threshold (λ)')

    svg.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('x', -height/2).attr('y', -50)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-secondary)')
      .style('font-size', '12px').text('Coefficient Value')

    // Zero line
    svg.append('line')
      .attr('x1', 0).attr('x2', width)
      .attr('y1', yScale(0)).attr('y2', yScale(0))
      .attr('stroke', 'var(--fg-muted)').attr('stroke-dasharray', '4,4')

    // Current threshold line
    svg.append('line')
      .attr('x1', x(config.threshold)).attr('x2', x(config.threshold))
      .attr('y1', 0).attr('y2', height)
      .attr('stroke', 'var(--accent-tertiary)').attr('stroke-width', 2)
      .attr('stroke-dasharray', '6,4')

    svg.append('text')
      .attr('x', x(config.threshold) + 5)
      .attr('y', 15)
      .attr('fill', 'var(--accent-tertiary)')
      .style('font-size', '11px')
      .style('font-weight', '600')
      .text(`λ = ${config.threshold.toFixed(3)}`)

    const line = d3.line()
      .x((d, i) => x(thresholds[i]))
      .y(d => yScale(d))
      .curve(d3.curveMonotoneX)
      .defined(d => !isNaN(d))

    activeIndices.forEach(idx => {
      const pathData = paths.map(p => p[idx])
      const color = colors(idx)

      svg.append('path')
        .datum(pathData)
        .attr('fill', 'none')
        .attr('stroke', color)
        .attr('stroke-width', 2)
        .attr('stroke-linecap', 'round')
        .attr('stroke-linejoin', 'round')
        .attr('d', line)
        .style('opacity', 0.8)

      const lastVal = pathData[pathData.length - 1]
      if (Math.abs(lastVal) > 1e-10) {
        svg.append('text')
          .attr('x', width + 10)
          .attr('y', yScale(lastVal) + 4)
          .attr('fill', color)
          .style('font-size', '10px')
          .style('font-family', 'monospace')
          .text(termNames[idx])
      }
    })

    // Title
    svg.append('text')
      .attr('x', width/2).attr('y', -10)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-primary)')
      .style('font-size', '13px').style('font-weight', '600')
      .text(`STLSQ Coefficient Paths - d${featureNames[selectedEqIdx]}/dt`)
  }

  const renderSparsityProfile = () => {
    const container = sparsityRef.current
    if (!container) return

    d3.select(container).selectAll('*').remove()

    const profile = results?.visualization?.sparsityProfile || results?.visualization?.sparsity_profile
    if (!profile) return
    const thresholds = profile.thresholds || []
    const nTerms = profile.nTerms || profile.n_terms || []
    if (!thresholds.length || !nTerms.length) return

    const margin = { top: 20, right: 30, bottom: 40, left: 50 }
    const width = container.clientWidth - margin.left - margin.right
    const height = 150 - margin.top - margin.bottom

    if (width <= 0) return

    const svg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('viewBox', `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    const x = d3.scaleLog()
      .domain(d3.extent(thresholds))
      .range([0, width])

    const y = d3.scaleLinear()
      .domain([0, d3.max(nTerms) * 1.1])
      .nice()
      .range([height, 0])

    svg.append('g')
      .call(d3.axisLeft(y).ticks(4))
      .selectAll('text').attr('fill', 'var(--fg-secondary)').style('font-size', '10px')

    svg.append('g')
      .attr('transform', `translate(0,${height})`)
      .call(d3.axisBottom(x).ticks(4, '.0e'))
      .selectAll('text').attr('fill', 'var(--fg-secondary)').style('font-size', '10px')

    const line = d3.line()
      .x((d, i) => x(thresholds[i]))
      .y(d => y(d))
      .curve(d3.curveMonotoneX)

    svg.append('path')
      .datum(nTerms)
      .attr('fill', 'none')
      .attr('stroke', 'var(--accent-primary)')
      .attr('stroke-width', 2.5)
      .attr('d', line)

    // Current threshold
    svg.append('line')
      .attr('x1', x(config.threshold)).attr('x2', x(config.threshold))
      .attr('y1', 0).attr('y2', height)
      .attr('stroke', 'var(--accent-tertiary)').attr('stroke-width', 1.5)
      .attr('stroke-dasharray', '4,4')

    // Points
    const selectedIndex = thresholds.reduce((closest, threshold, index) =>
      Math.abs(threshold - config.threshold) < Math.abs(thresholds[closest] - config.threshold) ? index : closest,
    0)
    svg.selectAll('circle')
      .data(thresholds.map((t, i) => ({ t, n: nTerms[i], selected: i === selectedIndex })))
      .enter()
      .append('circle')
      .attr('cx', d => x(d.t))
      .attr('cy', d => y(d.n))
      .attr('r', d => d.selected ? 5 : 3)
      .attr('fill', d => d.selected ? 'var(--accent-tertiary)' : 'var(--accent-primary)')
  }

  if (!active) return null

  const equations = results?.model?.equationsRaw || results?.model?.equations_raw || []
  const metrics = results?.metrics || {}

  return (
    <div className="panel active" role="tabpanel" aria-label="Sparse Regression">
      <div className="card" style={{marginBottom: '1.5rem'}}>
        <div className="card-header">
          <div className="card-title">
            <Zap className="w-5 h-5" />
            Sparse Regression (STLSQ)
          </div>
          <div style={{display: 'flex', gap: '0.5rem', alignItems: 'center'}}>
            <select
              className="input"
              value={selectedEqIdx}
              onChange={(e) => setSelectedEqIdx(parseInt(e.target.value))}
              style={{width: 'auto', minWidth: '150px'}}
            >
              {featureNames.map((f, i) => (
                <option key={f} value={i}>d{f}/dt</option>
              ))}
            </select>
            <label style={{display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.8rem'}}>
              <input type="checkbox" checked={showPath} onChange={(e) => setShowPath(e.target.checked)} />
              Animate
            </label>
          </div>
        </div>

        <div style={{marginBottom: '1rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center'}}>
          <div style={{display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
            <label className="label" style={{marginBottom: 0}}>Threshold λ:</label>
            <input
              type="range"
              min="0.001"
              max="0.5"
              step="0.001"
              value={config.threshold ?? 0.05}
              onChange={event => onConfigChange?.('threshold', Number(event.target.value))}
              disabled={loading}
              aria-label="STLSQ threshold"
              style={{width: '200px'}}
            />
            <span style={{fontFamily: 'monospace', color: 'var(--accent-primary)', minWidth: '60px'}}>
              {config.threshold.toFixed(3)}
            </span>
          </div>
          <div style={{display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
            <label className="label" style={{marginBottom: 0}}>Max Iterations:</label>
            <input type="number" className="input" value={config.maxIter} min={5} max={100} style={{width: '80px'}} readOnly />
          </div>
          <div style={{display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
            <label className="label" style={{marginBottom: 0}}>Ridge α:</label>
            <input type="number" className="input" value={1e-3} step={1e-3} min={1e-6} max={1} style={{width: '100px'}} readOnly />
          </div>
        </div>

        <div className="chart-container" style={{height: '400px', position: 'relative'}}>
          <div ref={chartRef} style={{width: '100%', height: '100%'}} />
        </div>
      </div>

      {/* Sparsity Profile */}
      <div className="card" style={{marginBottom: '1.5rem'}}>
        <div className="card-header">
          <div className="card-title">
            <TrendingUp className="w-5 h-5" />
            Sparsity Profile - Active Terms vs Threshold
          </div>
        </div>
        <div className="chart-container" style={{height: '180px', position: 'relative'}}>
          <div ref={sparsityRef} style={{width: '100%', height: '100%'}} />
        </div>
      </div>

      {/* Current Model Coefficients */}
      <div className="card" style={{marginBottom: '1.5rem'}}>
        <div className="card-header">
          <div className="card-title">
            <Target className="w-5 h-5" />
            Discovered Model at λ = {config.threshold}
          </div>
        </div>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem'}}>
          {featureNames.map((f, i) => {
            const featureMetrics = metrics[`feature_${i}`] || metrics[f] || {}
            const equation = equations[i]
            return (
              <div key={f} style={{padding: '1rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)'}}>
                <h4 style={{color: 'var(--accent-primary)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                  <span style={{fontFamily: 'monospace'}}>d{f}/dt</span>
                  <span className="badge badge-primary">{featureMetrics.activeTerms ?? featureMetrics.active_terms ?? 0} terms</span>
                </h4>
                {equation
                  ? <MathExpression displayMode latex={equationToLatex(equation, featureNames)} />
                  : <div className="equation-block">No equation</div>}
                <div style={{marginTop: '0.75rem', fontSize: '0.8rem', color: 'var(--fg-muted)'}}>
                  R² = {Number.isFinite(featureMetrics.R2) ? featureMetrics.R2.toFixed(4) : 'N/A'} |
                  AIC = {Number.isFinite(featureMetrics.AIC) ? featureMetrics.AIC.toFixed(1) : 'N/A'} |
                  BIC = {Number.isFinite(featureMetrics.BIC) ? featureMetrics.BIC.toFixed(1) : 'N/A'}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* STLSQ Algorithm Explanation */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <SlidersHorizontal className="w-5 h-5" />
            STLSQ Algorithm: Sequential Thresholded Least Squares
          </div>
        </div>
        <div style={{fontSize: '0.85rem', color: 'var(--fg-secondary)', lineHeight: '1.8'}}>
          <h4 style={{color: 'var(--fg-primary)', marginBottom: '0.5rem'}}>Algorithm Steps:</h4>
          <ol style={{paddingLeft: '1.5rem', marginBottom: '1rem', lineHeight: '2'}}>
            <li><strong>Build Library Θ(x):</strong> Construct candidate functions from state variables</li>
            <li><strong>Compute Derivatives:</strong> Estimate dx/dt from data (Savitzky-Golay, spline, or finite diff)</li>
            <li><strong>Initial Ridge Regression:</strong> Solve (ΘᵀΘ + αI)ξ = Θᵀẋ for each equation</li>
            <li><strong>Threshold:</strong> Set coefficients with |ξᵢ| &lt; λ to zero</li>
            <li><strong>Refit:</strong> Least squares on remaining active terms only</li>
            <li><strong>Iterate:</strong> Repeat threshold + refit until convergence (max {config.maxIter} iterations)</li>
          </ol>

          <h4 style={{color: 'var(--fg-primary)', marginBottom: '0.5rem'}}>Key Parameters:</h4>
          <ul style={{paddingLeft: '1.5rem', lineHeight: '2'}}>
            <li><strong>λ (threshold):</strong> Controls sparsity. Higher λ → fewer terms. Current: <code>{config.threshold}</code></li>
            <li><strong>α (ridge):</strong> Regularization for numerical stability. Default: 1e-3</li>
            <li><strong>Max Iterations:</strong> {config.maxIter}. Usually converges in 5-10 iterations.</li>
            <li><strong>Derivative Method:</strong> {config.derivativeMethod}. Savitzky-Golay recommended for noisy data.</li>
          </ul>

          <h4 style={{color: 'var(--fg-primary)', marginTop: '1rem', marginBottom: '0.5rem'}}>Coefficient Path Interpretation:</h4>
          <p>The plot shows how each coefficient evolves as λ increases from 10⁻³ to 1.</p>
          <ul style={{paddingLeft: '1.5rem', marginTop: '0.5rem', lineHeight: '2'}}>
            <li><strong>Terms that go to zero early:</strong> Spurious correlations, noise</li>
            <li><strong>Terms that persist:</strong> True dynamical terms</li>
            <li><strong>Vertical line:</strong> Current threshold λ = {config.threshold}</li>
            <li><strong>Plateau regions:</strong> Stable coefficient estimates (good λ range)</li>
          </ul>
        </div>
      </div>
    </div>
  )
}

export default RegressionPanel