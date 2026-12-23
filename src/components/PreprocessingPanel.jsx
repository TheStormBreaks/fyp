import React, { useRef, useEffect, useState, useMemo } from 'react'
import { Filter, ArrowRight, Info, ChevronDown, ChevronUp } from 'lucide-react'
import * as d3 from 'd3'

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

// Compute derivatives for N features
function computeDerivatives(data, featureNames, timeColumn, method) {
  const t = data.map(d => d[timeColumn])
  const n = data.length
  const nFeatures = featureNames.length
  const derivatives = {}

  // Extract feature data
  const featureData = {}
  featureNames.forEach(f => {
    featureData[f] = data.map(d => d[f])
  })

  const result = {}
  featureNames.forEach(f => {
    result[f] = new Array(n).fill(0)
  })

  if (method === 'finite_diff') {
    // Central differences
    for (let i = 1; i < n - 1; i++) {
      const dt = t[i+1] - t[i-1]
      featureNames.forEach(f => {
        result[f][i] = (featureData[f][i+1] - featureData[f][i-1]) / dt
      })
    }
    // Boundaries - forward/backward difference
    featureNames.forEach(f => {
      result[f][0] = (featureData[f][1] - featureData[f][0]) / (t[1] - t[0])
      result[f][n-1] = (featureData[f][n-1] - featureData[f][n-2]) / (t[n-1] - t[n-2])
    })
  } else if (method === 'savgol') {
    // Simplified Savitzky-Golay (window=5, poly=2)
    const window = 5
    const half = Math.floor(window / 2)
    // Coefficients for 1st derivative, 2nd order poly, 5 points
    const coeffs = [-2, -1, 0, 1, 2].map(x => x / 10)

    for (let i = 0; i < n; i++) {
      featureNames.forEach(f => {
        let sum = 0, count = 0
        for (let j = -half; j <= half; j++) {
          const idx = i + j
          if (idx >= 0 && idx < n) {
            const dt = t[idx] - t[i]
            if (dt !== 0 || j === 0) {
              const coeff = j / 10
              sum += coeff * featureData[f][idx]
              count++
            }
          }
        }
        if (count > 0) {
          result[f][i] = sum
        }
      })
    }
    // Smooth boundaries
    featureNames.forEach(f => {
      result[f][0] = (featureData[f][1] - featureData[f][0]) / (t[1] - t[0])
    })
  } else if (method === 'spline') {
    // Cubic spline approximation
    featureNames.forEach(f => {
      const y = featureData[f]
      const h = []
      for (let i = 0; i < n - 1; i++) {
        h.push(t[i+1] - t[i])
      }

      // Solve tridiagonal system for second derivatives (simplified)
      const alpha = new Array(n).fill(0)
      for (let i = 1; i < n - 1; i++) {
        alpha[i] = 3 * ((y[i+1] - y[i]) / h[i] - (y[i] - y[i-1]) / h[i-1])
      }

      const l = new Array(n).fill(1)
      const mu = new Array(n).fill(0)
      const z = new Array(n).fill(0)

      for (let i = 1; i < n - 1; i++) {
        l[i] = 2 * (t[i+1] - t[i-1]) - h[i-1] * mu[i-1]
        mu[i] = h[i] / l[i]
        z[i] = (alpha[i] - h[i-1] * z[i-1]) / l[i]
      }

      const c = new Array(n).fill(0)
      for (let i = n - 2; i >= 0; i--) {
        c[i] = z[i] - mu[i] * c[i+1]
      }

      // Compute first derivatives
      for (let i = 0; i < n - 1; i++) {
        const b = (y[i+1] - y[i]) / h[i] - h[i] * (c[i+1] + 2 * c[i]) / 3
        result[f][i] = b
      }
      result[f][n-1] = result[f][n-2]
    })
  }

  return { t, derivatives: result }
}

