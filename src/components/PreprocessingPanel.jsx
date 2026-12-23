import React, { useRef, useEffect, useState, useMemo } from 'react'
import { Filter, ArrowRight, Info, ChevronDown, ChevronUp } from 'lucide-react'
import * as d3 from 'd3'
import { SINDy, normalizeData } from '../algorithms/sindy'
import MathExpression from './MathExpression'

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

function formatNumber(value) {
  if (!Number.isFinite(value)) return 'N/A'
  return Number(value).toPrecision(5)
}

function formatLatexNumber(value) {
  const formatted = formatNumber(value)
  const scientific = formatted.match(/^(-?\d+(?:\.\d+)?)e([+-]?\d+)$/i)
  return scientific
    ? `${scientific[1]}\\times 10^{${Number(scientific[2])}}`
    : formatted
}

function computeDerivatives(data, featureNames, timeColumn, method) {
  const t = data.map(row => row[timeColumn])
  const X = data.map(row => featureNames.map(feature => row[feature]))
  const model = new SINDy({ derivativeMethod: method })
  const derivativeMatrix = model.computeDerivatives(X, t, method)
  const derivatives = Object.fromEntries(featureNames.map((feature, index) => [
    feature,
    derivativeMatrix.map(row => row[index])
  ]))
  return { t, derivatives }
}

function derivativeSubstitution(method, rowIndex, featureIndex, X, t, derivative) {
  const value = index => formatLatexNumber(X[index][featureIndex])
  const result = formatLatexNumber(derivative)
  const last = X.length - 1

  if (method === 'savgol' && rowIndex >= 2 && rowIndex < last - 1) {
    const steps = Array.from({ length: 4 }, (_, offset) =>
      t[rowIndex - 1 + offset] - t[rowIndex - 2 + offset]
    )
    const step = steps[0]
    const uniform = steps.every(interval =>
      Math.abs(interval - step) <= 1e-8 * Math.max(1, Math.abs(step))
    )
    if (uniform) {
      const terms = [
        `-0.2\\left(${value(rowIndex - 2)}\\right)`,
        `-0.1\\left(${value(rowIndex - 1)}\\right)`,
        `+0.1\\left(${value(rowIndex + 1)}\\right)`,
        `+0.2\\left(${value(rowIndex + 2)}\\right)`
      ]
      return `\\frac{${terms.join(' ')}}{${formatLatexNumber(step)}}=${result}`
    }
  }

  const left = rowIndex === 0 ? 0 : rowIndex - 1
  const right = rowIndex === last ? last : rowIndex + 1
  return `\\frac{${value(right)}-\\left(${value(left)}\\right)}{${formatLatexNumber(t[right])}-${formatLatexNumber(t[left])}}=${result}`
}

function librarySubstitution(term, values) {
  const value = index => formatLatexNumber(values[index])
  if (term === 'constant') return '1'

  const interaction = term.match(/^x(\d+)\*(sin|cos)\(x(\d+)\)$/)
  if (interaction) {
    return `${value(Number(interaction[1]))}\\cdot\\${interaction[2]}\\left(${value(Number(interaction[3]))}\\right)`
  }

  const trigonometric = term.match(/^(sin|cos)\(x(\d+)\)$/)
  if (trigonometric) {
    return `\\${trigonometric[1]}\\left(${value(Number(trigonometric[2]))}\\right)`
  }

  if (/^\d+(,\d+)+$/.test(term)) {
    return term.split(',').map(index => value(Number(index))).join('\\cdot ')
  }

  const linear = term.match(/^x(\d+)$/)
  return linear ? value(Number(linear[1])) : term
}