function PreprocessingPanel({ data, results, active, loading, featureNames, timeColumn, config }) {
  const chartRef = useRef(null)
  const [derivativeMethod, setDerivativeMethod] = useState(config?.derivativeMethod || 'savgol')
  const [showNormalized, setShowNormalized] = useState(false)
  const [selectedFeature, setSelectedFeature] = useState(featureNames[0] || null)
  const [showMethods, setShowMethods] = useState(true)
  const [showWhyNormalize, setShowWhyNormalize] = useState(true)
  const [showPipeline, setShowPipeline] = useState(true)

  // Initialize selected feature
  useEffect(() => {
    if (featureNames.length > 0 && !selectedFeature) {
      setSelectedFeature(featureNames[0])
    }
  }, [featureNames])

  // Render chart when active
  useEffect(() => {
    if (!active || !data || !chartRef.current || !timeColumn) return
    renderChart()
  }, [active, data, derivativeMethod, showNormalized, featureNames, timeColumn, selectedFeature])

  const renderChart = () => {
    const container = chartRef.current
    if (!container) return

    d3.select(container).selectAll('*').remove()

    const margin = { top: 30, right: 120, bottom: 60, left: 70 }
    const width = container.clientWidth - margin.left - margin.right
    const height = 350 - margin.top - margin.bottom

    if (width <= 0) return

    const svg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('viewBox', `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    const { t, derivatives } = computeDerivatives(data, featureNames, timeColumn, derivativeMethod)

    // Get all values for scaling
    const plotOriginal = data.map(d => d[selectedFeature])
    const plotDeriv = derivatives[selectedFeature]

    // Normalize if requested
    let yOriginal = [...plotOriginal]
    let yDeriv = [...plotDeriv]
    let yLabel = 'Value'
    let y2Label = 'Derivative'

    if (showNormalized) {
      const norm = (arr) => {
        const mean = d3.mean(arr.filter(v => isFinite(v)))
        const std = d3.deviation(arr.filter(v => isFinite(v))) || 1
        return arr.map(v => isFinite(v) ? (v - mean) / std : 0)
      }
      yOriginal = norm(plotOriginal)
      yDeriv = norm(plotDeriv)
      yLabel = 'Normalized Value'
      y2Label = 'Normalized Derivative'
    }

    // Color for selected feature
    const colors = generateColors(featureNames.length)
    const colorMap = {}
    featureNames.forEach((f, i) => { colorMap[f] = colors[i] })
    const mainColor = colorMap[selectedFeature]
    const derivColor = d3.color(mainColor).darker(0.5).toString()

    // Scales
    const x = d3.scaleLinear().domain(d3.extent(t)).range([0, width])
    const y1 = d3.scaleLinear()
      .domain(d3.extent(yOriginal.filter(v => isFinite(v))))
      .nice().range([height, 0])
    const y2 = d3.scaleLinear()
      .domain(d3.extent(yDeriv.filter(v => isFinite(v))))
      .nice().range([height, 0])

    // Grid
    svg.append('g')
      .call(d3.axisLeft(y1).tickSize(-width).tickFormat(''))
      .selectAll('line').attr('stroke', 'var(--border)').attr('stroke-dasharray', '2,2')

    // Axes
    svg.append('g')
      .attr('transform', `translate(0,${height})`)
      .call(d3.axisBottom(x).ticks(8))
      .selectAll('text').attr('fill', 'var(--fg-secondary)').style('font-size', '11px')

    svg.append('g')
      .call(d3.axisLeft(y1).ticks(5))
      .selectAll('text').attr('fill', mainColor).style('font-size', '11px')

    // Secondary axis
    const y2Axis = svg.append('g')
      .attr('transform', `translate(${width},0)`)
      .call(d3.axisRight(y2).ticks(5))
      .selectAll('text').attr('fill', derivColor).style('font-size', '11px')

    // Axis labels
    svg.append('text')
      .attr('x', width/2).attr('y', height + 45)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-secondary)')
      .style('font-size', '12px').text(timeColumn)

    svg.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('x', -height/2).attr('y', -50)
      .attr('text-anchor', 'middle').attr('fill', mainColor)
      .style('font-size', '12px').text(yLabel)

    svg.append('text')
      .attr('transform', 'rotate(90)')
      .attr('x', height/2).attr('y', width + 50)
      .attr('text-anchor', 'middle').attr('fill', derivColor)
      .style('font-size', '12px').text(y2Label)

    // Plot lines
    const lineOriginal = d3.line()
      .x((d, i) => x(t[i]))
      .y(d => y1(d))
      .curve(d3.curveMonotoneX)
      .defined(d => isFinite(d))

    const lineDeriv = d3.line()
      .x((d, i) => x(t[i]))
      .y(d => y2(d))
      .curve(d3.curveMonotoneX)
      .defined(d => isFinite(d))

    // Original signal (dashed)
    svg.append('path')
      .datum(yOriginal)
      .attr('fill', 'none').attr('stroke', mainColor).attr('stroke-width', 2)
      .attr('stroke-dasharray', '4,2').attr('d', lineOriginal)

    // Derivative (solid)
    svg.append('path')
      .datum(yDeriv)
      .attr('fill', 'none').attr('stroke', derivColor).attr('stroke-width', 2.5)
      .attr('d', lineDeriv)

    // Legend
    const legendData = [
      { label: selectedFeature, color: mainColor, dash: '4,2' },
      { label: `d${selectedFeature}/dt`, color: derivColor, dash: 'none' }
    ]

    const legend = svg.append('g').attr('transform', `translate(${width - 120}, -20)`)
    legendData.forEach((l, i) => {
      const g = legend.append('g').attr('transform', `translate(0, ${i * 20})`)
      g.append('line').attr('x1', 0).attr('x2', 20).attr('y1', 0).attr('y2', 0)
        .attr('stroke', l.color).attr('stroke-width', 2).attr('stroke-dasharray', l.dash)
      g.append('text').attr('x', 25).attr('y', 4).attr('fill', 'var(--fg-secondary)')
        .style('font-size', '11px').text(l.label)
    })

    // Title
    svg.append('text')
      .attr('x', width/2).attr('y', -10)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-primary)')
      .style('font-size', '13px').style('font-weight', '600')
      .text(`Numerical Derivatives (${derivativeMethod.toUpperCase()}) - ${selectedFeature}`)
  }

  if (!active) return null

  const colors = generateColors(featureNames.length)
  const colorMap = {}
  featureNames.forEach((f, i) => { colorMap[f] = colors[i] })

  return (
    <div className="panel active" role="tabpanel" aria-label="Preprocessing">
      <div className="card" style={{marginBottom: '1.5rem'}}>
        <div className="card-header">
          <div className="card-title">
            <Filter className="w-5 h-5" />
            Data Preprocessing & Derivative Computation
          </div>
        </div>

        <div style={{marginBottom: '1rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center'}}>
          <div style={{display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
            <label className="label" style={{marginBottom: 0}}>Method:</label>
            <select
              className="input"
              value={derivativeMethod}
              onChange={(e) => setDerivativeMethod(e.target.value)}
              style={{width: 'auto', minWidth: '200px'}}
            >
              <option value="savgol">Savitzky-Golay (Smooth)</option>
              <option value="finite_diff">Finite Differences</option>
              <option value="spline">Cubic Spline</option>
            </select>
          </div>
          <div style={{display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
            <label className="label" style={{marginBottom: 0}}>Feature:</label>
            <select
              className="input"
              value={selectedFeature || ''}
              onChange={(e) => setSelectedFeature(e.target.value)}
              style={{width: 'auto', minWidth: '150px'}}
            >
              {featureNames.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>
          <label style={{display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer'}}>
            <input
              type="checkbox"
              checked={showNormalized}
              onChange={(e) => setShowNormalized(e.target.checked)}
              style={{width: '18px', height: '18px', accentColor: 'var(--accent-primary)'}}
            />
            Show Normalized
          </label>
        </div>

        <div className="chart-container" style={{height: '350px', position: 'relative'}}>
          <div ref={chartRef} style={{width: '100%', height: '100%'}} />
        </div>
      </div>

      <div className="grid grid-2" style={{marginBottom: '1.5rem'}}>
        <div className="card">
          <div className="card-header">
            <div className="card-title" style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
              <span><Info className="w-5 h-5" /> Derivative Computation Methods</span>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setShowMethods(!showMethods)}
                style={{padding: '0.25rem'}}
              >
                {showMethods ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
            </div>
          </div>
          {showMethods && (
            <div style={{fontSize: '0.85rem', color: 'var(--fg-secondary)', lineHeight: '1.8'}}>
              <h4 style={{color: 'var(--fg-primary)', marginBottom: '0.5rem'}}>Finite Differences</h4>
              <p>Simple central difference: f'(t) ≈ (f(t+h) - f(t-h)) / 2h</p>
              <p style={{marginTop: '0.5rem'}}><strong>Pros:</strong> Fast, simple</p>
              <p><strong>Cons:</strong> Amplifies noise, poor at boundaries</p>

              <h4 style={{color: 'var(--fg-primary)', marginTop: '1rem', marginBottom: '0.5rem'}}>Savitzky-Golay Filter</h4>
              <p>Fits local polynomial, computes analytic derivative</p>
              <p style={{marginTop: '0.5rem'}}><strong>Pros:</strong> Smooths noise, preserves peaks</p>
              <p><strong>Cons:</strong> Window size tradeoff, edge effects</p>

              <h4 style={{color: 'var(--fg-primary)', marginTop: '1rem', marginBottom: '0.5rem'}}>Cubic Splines</h4>
              <p>Piecewise cubic interpolation with continuous derivatives</p>
              <p style={{marginTop: '0.5rem'}}><strong>Pros:</strong> Smooth, accurate derivatives</p>
              <p><strong>Cons:</strong> Can overshoot, sensitive to outliers</p>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title" style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
              <span><Info className="w-5 h-5" /> Why Normalize?</span>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setShowWhyNormalize(!showWhyNormalize)}
                style={{padding: '0.25rem'}}
              >
                {showWhyNormalize ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
            </div>
          </div>
          {showWhyNormalize && (
            <div style={{fontSize: '0.85rem', color: 'var(--fg-secondary)', lineHeight: '1.8'}}>
              <p>SINDy builds a library of candidate functions Θ(x). The scale of different terms affects the sparse regression:</p>
              <ul style={{paddingLeft: '1.5rem', marginTop: '0.5rem', lineHeight: '2'}}>
                <li>Polynomial terms grow rapidly (x, x², x³...)</li>
                <li>Large terms dominate the regression</li>
                <li>Thresholding becomes scale-dependent</li>
              </ul>
              <p style={{marginTop: '0.5rem'}}>Normalization (z-score): x' = (x - μ) / σ</p>
              <p>Makes all library terms comparable, improves numerical stability of STLSQ.</p>
            </div>
          )}
        </div>
      </div>

      {/* Pipeline Visualization - Dynamic for N features */}
      <div className="card">
        <div className="card-header">
          <div className="card-title" style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
            <span><Filter className="w-5 h-5" /> Preprocessing Pipeline</span>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setShowPipeline(!showPipeline)}
              style={{padding: '0.25rem'}}
            >
              {showPipeline ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>
        {showPipeline && (
          <div style={{display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', padding: '1rem 0'}}>
            <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', flex: 1, minWidth: '150px'}}>
              <div style={{
                width: '80px', height: '80px', borderRadius: '50%',
                background: 'var(--bg-tertiary)', border: '2px solid var(--border)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '1.5rem'
              }}>📊</div>
              <span style={{fontWeight: '600', textAlign: 'center'}}>Raw Data</span>
              <span style={{fontSize: '0.75rem', color: 'var(--fg-muted)', textAlign: 'center'}}>
                {featureNames.map(f => <code key={f} style={{display: 'block', marginTop: '0.25rem'}}>{f}({timeColumn})</code>)}
              </span>
            </div>
            <span style={{color: '#22d3ee', flexShrink: 0}}><ArrowRight className="w-6 h-6" /></span>
            <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', flex: 1, minWidth: '150px'}}>
              <div style={{
                width: '80px', height: '80px', borderRadius: '50%',
                background: 'rgba(34, 211, 238, 0.1)', border: '2px solid var(--accent-primary)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '1.5rem'
              }}>🔧</div>
              <span style={{fontWeight: '600', textAlign: 'center', color: 'var(--accent-primary)'}}>
                Derivative
              </span>
              <span style={{fontSize: '0.75rem', color: 'var(--fg-muted)', textAlign: 'center'}}>
                {featureNames.map(f => <code key={f} style={{display: 'block', marginTop: '0.25rem'}}>d{f}/dt</code>)}
              </span>
            </div>
            <span style={{color: '#22d3ee', flexShrink: 0}}><ArrowRight className="w-6 h-6" /></span>
            <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', flex: 1, minWidth: '150px'}}>
              <div style={{
                width: '80px', height: '80px', borderRadius: '50%',
                background: 'var(--bg-tertiary)', border: '2px solid var(--border)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '1.5rem'
              }}>📐</div>
              <span style={{fontWeight: '600', textAlign: 'center'}}>Normalize</span>
              <span style={{fontSize: '0.75rem', color: 'var(--fg-muted)', textAlign: 'center'}}>
                (opt.) z-score
              </span>
            </div>
            <span style={{color: '#22d3ee', flexShrink: 0}}><ArrowRight className="w-6 h-6" /></span>
            <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', flex: 1, minWidth: '150px'}}>
              <div style={{
                width: '80px', height: '80px', borderRadius: '50%',
                background: 'rgba(168, 85, 247, 0.1)', border: '2px solid var(--accent-secondary)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '1.5rem'
              }}>📚</div>
              <span style={{fontWeight: '600', textAlign: 'center', color: 'var(--accent-secondary)'}}>
                Library
              </span>
              <span style={{fontSize: '0.75rem', color: 'var(--fg-muted)', textAlign: 'center'}}>
                Θ(x) = [1, x₁, x₂...]
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default PreprocessingPanel