function libraryTermToLatex(term) {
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

function PreprocessingPanel({ data, results, active, loading, featureNames, timeColumn, config, onConfigChange }) {
  const chartRef = useRef(null)
  const zoomRef = useRef(null)
  const [showNormalized, setShowNormalized] = useState(false)
  const [selectedFeature, setSelectedFeature] = useState(featureNames[0] || null)
  const [walkthroughIndex, setWalkthroughIndex] = useState(2)
  const [showMethods, setShowMethods] = useState(true)
  const [showWhyNormalize, setShowWhyNormalize] = useState(true)
  const [showPipeline, setShowPipeline] = useState(true)
  const derivativeMethod = config?.derivativeMethod || 'savgol'

  const trainingData = useMemo(() => {
    if (!data?.length || !featureNames.length || !timeColumn) return null

    const nTrain = Math.min(data.length, Math.max(6, Math.floor(data.length * 0.70)))
    const nValidation = Math.min(data.length - nTrain, Math.max(3, Math.floor(data.length * 0.15)))
    const nTest = data.length - nTrain - nValidation
    const trainingRows = data.slice(0, nTrain)
    const rawTrainingX = trainingRows.map(row => featureNames.map(feature => row[feature]))
    const normalization = normalizeData(rawTrainingX)
    const normalizeEnabled = config?.normalizeData !== false
    const modelX = normalizeEnabled ? normalization.XNorm : rawTrainingX
    const trainingTimes = trainingRows.map(row => row[timeColumn])
    const model = new SINDy({ ...config, derivativeMethod })
    const derivativeMatrix = model.computeDerivatives(modelX, trainingTimes, derivativeMethod)

    return {
      nTrain,
      nValidation,
      nTest,
      trainingRows,
      rawTrainingX,
      normalization,
      normalizeEnabled,
      modelX,
      trainingTimes,
      derivativeMatrix
    }
  }, [data, featureNames, timeColumn, config, derivativeMethod])

  const walkthrough = useMemo(() => {
    if (!trainingData) return null
    const sampleIndex = Math.min(Math.max(0, walkthroughIndex), trainingData.trainingRows.length - 1)
    const model = new SINDy({ ...config, derivativeMethod })
    const library = model.buildLibrary([trainingData.modelX[sampleIndex]])

    return {
      ...trainingData,
      sampleIndex,
      library
    }
  }, [trainingData, config, derivativeMethod, walkthroughIndex])

  // Initialize selected feature
  useEffect(() => {
    if (featureNames.length > 0 && !featureNames.includes(selectedFeature)) {
      setSelectedFeature(featureNames[0])
    }
  }, [featureNames, selectedFeature])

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

    const rootSvg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('viewBox', `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
      .attr('role', 'img')
      .attr('aria-label', 'Interactive time-series chart. Scroll to zoom and drag to pan.')

    rootSvg.append('defs')
      .append('clipPath')
      .attr('id', 'preprocessing-chart-clip')
      .append('rect')
      .attr('width', width)
      .attr('height', height)

    const svg = rootSvg.append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)
    const plotArea = svg.append('g').attr('clip-path', 'url(#preprocessing-chart-clip)')
    plotArea.append('rect')
      .attr('width', width)
      .attr('height', height)
      .attr('fill', 'transparent')
      .style('pointer-events', 'all')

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

    const gridGroup = plotArea.append('g')
    const xAxisGroup = svg.append('g')
      .attr('transform', `translate(0,${height})`)
    const yAxisGroup = svg.append('g')
    const y2AxisGroup = svg.append('g')
      .attr('transform', `translate(${width},0)`)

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
    let activeX = x
    let activeY1 = y1
    let activeY2 = y2
    const lineOriginal = d3.line()
      .x((d, i) => activeX(t[i]))
      .y(d => activeY1(d))
      .curve(d3.curveMonotoneX)
      .defined(d => isFinite(d))

    const lineDeriv = d3.line()
      .x((d, i) => activeX(t[i]))
      .y(d => activeY2(d))
      .curve(d3.curveMonotoneX)
      .defined(d => isFinite(d))

    const originalPath = plotArea.append('path')
      .datum(yOriginal)
      .attr('fill', 'none').attr('stroke', mainColor).attr('stroke-width', 2)
      .attr('stroke-dasharray', '4,2')

    const derivativePath = plotArea.append('path')
      .datum(yDeriv)
      .attr('fill', 'none').attr('stroke', derivColor).attr('stroke-width', 2.5)

    const drawZoomedChart = transform => {
      activeX = transform.rescaleX(x)
      activeY1 = transform.rescaleY(y1)
      activeY2 = transform.rescaleY(y2)
      xAxisGroup.call(d3.axisBottom(activeX).ticks(8))
        .selectAll('text').attr('fill', 'var(--fg-secondary)').style('font-size', '11px')
      yAxisGroup.call(d3.axisLeft(activeY1).ticks(5))
        .selectAll('text').attr('fill', mainColor).style('font-size', '11px')
      y2AxisGroup.call(d3.axisRight(activeY2).ticks(5))
        .selectAll('text').attr('fill', derivColor).style('font-size', '11px')
      gridGroup.call(d3.axisLeft(activeY1).tickSize(-width).tickFormat(''))
        .selectAll('line').attr('stroke', 'var(--border)').attr('stroke-dasharray', '2,2')
      originalPath.attr('d', lineOriginal)
      derivativePath.attr('d', lineDeriv)
    }

    const zoomBehavior = d3.zoom()
      .scaleExtent([1, 50])
      .extent([[0, 0], [width, height]])
      .translateExtent([[0, 0], [width, height]])
      .on('zoom', event => drawZoomedChart(event.transform))
    plotArea.call(zoomBehavior).style('cursor', 'grab')
    drawZoomedChart(d3.zoomIdentity)
    zoomRef.current = { selection: plotArea, behavior: zoomBehavior }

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

  const resetZoom = () => {
    const zoom = zoomRef.current
    if (zoom) {
      zoom.selection.call(zoom.behavior.transform, d3.zoomIdentity)
    }
  }

  if (!active) return null

  const colors = generateColors(featureNames.length)
  const colorMap = {}
  featureNames.forEach((f, i) => { colorMap[f] = colors[i] })
  const pipelineSteps = walkthrough ? [
    { icon: '📊', title: 'Raw data', detail: `${data.length} sorted rows · ${featureNames.length} state variables` },
    { icon: '✂️', title: 'Chronological split', detail: `Train ${walkthrough.nTrain} · Val ${walkthrough.nValidation} · Test ${walkthrough.nTest}` },
    { icon: '📐', title: 'Train scaling', detail: walkthrough.normalizeEnabled ? 'z-score using training rows only' : 'off · raw state values used' },
    { icon: '🔧', title: 'Derivative + library', detail: `${derivativeMethod} · ${walkthrough.library.termNames.length} candidate terms` }
  ] : []
  const sampleIndex = walkthrough?.sampleIndex ?? 0
  const selectedRawX = walkthrough?.rawTrainingX[sampleIndex] || []
  const selectedModelX = walkthrough?.modelX[sampleIndex] || []
  const selectedDerivative = walkthrough?.derivativeMatrix[sampleIndex] || []
  const libraryRows = walkthrough?.library.termNames.slice(0, 12).map((term, index) => ({
    term,
    substitution: librarySubstitution(walkthrough.library.terms[index], selectedModelX),
    value: walkthrough.library.termValues[index][0]
  })) || []
  const derivativeMethodFormula = derivativeMethod === 'savgol'
    ? String.raw`\dot{z}_i \approx \frac{-0.2z_{i-2}-0.1z_{i-1}+0.1z_{i+1}+0.2z_{i+2}}{\Delta t},\quad\text{uniform interior samples}`
    : derivativeMethod === 'spline'
      ? String.raw`\dot{z}_i \approx \frac{z_{i+1}-z_{i-1}}{t_{i+1}-t_{i-1}},\quad\text{finite-difference fallback}`
      : String.raw`\dot{z}_i \approx \frac{z_{i+1}-z_{i-1}}{t_{i+1}-t_{i-1}}`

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
              onChange={(e) => onConfigChange('derivativeMethod', e.target.value)}
              style={{width: 'auto', minWidth: '200px'}}
            >
              <option value="savgol">Savitzky-Golay (Smooth)</option>
              <option value="finite_diff">Finite Differences</option>
              <option value="spline">Cubic Spline (finite-difference fallback)</option>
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
            Normalize chart display
          </label>
        </div>

        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem'}}>
          <span style={{fontSize: '0.8rem', color: 'var(--fg-muted)'}}>Scroll to zoom · drag to pan both axes</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={resetZoom}>Reset view</button>
        </div>
        <div className="chart-container" style={{height: '350px', position: 'relative', overflow: 'hidden'}}>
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
              <MathExpression
                displayMode
                latex={String.raw`\dot{f}(t_i)\approx\frac{f(t_{i+1})-f(t_{i-1})}{t_{i+1}-t_{i-1}}`}
              />
              <p style={{marginTop: '0.5rem'}}><strong>Pros:</strong> Fast, simple</p>
              <p><strong>Cons:</strong> Amplifies noise, poor at boundaries</p>

              <h4 style={{color: 'var(--fg-primary)', marginTop: '1rem', marginBottom: '0.5rem'}}>Savitzky-Golay Filter</h4>
              <p>Fits local polynomial, computes analytic derivative</p>
              <p style={{marginTop: '0.5rem'}}><strong>Pros:</strong> Smooths noise, preserves peaks</p>
              <p><strong>Cons:</strong> Window size tradeoff, edge effects</p>

              <h4 style={{color: 'var(--fg-primary)', marginTop: '1rem', marginBottom: '0.5rem'}}>Cubic Splines</h4>
              <p>The current implementation falls back to finite differences for this option.</p>
              <p style={{marginTop: '0.5rem'}}><strong>Note:</strong> It does not currently fit a cubic spline.</p>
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
              <p style={{marginTop: '0.5rem'}}>Normalization (z-score):</p>
              <MathExpression displayMode latex={String.raw`z=\frac{x-\mu_{\mathrm{train}}}{\sigma_{\mathrm{train}}}`} />
              <p>Makes all library terms comparable, improves numerical stability of STLSQ.</p>
            </div>
          )}
        </div>
      </div>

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
            {pipelineSteps.map((step, index) => (
              <React.Fragment key={step.title}>
                <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', flex: 1, minWidth: '150px'}}>
                  <div style={{
                    width: '64px', height: '64px', borderRadius: '50%',
                    background: index === 3 ? 'rgba(168, 85, 247, 0.1)' : 'var(--bg-tertiary)',
                    border: `2px solid ${index === 3 ? 'var(--accent-secondary)' : 'var(--border)'}`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '1.4rem'
                  }}>{step.icon}</div>
                  <span style={{fontWeight: '600', textAlign: 'center'}}>{step.title}</span>
                  <span style={{fontSize: '0.75rem', color: 'var(--fg-muted)', textAlign: 'center'}}>{step.detail}</span>
                </div>
                {index < pipelineSteps.length - 1 && (
                  <span style={{color: 'var(--accent-primary)', flexShrink: 0}}><ArrowRight className="w-5 h-5" /></span>
                )}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      {walkthrough && (
        <div className="card" style={{marginTop: '1.5rem'}}>
          <div className="card-header">
            <div className="card-title">Worked example from your data</div>
          </div>
          <p style={{color: 'var(--fg-secondary)', marginBottom: '1rem'}}>
            This uses a row from the training split. {walkthrough.normalizeEnabled
              ? 'Training-only statistics define the z-scores used to select the equation.'
              : 'Raw state values are used because z-score normalization is disabled.'} After selection, the final model is refit on Train + Validation before testing.
          </p>
          <label style={{display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem'}}>
            <span>Training row</span>
            <input
              type="range"
              min="0"
              max={Math.max(0, walkthrough.nTrain - 1)}
              value={sampleIndex}
              onChange={event => setWalkthroughIndex(Number(event.target.value))}
              aria-label="Select training row for math example"
            />
            <code>row {sampleIndex + 1} of {walkthrough.nTrain} · {timeColumn} = {formatNumber(walkthrough.trainingTimes[sampleIndex])}</code>
          </label>

          <div style={{marginBottom: '0.75rem'}}>
            <strong>State transformation:</strong>{' '}
            <MathExpression
              latex={walkthrough.normalizeEnabled
                ? String.raw`z_j=\frac{x_j-\mu_{j,\mathrm{train}}}{\sigma_{j,\mathrm{train}}}`
                : String.raw`z_j=x_j\quad(\text{normalization disabled})`}
            />
          </div>
          <div style={{overflowX: 'auto', marginBottom: '0.75rem'}}>
            <MathExpression latex={derivativeMethodFormula} displayMode />
          </div>
          <div className="table-container" style={{overflowX: 'auto', marginBottom: '1.25rem'}}>
            <table className="table">
              <thead>
                <tr>
                  <th>State variable</th>
                  <th>Raw xⱼ</th>
                  <th>Training μ</th>
                  <th>Training σ</th>
                  <th>Value used by SINDy</th>
                  <th>d(model input)/dt substitution</th>
                </tr>
              </thead>
              <tbody>
                {featureNames.map((feature, featureIndex) => {
                  const rawValue = selectedRawX[featureIndex]
                  const mean = walkthrough.normalization.means[featureIndex]
                  const std = walkthrough.normalization.stds[featureIndex]
                  const modelValue = selectedModelX[featureIndex]
                  const derivative = selectedDerivative[featureIndex]
                  return (
                    <tr key={feature}>
                      <td><code>{feature}</code></td>
                      <td>{formatNumber(rawValue)}</td>
                      <td>{walkthrough.normalizeEnabled ? formatNumber(mean) : '—'}</td>
                      <td>{walkthrough.normalizeEnabled ? formatNumber(std) : '—'}</td>
                      <td>
                        <MathExpression
                          latex={walkthrough.normalizeEnabled
                            ? `z_{${featureIndex + 1}}=\\frac{${formatLatexNumber(rawValue)}-(${formatLatexNumber(mean)})}{${formatLatexNumber(std)}}=${formatLatexNumber(modelValue)}`
                            : `z_{${featureIndex + 1}}=${formatLatexNumber(modelValue)}`}
                        />
                      </td>
                      <td style={{minWidth: '280px', whiteSpace: 'normal'}}>
                        <MathExpression latex={derivativeSubstitution(
                          derivativeMethod,
                          sampleIndex,
                          featureIndex,
                          walkthrough.modelX,
                          walkthrough.trainingTimes,
                          derivative
                        )} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <h4 style={{marginBottom: '0.5rem'}}>Candidate library row Θ(zᵢ)</h4>
          <p style={{color: 'var(--fg-muted)', fontSize: '0.85rem', marginBottom: '0.75rem'}}>
            The feature names x₁, x₂, … refer to these dataset columns:{' '}
            {featureNames.map((feature, index) => (
              <code key={feature} style={{marginRight: '0.5rem'}}>
                x{index + 1}={feature} ({formatNumber(selectedModelX[index])})
              </code>
            ))}
          </p>
          <div className="table-container" style={{overflowX: 'auto'}}>
            <table className="table">
              <thead><tr><th>Library term</th><th>Substitute this row's values</th><th>Result</th></tr></thead>
              <tbody>
                {libraryRows.map(row => (
                  <tr key={row.term}>
                    <td><MathExpression latex={libraryTermToLatex(row.term)} /></td>
                    <td><MathExpression latex={row.substitution} /></td>
                    <td>{formatNumber(row.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {walkthrough.library.termNames.length > libraryRows.length && (
            <p style={{color: 'var(--fg-muted)', fontSize: '0.8rem', marginTop: '0.5rem'}}>
              Showing the first {libraryRows.length} of {walkthrough.library.termNames.length} candidate terms.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export default PreprocessingPanel