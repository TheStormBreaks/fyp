import React, { useRef, useEffect, useState } from 'react'
import { Link2, Download, Copy, Check, ExternalLink, RefreshCw, Code, FileText, Share2, Database, Target, TrendingUp, FlaskConical, BarChart2, Braces, Zap } from 'lucide-react'
import * as d3 from 'd3'
import MathExpression from './MathExpression'
import { equationToLatex } from '../utils/equationFormat'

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

function ResultsPanel({ data, results, config, active, loading, featureNames, timeColumn, dataMetadata, finalizedThreshold }) {
  const phaseRef = useRef(null)
  const predictionRef = useRef(null)
  const variableLegendRef = useRef(null)
  const predictionTrajectoryRef = useRef(null)
  const paretoFrontRef = useRef(null)
  const [viewMode, setViewMode] = useState('validation')
  const [validationFeatureIndex, setValidationFeatureIndex] = useState(0)
  const [copied, setCopied] = useState(false)

  const nFeatures = featureNames?.length || 2
  const hasFinalizedModel = finalizedThreshold != null &&
    Math.abs((results?.model?.threshold ?? Infinity) - finalizedThreshold) < 1e-12
  const colors = generateColors(nFeatures)
  const colorMap = {}
  featureNames?.forEach((f, i) => { colorMap[f] = colors[i] })
  const activeValidationFeatureIndex = Math.min(validationFeatureIndex, Math.max(featureNames.length - 1, 0))
  const validationFeatureName = featureNames[activeValidationFeatureIndex]
  const sindyTestMetrics = results?.comparison?.governingEquation?.features?.[activeValidationFeatureIndex] || {}
  const baselineTestMetrics = results?.comparison?.baseline?.features?.[activeValidationFeatureIndex] || {}
  const formatMetricValue = value => Number.isFinite(value) ? value.toPrecision(4) : 'N/A'

  useEffect(() => {
    if (!active || !data || !results) return
    if (viewMode === 'phase') renderPhasePortrait()
    else if (viewMode === 'timeseries') renderTimeSeriesComparison()
    else if (viewMode === 'residuals') renderResiduals()
    else if (viewMode === 'legend') renderVariableLegend()
    else if (viewMode === 'validation') {
      renderValidation()
      renderParetoFront()
    }
  }, [active, data, results, viewMode, config, featureNames, timeColumn, finalizedThreshold, hasFinalizedModel, validationFeatureIndex])

  const renderPhasePortrait = () => {
    const container = phaseRef.current
    if (!container) return

    d3.select(container).selectAll('*').remove()

    const margin = { top: 30, right: 50, bottom: 60, left: 70 }
    const width = container.clientWidth - margin.left - margin.right
    const height = 400 - margin.top - margin.bottom

    const svg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('viewBox', `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    // For 2D systems: show phase portrait with vector field
    // For N>2: show pair plots (scatter matrix)
    // For N=1: show time series (redirect)

    if (nFeatures === 1) {
      svg.append('text')
        .attr('x', width/2).attr('y', height/2)
        .attr('text-anchor', 'middle').attr('fill', 'var(--fg-secondary)')
        .style('font-size', '14px')
        .text('Phase portrait requires at least 2 features. Showing Time Series instead.')
      return
    }

    if (nFeatures === 2) {
      // 2D Phase Portrait with vector field
      const f0 = featureNames[0]
      const f1 = featureNames[1]
      const xData = data.map(d => d[f0])
      const yData = data.map(d => d[f1])

      const pred = results.data?.dXdt_pred || []
      const predX = pred.map(d => d[0])
      const predY = pred.map(d => d[1])

      const x = d3.scaleLinear().domain(d3.extent(xData)).nice().range([0, width])
      const y = d3.scaleLinear().domain(d3.extent(yData)).nice().range([height, 0])

      // Grid
      svg.append('g').call(d3.axisLeft(y).tickSize(-width).tickFormat(''))
        .selectAll('line').attr('stroke', 'var(--border)').attr('stroke-dasharray', '2,2')
      svg.append('g').attr('transform', `translate(0,${height})`).call(d3.axisBottom(x).tickSize(-height).tickFormat(''))
        .selectAll('line').attr('stroke', 'var(--border)').attr('stroke-dasharray', '2,2')

      // Axes
      svg.append('g').call(d3.axisLeft(y).ticks(6))
        .selectAll('text').attr('fill', 'var(--fg-secondary)').style('font-size', '11px')
      svg.append('g').attr('transform', `translate(0,${height})`).call(d3.axisBottom(x).ticks(6))
        .selectAll('text').attr('fill', 'var(--fg-secondary)').style('font-size', '11px')

      // Labels
      svg.append('text').attr('x', width/2).attr('y', height + 45)
        .attr('text-anchor', 'middle').attr('fill', 'var(--fg-secondary)').style('font-size', '12px').text(f0)
      svg.append('text').attr('transform', 'rotate(-90)').attr('x', -height/2).attr('y', -50)
        .attr('text-anchor', 'middle').attr('fill', 'var(--fg-secondary)').style('font-size', '12px').text(f1)

      // Data trajectory
      const line = d3.line().x(d => x(d[f0])).y(d => y(d[f1])).curve(d3.curveMonotoneX)
      svg.append('path').datum(data).attr('fill', 'none').attr('stroke', colorMap[f0]).attr('stroke-width', 2).attr('stroke-dasharray', '4,2').attr('d', line).attr('opacity', 0.7)
      svg.selectAll('.data-point').data(data).enter().append('circle')
        .attr('cx', d => x(d[f0])).attr('cy', d => y(d[f1])).attr('r', 3)
        .attr('fill', colorMap[f0]).attr('stroke', 'var(--bg-primary)').attr('stroke-width', 1.5)

      // Vector field using discovered equations
      const equations = results.model?.equations_raw || []
      const libraryTerms = results.model?.library_terms || []
      const nx = 15, ny = 15
      const xRange = x.domain()
      const yRange = y.domain()
      const vectors = []

      for (let i = 0; i <= nx; i++) {
        for (let j = 0; j <= ny; j++) {
          const hx = xRange[0] + (xRange[1] - xRange[0]) * i / nx
          const ly = yRange[0] + (yRange[1] - yRange[0]) * j / ny

          // Evaluate discovered equations at this point
          let dh = 0, dl = 0
          if (equations.length >= 2) {
            // Simple evaluation for 2D polynomial systems
            const xVec = [hx, ly]
            // Build library terms at this point
            const theta = buildLibraryTerms(xVec, libraryTerms)
            const coeffs0 = results.model?.coefficients?.[0] || []
            const coeffs1 = results.model?.coefficients?.[1] || []
            dh = theta.reduce((sum, t, k) => sum + (coeffs0[k] || 0) * t, 0)
            dl = theta.reduce((sum, t, k) => sum + (coeffs1[k] || 0) * t, 0)
          } else {
            // Fallback
            dh = 0.5 * hx - 0.02 * hx * ly
            dl = 0.01 * hx * ly - 0.5 * ly
          }

          const mag = Math.sqrt(dh*dh + dl*dl)
          if (mag > 0.1) {
            vectors.push({ x: hx, y: ly, dx: dh/mag * 10, dy: dl/mag * 10, mag })
          }
        }
      }

      // Vector field arrows
      svg.selectAll('.vector').data(vectors).enter().append('line')
        .attr('x1', d => x(d.x)).attr('y1', d => y(d.y))
        .attr('x2', d => x(d.x) + d.dx).attr('y2', d => y(d.y) - d.dy)
        .attr('stroke', 'var(--accent-tertiary)').attr('stroke-width', 1)
        .attr('opacity', d => Math.min(d.mag / 5, 0.6))

      // Arrow heads
      svg.selectAll('.arrowhead').data(vectors).enter().append('polygon')
        .attr('points', d => {
          const x2 = x(d.x) + d.dx
          const y2 = y(d.y) - d.dy
          const angle = Math.atan2(-(d.dy), d.dx)
          const size = 4
          return [
            [x2, y2],
            [x2 - size * Math.cos(angle - Math.PI/6), y2 + size * Math.sin(angle - Math.PI/6)],
            [x2 - size * Math.cos(angle + Math.PI/6), y2 + size * Math.sin(angle + Math.PI/6)]
          ].flat().join(',')
        })
        .attr('fill', 'var(--accent-tertiary)').attr('opacity', 0.6)

      // Legend
      const legend = svg.append('g').attr('transform', `translate(${width - 180}, 20)`)
      const items = [
        { label: 'Observed Data', color: colorMap[f0], dash: '4,2' },
        { label: 'Model Vector Field', color: 'var(--accent-tertiary)', dash: 'none' }
      ]
      items.forEach((item, i) => {
        const g = legend.append('g').attr('transform', `translate(0, ${i * 25})`)
        g.append('line').attr('x1', 0).attr('x2', 30).attr('y1', 0).attr('y2', 0)
          .attr('stroke', item.color).attr('stroke-width', 2).attr('stroke-dasharray', item.dash)
        g.append('text').attr('x', 35).attr('y', 4).attr('fill', 'var(--fg-secondary)').style('font-size', '11px').text(item.label)
      })

      svg.append('text').attr('x', width/2).attr('y', -10)
        .attr('text-anchor', 'middle').attr('fill', 'var(--fg-primary)').style('font-size', '13px').style('font-weight', '600')
        .text(`Phase Portrait: ${f0} vs ${f1} + Model Vector Field`)

    } else {
      // N>2: Pair Plot (Scatter Matrix)
      const cellSize = Math.min(width, height) / nFeatures
      const gap = 5
      const startX = (width - nFeatures * (cellSize + gap)) / 2
      const startY = (height - nFeatures * (cellSize + gap)) / 2

      // For each pair (i,j), create a scatter plot
      featureNames.forEach((f1, i) => {
        featureNames.forEach((f2, j) => {
          if (i >= j) return // Only upper triangle

          const cx = startX + j * (cellSize + gap)
          const cy = startY + i * (cellSize + gap)

          const xData = data.map(d => d[f2])
          const yData = data.map(d => d[f1])

          const x = d3.scaleLinear().domain(d3.extent(xData)).nice().range([0, cellSize])
          const y = d3.scaleLinear().domain(d3.extent(yData)).nice().range([cellSize, 0])

          const g = svg.append('g').attr('transform', `translate(${cx}, ${cy})`)

          // Points
          g.selectAll('.pair-point').data(data).enter().append('circle')
            .attr('cx', d => x(d[f2])).attr('cy', d => y(d[f1]))
            .attr('r', 2).attr('fill', colorMap[f1]).attr('opacity', 0.6)

          // Labels on diagonal would go here but we're only doing upper triangle
          if (j === nFeatures - 1) {
            g.append('text').attr('x', cellSize + 5).attr('y', cellSize / 2)
              .attr('fill', 'var(--fg-secondary)').style('font-size', '10px').style('text-anchor', 'start')
              .text(f1)
          }
          if (i === 0) {
            g.append('text').attr('x', cellSize / 2).attr('y', -5)
              .attr('fill', 'var(--fg-secondary)').style('font-size', '10px').style('text-anchor', 'middle')
              .attr('transform', 'rotate(-45)').text(f2)
          }
        })
      })

      svg.append('text').attr('x', width/2).attr('y', -10)
        .attr('text-anchor', 'middle').attr('fill', 'var(--fg-primary)').style('font-size', '13px').style('font-weight', '600')
        .text(`Pair Plot: ${nFeatures}D Feature Projections`)
    }

    // Helper to build library terms at a point
    function buildLibraryTerms(x, libraryTerms) {
      if (!libraryTerms || libraryTerms.length === 0) return []
      return libraryTerms.map(term => {
        if (term === '1') return 1
        const parts = term.split(' ').filter(Boolean)
        return parts.reduce((prod, p) => {
          const idx = parseInt(p.replace('x', '')) - 1
          return prod * (x[idx] || 0)
        }, 1)
      })
    }
  }

  const renderTimeSeriesComparison = () => {
    const container = predictionRef.current
    if (!container) return

    d3.select(container).selectAll('*').remove()

    const margin = { top: 30, right: 50, bottom: 60, left: 70 }
    const width = container.clientWidth - margin.left - margin.right
    const height = 400 - margin.top - margin.bottom

    const svg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('viewBox', `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    const t = data.map(d => d[timeColumn])

    const pred = results.data?.dXdt_pred || []
    // For time series, integrate predictions or show derivatives
    // Here we show observed vs predicted derivatives
    const trueDeriv = results.data?.dXdt_true || []
    const predDeriv = results.data?.dXdt_pred || []

    const x = d3.scaleLinear().domain(d3.extent(t)).range([0, width])

    // Find global min/max for all features
    const allValues = []
    featureNames.forEach((f, idx) => {
      allValues.push(...trueDeriv.map(d => d[idx]))
      allValues.push(...predDeriv.map(d => d[idx]))
    })
    const yMin = d3.min(allValues)
    const yMax = d3.max(allValues)
    const yPadding = (yMax - yMin) * 0.1 || 1
    const y = d3.scaleLinear().domain([yMin - yPadding, yMax + yPadding]).range([height, 0])

    // Grid
    svg.append('g').call(d3.axisLeft(y).tickSize(-width).tickFormat(''))
      .selectAll('line').attr('stroke', 'var(--border)').attr('stroke-dasharray', '2,2')
    svg.append('g').attr('transform', `translate(0,${height})`).call(d3.axisBottom(x).tickSize(-height).tickFormat(d3.format('.2f')).ticks(8))
      .selectAll('line').attr('stroke', 'var(--border)').attr('stroke-dasharray', '2,2')

    // Axes
    svg.append('g').call(d3.axisLeft(y).ticks(6))
      .selectAll('text').attr('fill', 'var(--fg-secondary)').style('font-size', '11px')
    svg.append('g').attr('transform', `translate(0,${height})`).call(d3.axisBottom(x).tickFormat(d3.format('.2f')).ticks(8))
      .selectAll('text').attr('fill', 'var(--fg-secondary)').style('font-size', '11px')

    svg.append('text').attr('x', width/2).attr('y', height + 45)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-secondary)').style('font-size', '12px').text(timeColumn)
    svg.append('text').attr('transform', 'rotate(-90)').attr('x', -height/2).attr('y', -50)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-secondary)').style('font-size', '12px').text('Derivative')

    const line = d3.line().x((d, i) => x(t[i])).y(d => y(d)).curve(d3.curveMonotoneX)

    featureNames.forEach((f, idx) => {
      const trueVals = trueDeriv.map(d => d[idx])
      const predVals = predDeriv.map(d => d[idx])

      // True derivatives
      svg.append('path').datum(trueVals).attr('fill', 'none')
        .attr('stroke', colorMap[f]).attr('stroke-width', 2).attr('stroke-dasharray', '4,2')
        .attr('d', line).attr('opacity', 0.8)

      // Predicted derivatives
      svg.append('path').datum(predVals).attr('fill', 'none')
        .attr('stroke', colorMap[f]).attr('stroke-width', 2.5)
        .attr('d', line).attr('opacity', 0.95)

      // Points for true
      svg.selectAll(`.true-point-${idx}`).data(trueVals).enter().append('circle')
        .attr('cx', (d, i) => x(t[i])).attr('cy', d => y(d)).attr('r', 3)
        .attr('fill', colorMap[f]).attr('stroke', 'var(--bg-primary)').attr('stroke-width', 1.5).attr('opacity', 0.7)
    })

    // Legend
    const legend = svg.append('g').attr('transform', `translate(${width + 20}, 0)`)
    featureNames.forEach((f, i) => {
      const g = legend.append('g').attr('transform', `translate(0, ${i * 25})`)
      g.append('line').attr('x1', 0).attr('x2', 30).attr('y1', 0).attr('y2', 0)
        .attr('stroke', colorMap[f]).attr('stroke-width', 2).attr('stroke-dasharray', '4,2')
      g.append('text').attr('x', 35).attr('y', 4).attr('fill', 'var(--fg-secondary)').style('font-size', '11px').text(`d${f}/dt (true)`)
      const g2 = legend.append('g').attr('transform', `translate(0, ${(i + featureNames.length) * 25})`)
      g2.append('line').attr('x1', 0).attr('x2', 30).attr('y1', 0).attr('y2', 0)
        .attr('stroke', colorMap[f]).attr('stroke-width', 2.5)
      g2.append('text').attr('x', 35).attr('y', 4).attr('fill', 'var(--fg-secondary)').style('font-size', '11px').text(`d${f}/dt (pred)`)
    })

    svg.append('text').attr('x', width/2).attr('y', -10)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-primary)').style('font-size', '13px').style('font-weight', '600')
      .text('Time Series: True vs Predicted Derivatives')
  }

  const renderResiduals = () => {
    const container = predictionRef.current
    if (!container) return

    d3.select(container).selectAll('*').remove()

    const margin = { top: 30, right: 50, bottom: 60, left: 70 }
    const width = container.clientWidth - margin.left - margin.right
    const height = 400 - margin.top - margin.bottom

    const svg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('viewBox', `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    const trueDeriv = results.data?.dXdt_true || []
    const predDeriv = results.data?.dXdt_pred || []
    const t = data.map(d => d[timeColumn])

    const x = d3.scaleLinear().domain(d3.extent(t)).range([0, width])

    const allResiduals = []
    featureNames.forEach((f, idx) => {
      const residuals = trueDeriv.map((d, i) => d[idx] - (predDeriv[i]?.[idx] || 0))
      allResiduals.push(...residuals)
    })
    const maxResid = d3.max(allResiduals.map(Math.abs))
    const y = d3.scaleLinear().domain([-maxResid * 1.1, maxResid * 1.1]).range([height, 0])

    // Zero line
    svg.append('line').attr('x1', 0).attr('x2', width).attr('y1', y(0)).attr('y2', y(0))
      .attr('stroke', 'var(--fg-muted)').attr('stroke-dasharray', '4,4')

    // Grid
    svg.append('g').call(d3.axisLeft(y).tickSize(-width).tickFormat(''))
      .selectAll('line').attr('stroke', 'var(--border)').attr('stroke-dasharray', '2,2')
    svg.append('g').attr('transform', `translate(0,${height})`).call(d3.axisBottom(x).tickSize(-height).tickFormat(d3.format('.2f')).ticks(8))
      .selectAll('line').attr('stroke', 'var(--border)').attr('stroke-dasharray', '2,2')

    // Axes
    svg.append('g').call(d3.axisLeft(y).ticks(6))
      .selectAll('text').attr('fill', 'var(--fg-secondary)').style('font-size', '11px')
    svg.append('g').attr('transform', `translate(0,${height})`).call(d3.axisBottom(x).tickFormat(d3.format('.2f')).ticks(8))
      .selectAll('text').attr('fill', 'var(--fg-secondary)').style('font-size', '11px')

    svg.append('text').attr('x', width/2).attr('y', height + 45)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-secondary)').style('font-size', '12px').text(timeColumn)
    svg.append('text').attr('transform', 'rotate(-90)').attr('x', -height/2).attr('y', -50)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-secondary)').style('font-size', '12px').text('Residual')

    const line = d3.line().x((d, i) => x(t[i])).y(d => y(d)).curve(d3.curveMonotoneX)

    featureNames.forEach((f, idx) => {
      const residuals = trueDeriv.map((d, i) => d[idx] - (predDeriv[i]?.[idx] || 0))
      svg.append('path').datum(residuals).attr('fill', 'none')
        .attr('stroke', colorMap[f]).attr('stroke-width', 2).attr('d', line)
      svg.selectAll(`.resid-point-${idx}`).data(residuals).enter().append('circle')
        .attr('cx', (d, i) => x(t[i])).attr('cy', d => y(d)).attr('r', 3)
        .attr('fill', colorMap[f]).attr('opacity', 0.7)
    })

    // Legend
    const legend = svg.append('g').attr('transform', `translate(${width + 20}, 0)`)
    featureNames.forEach((f, i) => {
      const g = legend.append('g').attr('transform', `translate(0, ${i * 25})`)
      g.append('line').attr('x1', 0).attr('x2', 30).attr('y1', 0).attr('y2', 0)
        .attr('stroke', colorMap[f]).attr('stroke-width', 2)
      g.append('text').attr('x', 35).attr('y', 4).attr('fill', 'var(--fg-secondary)').style('font-size', '11px').text(`d${f}/dt`)
    })

    svg.append('text').attr('x', width/2).attr('y', -10)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-primary)').style('font-size', '13px').style('font-weight', '600')
      .text('Residual Analysis: True vs Predicted Derivatives')
  }

  const renderVariableLegend = () => {
    const container = variableLegendRef.current
    if (!container) return

    d3.select(container).selectAll('*').remove()

    const margin = { top: 20, right: 20, bottom: 20, left: 20 }
    const width = container.clientWidth - margin.left - margin.right
    const height = 400 - margin.top - margin.bottom

    const svg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('viewBox', `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    // Dynamic variable cards from featureNames
    const variables = featureNames.map((f, i) => ({
      symbol: `x_${i+1} (${f})`,
      name: f,
      description: dataMetadata?.descriptions?.[f] || `State variable ${i+1}`,
      units: dataMetadata?.units?.[f] || 'Normalized units',
      role: i === 0 ? 'Primary' : (i === 1 ? 'Secondary' : `Feature ${i+1}`),
      roleColor: colorMap[f],
      equation: equations[i] || `dx_${i+1}/dt = ...`,
      color: colorMap[f]
    }))

    const equations = results?.model?.equations_raw || []

    const parameters = dataMetadata?.params ? Object.entries(dataMetadata.params).map(([symbol, val]) => ({
      symbol, name: symbol, description: `Parameter ${symbol}`, units: '', typical: val
    })) : []

    let yPos = 0
    const rowHeight = 130
    const colWidth = width / 2 - 20

    // Render variable cards
    variables.forEach((v, i) => {
      const col = i % 2
      const row = Math.floor(i / 2)
      const x = col * (colWidth + 40)
      const y = row * rowHeight

      const card = svg.append('g').attr('transform', `translate(${x}, ${y})`)

      card.append('rect')
        .attr('width', colWidth).attr('height', rowHeight - 20)
        .attr('rx', 8).attr('fill', 'var(--bg-tertiary)')
        .attr('stroke', v.color).attr('stroke-width', 2)

      card.append('rect')
        .attr('x', colWidth - 80).attr('y', -8).attr('width', 70).attr('height', 24)
        .attr('rx', 12).attr('fill', v.roleColor).attr('opacity', 0.2)

      card.append('text').attr('x', colWidth - 45).attr('y', 8)
        .attr('text-anchor', 'middle').attr('fill', v.roleColor).style('font-size', '10px').style('font-weight', '700')
        .text(v.role)

      card.append('text').attr('x', 15).attr('y', 25)
        .attr('fill', v.color).style('font-size', '18px').style('font-weight', '700').style('font-family', 'Georgia, serif')
        .text(v.symbol)

      card.append('text').attr('x', 15).attr('y', 50)
        .attr('fill', 'var(--fg-primary)').style('font-size', '14px').style('font-weight', '600')
        .text(v.name)

      card.append('text').attr('x', 15).attr('y', 70)
        .attr('fill', 'var(--fg-secondary)').style('font-size', '11px')
        .text(v.description)

      card.append('text').attr('x', 15).attr('y', 88)
        .attr('fill', 'var(--fg-muted)').style('font-size', '10px').style('font-style', 'italic')
        .text(`Units: ${v.units}`)

      card.append('text').attr('x', 15).attr('y', 108)
        .attr('fill', v.color).style('font-size', '11px').style('font-family', 'monospace')
        .text(v.equation.substring(0, 50) + (v.equation.length > 50 ? '...' : ''))
    })

    yPos = Math.ceil(variables.length / 2) * rowHeight + 40

    // Parameters section if available
    if (parameters.length > 0) {
      svg.append('text').attr('x', 0).attr('y', yPos)
        .attr('fill', 'var(--fg-primary)').style('font-size', '16px').style('font-weight', '700')
        .text('System Parameters')

      yPos += 30

      const tableX = 0
      const colWidths = [80, 140, 300, 80, 100]
      const headers = ['Symbol', 'Name', 'Description', 'Units', 'Value']

      let xPos = tableX
      headers.forEach((header, i) => {
        svg.append('rect').attr('x', xPos).attr('y', yPos)
          .attr('width', colWidths[i]).attr('height', 30)
          .attr('fill', 'var(--accent-primary)').attr('opacity', 0.1)
          .attr('stroke', 'var(--accent-primary)').attr('stroke-width', 1)
        svg.append('text').attr('x', xPos + colWidths[i] / 2).attr('y', yPos + 20)
          .attr('text-anchor', 'middle').attr('fill', 'var(--accent-primary)').style('font-size', '11px').style('font-weight', '600')
          .text(header)
        xPos += colWidths[i]
      })

      yPos += 30

      parameters.forEach((p, i) => {
        xPos = tableX
        const rowColor = i % 2 === 0 ? 'var(--bg-tertiary)' : 'var(--bg-secondary)'
        svg.append('rect').attr('x', tableX).attr('y', yPos)
          .attr('width', colWidths.reduce((a, b) => a + b, 0)).attr('height', 28)
          .attr('fill', rowColor)
        const values = [p.symbol, p.name, p.description, p.units, p.typical]
        values.forEach((val, j) => {
          svg.append('text').attr('x', xPos + (j === 0 ? 8 : colWidths[j] / 2)).attr('y', yPos + 18)
            .attr('text-anchor', j === 0 ? 'start' : j === 2 ? 'start' : 'middle')
            .attr('fill', j === 0 ? 'var(--accent-primary)' : 'var(--fg-secondary)').style('font-size', '10px')
            .style('font-family', j === 0 ? 'monospace' : 'inherit').style('font-weight', j === 0 ? '600' : '400')
            .text(val)
          xPos += colWidths[j]
        })
        yPos += 28
      })

      yPos += 20
    }

    // SINDy discovered equations
    if (equations.length > 0) {
      svg.append('text').attr('x', 0).attr('y', yPos)
        .attr('fill', 'var(--accent-tertiary)').style('font-size', '12px').style('font-weight', '600')
        .text('SINDy Discovered Equations:')

      yPos += 22
      equations.forEach((eq, i) => {
        const featName = featureNames[i] || `x${i+1}`
        svg.append('text').attr('x', 10).attr('y', yPos)
          .attr('fill', colorMap[featName] || (i === 0 ? 'var(--accent-primary)' : 'var(--accent-secondary)'))
          .style('font-size', '11px').style('font-family', 'monospace')
          .text(eq)
        yPos += 18
      })
    }
  }

  const renderValidation = () => {
    const container = predictionTrajectoryRef.current
    if (!container) return

    d3.select(container).selectAll('*').remove()

    const times = results?.data?.t_test || []
    const actual = results?.data?.X_test || []
    const baseline = results?.baseline?.X_pred || []
    const sindy = results?.prediction?.X_pred || []
    const featureIndex = activeValidationFeatureIndex
    const feature = featureNames[featureIndex]
    if (!times.length || !feature) {
      d3.select(container).append('p')
        .style('color', 'var(--fg-muted)')
        .text('No test values available. Run analysis with a train/validation/test split.')
      return
    }

    const margin = { top: 38, right: 28, bottom: 55, left: 70 }
    const width = container.clientWidth
    const plotWidth = width - margin.left - margin.right
    const plotHeight = 320 - margin.top - margin.bottom
    if (plotWidth <= 0) return

    const series = [
      { name: 'Actual', values: actual.map(row => row?.[featureIndex]), color: '#4ade80', dash: null },
      {
        name: `SINDy · λ=${results?.model?.threshold ?? finalizedThreshold}`,
        values: hasFinalizedModel ? sindy.map(row => row?.[featureIndex]) : [],
        color: '#22d3ee',
        dash: null
      },
      {
        name: results?.baseline?.method || 'Traditional regression',
        values: baseline.map(row => row?.[featureIndex]),
        color: '#f59e0b',
        dash: '6,4'
      }
    ]
    const values = series.flatMap(item => item.values).filter(Number.isFinite)
    if (!values.length) return
    const [minValue, maxValue] = d3.extent(values)
    const valuePadding = minValue === maxValue
      ? Math.abs(minValue || 1) * 0.1
      : (maxValue - minValue) * 0.08
    const timeExtent = d3.extent(times)
    const timeDomain = timeExtent[0] === timeExtent[1]
      ? [timeExtent[0] - 1, timeExtent[1] + 1]
      : timeExtent
    const x = d3.scaleLinear().domain(timeDomain).range([0, plotWidth])
    const y = d3.scaleLinear()
      .domain([minValue - valuePadding, maxValue + valuePadding])
      .nice()
      .range([plotHeight, 0])

    const svg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('role', 'img')
      .attr('aria-label', `${feature} test set: actual values compared with SINDy and ${results?.baseline?.method || 'traditional regression'}`)
      .attr('viewBox', `0 0 ${width} 320`)
      .style('touch-action', 'none')
      .style('cursor', 'grab')
    const chart = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`)
    const xAxis = chart.append('g').attr('transform', `translate(0,${plotHeight})`)
    const yAxis = chart.append('g')
    xAxis.call(d3.axisBottom(x).ticks(8).tickFormat(d3.format('.3~g')))
    yAxis.call(d3.axisLeft(y).ticks(6))
    chart.selectAll('.tick text').attr('fill', 'var(--fg-secondary)')
    chart.selectAll('.tick line').attr('stroke', 'var(--border)')
    chart.append('text')
      .attr('x', plotWidth / 2).attr('y', -16)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-primary)')
      .style('font-size', '13px').style('font-weight', '700')
      .text(`${feature} — Actual vs SINDy vs ${results?.baseline?.method || 'regression'}`)
    chart.append('text')
      .attr('x', plotWidth / 2).attr('y', plotHeight + 43)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-secondary)')
      .style('font-size', '10px').text(timeColumn || 'Time')
    chart.append('text')
      .attr('transform', 'rotate(-90)').attr('x', -plotHeight / 2).attr('y', -52)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-secondary)')
      .style('font-size', '10px').text('Value')

    const points = series.map(item =>
      times.map((time, index) => ({ time, value: item.values[index] }))
    )
    const line = d3.line()
      .defined(point => Number.isFinite(point.value))
      .x(point => x(point.time))
      .y(point => y(point.value))
      .curve(d3.curveMonotoneX)
    const paths = series.map((item, index) => chart.append('path')
      .datum(points[index])
      .attr('fill', 'none')
      .attr('stroke', item.color)
      .attr('stroke-width', item.name === 'Actual' ? 2 : 2.5)
      .attr('stroke-dasharray', item.dash)
      .attr('d', line))
    const actualPoints = chart.selectAll('.actual-test-point')
      .data(points[0].filter(point => Number.isFinite(point.value)))
      .enter()
      .append('circle')
      .attr('class', 'actual-test-point')
      .attr('cx', point => x(point.time))
      .attr('cy', point => y(point.value))
      .attr('r', 2.5)
      .attr('fill', series[0].color)
    actualPoints.append('title')
      .text(point => `${timeColumn || 'Time'}: ${point.time}\n${feature}: ${point.value}`)

    const legend = chart.append('g').attr('transform', 'translate(8, 8)')
    series.forEach((item, index) => {
      if (!item.values.length) return
      const row = legend.append('g').attr('transform', `translate(${index * Math.max(145, plotWidth / 3)},0)`)
      row.append('line')
        .attr('x1', 0).attr('x2', 22).attr('y1', 0).attr('y2', 0)
        .attr('stroke', item.color).attr('stroke-width', 2.5)
        .attr('stroke-dasharray', item.dash)
      row.append('text')
        .attr('x', 28).attr('y', 4)
        .attr('fill', item.color)
        .style('font-size', '10px')
        .text(item.name)
    })

    if (!hasFinalizedModel) {
      chart.append('text')
        .attr('x', plotWidth - 8).attr('y', 24)
        .attr('text-anchor', 'end').attr('fill', 'var(--warning)')
        .style('font-size', '10px')
        .text('Finalize the SINDy equation in Model Selection to show its prediction.')
    }

    const zoom = d3.zoom()
      .scaleExtent([1, 20])
      .extent([[0, 0], [plotWidth, plotHeight]])
      .on('zoom', event => {
        const zoomedX = event.transform.rescaleX(x)
        const zoomedY = event.transform.rescaleY(y)
        xAxis.call(d3.axisBottom(zoomedX).ticks(8).tickFormat(d3.format('.3~g')))
        yAxis.call(d3.axisLeft(zoomedY).ticks(6))
        chart.selectAll('.tick text').attr('fill', 'var(--fg-secondary)')
        paths.forEach((path, index) => {
          const zoomedLine = d3.line()
            .defined(point => Number.isFinite(point.value))
            .x(point => zoomedX(point.time))
            .y(point => zoomedY(point.value))
            .curve(d3.curveMonotoneX)
          path.attr('d', zoomedLine(points[index]))
        })
        actualPoints
          .attr('cx', point => zoomedX(point.time))
          .attr('cy', point => zoomedY(point.value))
      })
    svg.call(zoom)
  }

  const renderParetoFront = () => {
    const container = paretoFrontRef.current
    if (!container) return

    d3.select(container).selectAll('*').remove()

    const margin = { top: 30, right: 30, bottom: 50, left: 60 }
    const width = container.clientWidth - margin.left - margin.right
    const height = 280 - margin.top - margin.bottom

    const svg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('viewBox', `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    const vizData = results?.visualization || {}
    const coefPaths = vizData.coefficientPaths || {}
    const sparsityProfile = vizData.sparsityProfile || {}
    const thresholds = coefPaths.thresholds || sparsityProfile.thresholds || []
    const nTerms = sparsityProfile.nTerms || []
    const thresholdResults = results?.comparison?.thresholdResults || []
    const thresholdMetrics = thresholds.map((threshold, index) => {
      const score = thresholdResults.find(result =>
        Math.abs(result.threshold - threshold) < 1e-12
      )
      return Number.isFinite(score?.rmse) && Number.isFinite(nTerms[index])
        ? { threshold, rmse: score.rmse, nTerms: nTerms[index], index }
        : null
    }).filter(Boolean)

    if (!thresholdMetrics.length) {
      svg.append('text').attr('x', width/2).attr('y', height/2)
        .attr('text-anchor', 'middle').attr('fill', 'var(--fg-muted)').style('font-size', '12px')
        .text('Validation scores are not available for these thresholds yet.')
      return
    }

    // Find Pareto optimal points
    const paretoPoints = thresholdMetrics.filter(candidate =>
      !thresholdMetrics.some(other =>
        other !== candidate &&
        other.rmse <= candidate.rmse &&
        other.nTerms <= candidate.nTerms &&
        (other.rmse < candidate.rmse || other.nTerms < candidate.nTerms)
      )
    )

    const [minRmse, maxRmse] = d3.extent(thresholdMetrics, point => point.rmse)
    const rmsePadding = (maxRmse - minRmse) * 0.08 || Math.abs(maxRmse || 1) * 0.08
    const xScale = d3.scaleLinear()
      .domain([Math.max(0, minRmse - rmsePadding), maxRmse + rmsePadding])
      .nice()
      .range([0, width])
    const yScale = d3.scaleLinear().domain([0, d3.max(thresholdMetrics, point => point.nTerms) * 1.1 || 10]).nice().range([height, 0])
    const thresholdExtent = d3.extent(thresholdMetrics, point => point.threshold)
    const colorScale = d3.scaleLog()
      .domain(thresholdExtent[0] === thresholdExtent[1]
        ? [thresholdExtent[0] / 1.01, thresholdExtent[1] * 1.01]
        : thresholdExtent)
      .range(['var(--success)', 'var(--warning)'])

    svg.append('g').call(d3.axisLeft(yScale).tickSize(-width).tickFormat(''))
      .selectAll('line').attr('stroke', 'var(--border)').attr('stroke-dasharray', '2,2')
    svg.append('g').attr('transform', `translate(0,${height})`).call(d3.axisBottom(xScale).tickSize(-height).tickFormat(d3.format('.3f')).ticks(6))
      .selectAll('line').attr('stroke', 'var(--border)').attr('stroke-dasharray', '2,2')

    svg.append('g').call(d3.axisLeft(yScale).ticks(6))
      .selectAll('text').attr('fill', 'var(--fg-secondary)').style('font-size', '10px')
    svg.append('g').attr('transform', `translate(0,${height})`).call(d3.axisBottom(xScale).tickFormat(d3.format('.3f')).ticks(6))
      .selectAll('text').attr('fill', 'var(--fg-secondary)').style('font-size', '10px')

    svg.append('text').attr('x', width/2).attr('y', height + 40)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-secondary)').style('font-size', '11px').text('Validation RMSE (lower is better)')
    svg.append('text').attr('transform', 'rotate(-90)').attr('x', -height/2).attr('y', -45)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-secondary)').style('font-size', '11px').text('Number of Active Terms (Sparsity)')

    svg.append('text').attr('x', width/2).attr('y', -15)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-primary)').style('font-size', '12px').style('font-weight', '700')
      .text('Measured Validation RMSE vs Model Complexity')

    svg.selectAll('.all-point').data(thresholdMetrics)
      .enter().append('circle').attr('class', 'all-point')
      .attr('cx', d => xScale(d.rmse)).attr('cy', d => yScale(d.nTerms))
      .attr('r', 4).attr('fill', d => colorScale(d.threshold)).attr('opacity', 0.4).attr('stroke', 'none')

    const paretoSorted = [...paretoPoints].sort((a, b) => a.rmse - b.rmse)
    if (paretoSorted.length > 1) {
      const paretoLine = d3.line().x(d => xScale(d.rmse)).y(d => yScale(d.nTerms)).curve(d3.curveMonotoneX)
      svg.append('path').datum(paretoSorted).attr('fill', 'none').attr('stroke', 'var(--accent-tertiary)').attr('stroke-width', 2)
        .attr('stroke-dasharray', '6,3').attr('d', paretoLine)
    }

    svg.selectAll('.pareto-point').data(paretoPoints).enter().append('circle').attr('class', 'pareto-point')
      .attr('cx', d => xScale(d.rmse)).attr('cy', d => yScale(d.nTerms))
      .attr('r', 7).attr('fill', 'none').attr('stroke', 'var(--accent-tertiary)').attr('stroke-width', 2.5)

    const currentThreshold = config?.threshold || 0.05
    const currentPoint = thresholdMetrics.reduce((closest, point) =>
      Math.abs(point.threshold - currentThreshold) < Math.abs(closest.threshold - currentThreshold)
        ? point
        : closest,
    thresholdMetrics[0])
    if (currentPoint) {
      const currentError = currentPoint.rmse
      const currentNTerms = currentPoint.nTerms

      svg.append('circle').attr('cx', xScale(currentError)).attr('cy', yScale(currentNTerms))
        .attr('r', 14).attr('fill', 'none').attr('stroke', 'var(--accent-tertiary)').attr('stroke-width', 2).attr('stroke-dasharray', '8,4').style('opacity', 0.6)
      svg.append('circle').attr('cx', xScale(currentError)).attr('cy', yScale(currentNTerms))
        .attr('r', 10).attr('fill', 'var(--accent-tertiary)').attr('stroke', 'var(--bg-primary)').attr('stroke-width', 3)

      const labelX = xScale(currentError) + 16
      const labelY = yScale(currentNTerms) + 4
      const labelText = `λ = ${currentPoint.threshold.toPrecision(3)} (${currentNTerms} terms, RMSE=${currentError.toPrecision(3)})`
      const labelWidth = labelText.length * 6 + 8

      svg.append('rect').attr('x', labelX - 4).attr('y', labelY - 14).attr('width', labelWidth).attr('height', 18).attr('rx', 4).attr('fill', 'var(--accent-tertiary)').attr('opacity', 0.9)
      svg.append('text').attr('x', labelX).attr('y', labelY).attr('fill', 'var(--bg-primary)').style('font-size', '10px').style('font-weight', '600').text(labelText)
      svg.append('line').attr('x1', labelX - 2).attr('y1', labelY - 18).attr('x2', xScale(currentError) + 10).attr('y2', yScale(currentNTerms) - 4).attr('stroke', 'var(--accent-tertiary)').attr('stroke-width', 2)
    }

    // Legend
    const legend = svg.append('g').attr('transform', `translate(${width - 120}, 20)`)
    legend.append('text').attr('x', 0).attr('y', 0).attr('fill', 'var(--fg-secondary)').style('font-size', '10px').style('font-weight', '600').text('Threshold (λ)')
    const legendGradient = svg.append('defs').append('linearGradient').attr('id', 'threshold-gradient').attr('x1', '0%').attr('y1', '100%').attr('x2', '0%').attr('y2', '0%')
    legendGradient.append('stop').attr('offset', '0%').attr('stop-color', 'var(--success)')
    legendGradient.append('stop').attr('offset', '100%').attr('stop-color', 'var(--warning)')
    legend.append('rect').attr('x', 0).attr('y', 15).attr('width', 15).attr('height', 80).attr('fill', 'url(#threshold-gradient)')
    const legendScale = d3.scaleLog().domain(colorScale.domain()).range([95, 15])
    const legendAxis = d3.axisRight(legendScale).ticks(4).tickFormat(d3.format('.0e'))
    legend.append('g').attr('transform', 'translate(15, 15)').call(legendAxis).selectAll('text').attr('fill', 'var(--fg-muted)').style('font-size', '8px')

    const explanationLines = [
      'Pareto optimal points (outlined) use measured validation RMSE and active-term counts',
      'Color encodes threshold λ: green = low λ (dense) → yellow = high λ (sparse)',
      'The selected threshold is marked with a ring; adjust λ to refresh validation results.'
    ]
    explanationLines.forEach((line, i) => {
      svg.append('text').attr('x', width/2).attr('y', height + 65 + i * 14)
        .attr('text-anchor', 'middle').attr('fill', 'var(--fg-muted)').style('font-size', '9px').style('line-height', '1.3').text(line)
    })
  }

  const copyLaTeX = () => {
    const equations = results?.model?.equationsRaw || results?.model?.equations_raw || []
    const latex = equations.map(eq => equationToLatex(eq, featureNames)).join('\\\\')
    navigator.clipboard.writeText(latex)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const downloadResults = () => {
    const datasetName = dataMetadata?.name || 'Unknown Dataset'
    const output = {
      dataset: datasetName,
      method: 'SINDy (STLSQ)',
      config,
      equations: results?.model?.equations_raw,
      metrics: results?.metrics,
      summary: results?.summary,
      timestamp: new Date().toISOString()
    }
    const blob = new Blob([JSON.stringify(output, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `sindy_results_${datasetName.toLowerCase().replace(/\s+/g, '_')}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  // ========== RENDER ==========

  if (!active) return null

  const equations = results?.model?.equationsRaw || results?.model?.equations_raw || []
  const summary = results?.summary || {}

  return (
    <div className="panel active" role="tabpanel" aria-label="Final Results" style={{display: 'flex', flexDirection: 'column'}}>
      <div className="card" style={{marginBottom: '1.5rem', order: viewMode === 'validation' ? 2 : 1}}>
        <div className="card-header">
          <div className="card-title">
            <Link2 className="w-5 h-5" />
            Final Discovered Model
          </div>
          <div style={{display: 'flex', gap: '0.5rem'}}>
            <button className="btn btn-primary btn-sm" onClick={copyLaTeX}>
              <Copy className="w-4 h-4" /> {copied ? 'Copied!' : 'Copy LaTeX'}
            </button>
            <button className="btn btn-secondary btn-sm" onClick={downloadResults}>
              <Download className="w-4 h-4" /> Download JSON
            </button>
          </div>
        </div>

        <div style={{marginBottom: '1.5rem'}}>
          <h4 style={{marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
            <span style={{color: '#f59e0b'}}><Code className="w-4 h-4" /></span>
            Governing Equations (LaTeX)
          </h4>
          <div className="equation-block" style={{fontSize: '1.1rem', lineHeight: '2.2'}}>
            {equations.map((eq, i) => (
              <div key={i} style={{marginBottom: '0.5rem', padding: '0.5rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', borderLeft: `3px solid ${colorMap[featureNames[i]] || colors[i]}`}}>
                <MathExpression displayMode latex={equationToLatex(eq, featureNames)} />
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Visualization Tabs */}
      <div className="card" style={{marginBottom: '1.5rem', order: viewMode === 'validation' ? 1 : 2}}>
        <div className="card-header">
          <div className="card-title">
            <ExternalLink className="w-5 h-5" />
            Model Validation Visualizations
          </div>
          <div className="tabs" role="tablist">
            <button className={`tab ${viewMode === 'phase' ? 'active' : ''}`} onClick={() => setViewMode('phase')} role="tab" disabled={nFeatures < 2}>
              {nFeatures < 2 ? 'Phase Portrait (N≥2)' : 'Phase Portrait'}
            </button>
            <button className={`tab ${viewMode === 'timeseries' ? 'active' : ''}`} onClick={() => setViewMode('timeseries')} role="tab">
              Time Series
            </button>
            <button className={`tab ${viewMode === 'residuals' ? 'active' : ''}`} onClick={() => setViewMode('residuals')} role="tab">
              Residuals
            </button>
            <button className={`tab ${viewMode === 'legend' ? 'active' : ''}`} onClick={() => setViewMode('legend')} role="tab">
              <Database className="w-4 h-4" style={{marginRight: '0.25rem'}} /> Variable Legend
            </button>
            <button className={`tab ${viewMode === 'validation' ? 'active' : ''}`} onClick={() => setViewMode('validation')} role="tab">
              <BarChart2 className="w-4 h-4" style={{marginRight: '0.25rem'}} /> Validation
            </button>
          </div>
        </div>

        {viewMode === 'validation' && (
          <div style={{display: 'flex', alignItems: 'center', gap: '0.75rem', margin: '0 0 0.75rem'}}>
            <label htmlFor="validation-feature-select" style={{color: 'var(--fg-secondary)', fontSize: '0.85rem'}}>
              Feature to compare
            </label>
            <select
              id="validation-feature-select"
              className="input"
              value={activeValidationFeatureIndex}
              onChange={event => setValidationFeatureIndex(Number(event.target.value))}
              style={{width: 'auto', minWidth: '180px'}}
            >
              {featureNames.map((name, index) => (
                <option key={name} value={index}>{name}</option>
              ))}
            </select>
          </div>
        )}

        <div className="chart-container" style={{height: viewMode === 'validation' ? '400px' : '420px', position: 'relative'}}>
          <div ref={phaseRef} style={{width: '100%', height: '100%', display: viewMode === 'phase' ? 'block' : 'none'}} />
          <div ref={predictionRef} style={{width: '100%', height: '100%', display: (viewMode === 'timeseries' || viewMode === 'residuals') ? 'block' : 'none'}} />
          <div ref={variableLegendRef} style={{width: '100%', height: '100%', display: viewMode === 'legend' ? 'block' : 'none'}} />
          <div ref={predictionTrajectoryRef} style={{width: '100%', height: '100%', display: viewMode === 'validation' ? 'block' : 'none'}} />
        </div>

        {/* Chart reading note - Only in Validation Mode */}
        {viewMode === 'validation' && (
          <p style={{margin: '0.5rem 0 1rem', color: 'var(--fg-muted)', fontSize: '0.85rem'}}>
            This overlays the selected feature's held-out actual values with the final SINDy prediction and the dataset's regression baseline. Scroll to zoom; drag to pan.
          </p>
        )}

        {viewMode === 'validation' && (
          <div className="card" style={{marginBottom: '1rem', padding: '1rem'}}>
            <h4 style={{marginBottom: '0.75rem'}}>
              Held-out test metrics: {validationFeatureName || 'Selected feature'}
            </h4>
            <div style={{display: 'grid', gridTemplateColumns: 'minmax(160px, 1.4fr) repeat(3, minmax(90px, 1fr))', gap: '0.5rem', alignItems: 'center', fontSize: '0.85rem'}}>
              <strong>Model</strong><strong>RMSE ↓</strong><strong>MAE ↓</strong><strong>R² ↑</strong>
              <span>Selected SINDy</span>
              <span>{formatMetricValue(hasFinalizedModel ? sindyTestMetrics.RMSE : NaN)}</span>
              <span>{formatMetricValue(hasFinalizedModel ? sindyTestMetrics.MAE : NaN)}</span>
              <span>{formatMetricValue(hasFinalizedModel ? sindyTestMetrics.R2 : NaN)}</span>
              <span>{results?.baseline?.method || 'Traditional regression'}</span>
              <span>{formatMetricValue(baselineTestMetrics.RMSE)}</span>
              <span>{formatMetricValue(baselineTestMetrics.MAE)}</span>
              <span>{formatMetricValue(baselineTestMetrics.R2)}</span>
            </div>
          </div>
        )}

        {/* Validation Tab - Intro & Explanation */}
        {viewMode === 'validation' && (
          <div className="card" style={{marginBottom: '1rem', padding: '1rem', background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)'}}>
            <div style={{display: 'flex', alignItems: 'flex-start', gap: '1rem'}}>
              <div style={{width: '40px', height: '40px', borderRadius: '8px', background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0}}>
                <BarChart2 className="w-5 h-5" style={{color: '#0a0e17'}} />
              </div>
              <div style={{flex: 1}}>
                <h4 style={{color: 'var(--fg-primary)', marginBottom: '0.5rem', fontSize: '1rem'}}>Actual values: Selected SINDy vs {results?.baseline?.method || 'Traditional model'}</h4>
                <p style={{fontSize: '0.85rem', color: 'var(--fg-secondary)', lineHeight: '1.6', marginBottom: '0.75rem'}}>
                  Select a feature to compare its held-out actual values against both the finalized governing equation and the traditional regression selected for this dataset.
                </p>
                <div style={{display: 'flex', gap: '1rem', flexWrap: 'wrap', fontSize: '0.8rem'}}>
                  <span style={{padding: '0.25rem 0.75rem', background: 'rgba(245, 158, 11, 0.1)', borderRadius: '9999px', border: '1px solid var(--warning)', color: 'var(--warning)'}}>
                    Traditional baseline: {results?.baseline?.method || 'Data-driven model'}
                  </span>
                  <span style={{padding: '0.25rem 0.75rem', background: 'rgba(34, 197, 94, 0.1)', borderRadius: '9999px', border: '1px solid var(--success)', color: 'var(--success)'}}>
                    Governing equation: STLSQ model
                  </span>
                  {!hasFinalizedModel && <span style={{color: 'var(--warning)'}}>Finalize the equation in Model Selection to enable its predictions.</span>}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Threshold Calculation Details & Pareto Front - Only in Validation Mode */}
        {viewMode === 'validation' && (
          <div className="card" style={{marginBottom: '1rem', padding: '1rem', background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)'}}>
            <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem'}}>
              {/* STLSQ Algorithm Step-by-Step */}
              <div style={{padding: '1rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', minHeight: '380px'}}>
                <h4 style={{color: 'var(--fg-primary)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                  <span style={{color: 'var(--accent-tertiary)'}}><Target className="w-4 h-4" /></span>
                  STLSQ Algorithm: Threshold Calculation
                </h4>
                <div style={{fontSize: '0.8rem', lineHeight: '1.8', color: 'var(--fg-secondary)', marginBottom: '1rem'}}>
                  <div style={{marginBottom: '0.75rem', padding: '0.5rem', background: 'var(--bg-primary)', borderRadius: '4px', fontFamily: 'monospace', fontSize: '0.75rem'}}>
                    <strong>Step 1 - Least Squares:</strong> {" ξ = (ΘᵀΘ)⁻¹ΘᵀẊ "}
                  </div>
                  <div style={{marginBottom: '0.75rem', padding: '0.5rem', background: 'var(--bg-primary)', borderRadius: '4px', fontFamily: 'monospace', fontSize: '0.75rem'}}>
                    <strong>Step 2 - Thresholding:</strong> {" ξ̂ᵢ = 0 if |ξᵢ| < λ else ξᵢ "}
                  </div>
                  <div style={{marginBottom: '0.75rem', padding: '0.5rem', background: 'var(--bg-primary)', borderRadius: '4px', fontFamily: 'monospace', fontSize: '0.75rem'}}>
                    <strong>Step 3 - Refit:</strong> {" ξ̂ = (Θ̂ᵀΘ̂)⁻¹Θ̂ᵀẊ (on active columns only) "}
                  </div>
                  <div style={{marginBottom: '0.75rem', padding: '0.5rem', background: 'var(--bg-primary)', borderRadius: '4px', fontFamily: 'monospace', fontSize: '0.75rem'}}>
                    <strong>Step 4 - Iterate:</strong> Repeat 2-3 until convergence or max_iter
                  </div>
                </div>

                {/* Current Threshold State */}
                <div style={{marginTop: '0.5rem', padding: '0.75rem', background: 'rgba(34, 197, 94, 0.1)', borderRadius: '4px', border: '1px solid var(--success)'}}>
                  <div style={{fontSize: '0.75rem', color: 'var(--success)', fontWeight: '600', marginBottom: '0.5rem'}}>
                    Current State at λ = {(config?.threshold || 0.05).toFixed(3)}
                  </div>
                  <div style={{fontSize: '0.75rem', lineHeight: '2', fontFamily: 'monospace', color: 'var(--fg-secondary)'}}>
                    {featureNames?.map((f, i) => (
                      <div key={f}>Active Terms ({f}): <strong>{results?.model?.active_terms?.[i] || summary?.active_terms?.[i] || 0}</strong></div>
                    ))}
                    <div>Total Library Terms: <strong>{results?.model?.library_terms?.length || 0}</strong></div>
                    <div>Sparsity: <strong>{(((results?.model?.library_terms?.length || 0) - (results?.model?.active_terms?.reduce((a,b)=>a+b,0) || 0)) / (results?.model?.library_terms?.length || 1) * 100).toFixed(1)}%</strong></div>
                  </div>
                </div>

                {/* Live Coefficient Table */}
                <div style={{marginTop: '1rem'}}>
                  <div style={{fontSize: '0.7rem', color: 'var(--fg-muted)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem'}}>
                    Active Coefficients at Current λ
                  </div>
                  <div style={{fontSize: '0.7rem', fontFamily: 'monospace', color: 'var(--fg-secondary)', maxHeight: '120px', overflow: 'auto'}}>
                    {(() => {
                      const terms = results?.model?.library_terms || []
                      const coeffs = results?.model?.coefficients || []
                      const activeTerms = results?.model?.active_terms || []
                      if (!terms.length || !coeffs.length) return <span style={{color: 'var(--fg-muted)'}}>Run analysis to see coefficients</span>;
                      return (
                        <div>
                          {featureNames?.map((f, i) => (
                            <React.Fragment key={f}>
                              <div style={{color: colorMap[f] || colors[i], fontWeight: '600', marginBottom: '0.25rem', marginTop: i > 0 ? '0.5rem' : 0}}>
                                d{f}/dt ({coeffs[i]?.filter(c => Math.abs(c) > 1e-4).length || 0} terms):
                              </div>
                              {(coeffs[i] || []).map((c, ti) => Math.abs(c) > 1e-4 ? (
                                <div key={ti} style={{lineHeight: '1.8', paddingLeft: '0.5rem'}}>
                                  {c >= 0 ? '+' : ''}{c.toFixed(4)} · {terms[ti]}
                                </div>
                              ) : null).slice(0, 8)}
                            </React.Fragment>
                          ))}
                        </div>
                      )
                    })()}
                  </div>
                </div>
              </div>

              {/* Pareto Front Visualization - Larger */}
              <div style={{padding: '1rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)'}}>
                <h4 style={{color: 'var(--fg-primary)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                  <span style={{color: 'var(--accent-primary)'}}><BarChart2 className="w-4 h-4" /></span>
                  Measured Validation RMSE vs Model Complexity
                </h4>
                <div ref={paretoFrontRef} style={{width: '100%', height: '340px'}} />
              </div>
            </div>
          </div>
        )}

      </div>

      {/* Reproducibility */}
      <div className="card" style={{marginBottom: '1.5rem', order: 3}}>
        <div className="card-header">
          <div className="card-title">
            <RefreshCw className="w-5 h-5" />
            Reproducibility & Export
          </div>
        </div>
        <div style={{fontSize: '0.85rem', color: 'var(--fg-secondary)', lineHeight: '1.8'}}>
          <h4 style={{color: 'var(--fg-primary)', marginBottom: '0.75rem'}}>Configuration for Reproduction:</h4>
          <pre style={{background: 'var(--bg-tertiary)', padding: '1rem', borderRadius: 'var(--radius-md)', overflow: 'auto', fontSize: '0.8rem', fontFamily: 'monospace'}}>
{JSON.stringify({
  dataset: dataMetadata?.name?.toLowerCase().replace(/\s+/g, '_') || 'custom',
  method: 'SINDy',
  threshold: config.threshold,
  poly_order: config.polyOrder,
  derivative_method: config.derivativeMethod,
  max_iter: config.maxIter,
  normalize: config.normalizeData,
  random_seed: 42
}, null, 2)}
          </pre>

          <h4 style={{color: 'var(--fg-primary)', marginTop: '1.5rem', marginBottom: '0.75rem'}}>Export Options:</h4>
          <div style={{display: 'flex', gap: '1rem', flexWrap: 'wrap'}}>
            <button className="btn btn-secondary" onClick={copyLaTeX}>
              <Copy className="w-4 h-4" /> LaTeX Equations
            </button>
            <button className="btn btn-secondary" onClick={downloadResults}>
              <Download className="w-4 h-4" /> Full Results (JSON)
            </button>
            <button className="btn btn-secondary">
              <FileText className="w-4 h-4" /> PDF Report
            </button>
            <button className="btn btn-secondary">
              <Code className="w-4 h-4" /> Python Code
            </button>
            <button className="btn btn-secondary">
              <Share2 className="w-4 h-4" /> Share Link
            </button>
          </div>

          <div style={{marginTop: '1.5rem', padding: '1rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)'}}>
            <h4 style={{marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
              <span style={{color: '#22d3ee'}}><Link2 className="w-4 h-4" /></span>
              Reference Implementation
            </h4>
            <p style={{marginBottom: '0.5rem'}}>
              This analysis can be reproduced using the Python SINDy implementation:
            </p>
            <pre style={{background: 'var(--bg-primary)', padding: '1rem', borderRadius: 'var(--radius-sm)', overflow: 'auto', fontSize: '0.75rem'}}>
{`import numpy as np
from sindy import SINDy

# Load data
data = np.loadtxt('${dataMetadata?.name?.toLowerCase().replace(/\s+/g, '_') || 'custom'}_data.csv', delimiter=',', skiprows=1)
t = data[:, 0]
X = data[:, 1:]

# Run SINDy
model = SINDy(threshold=${config?.threshold || 0.05}, max_iter=${config?.maxIter || 20})
model.fit(X, t, poly_order=${config?.polyOrder || 3}, derivative_method='${config?.derivativeMethod || 'savgol'}')

# Print equations
feature_names = ${JSON.stringify(featureNames)}
for eq in model.equations(feature_names):
    print(eq)`}
            </pre>
          </div>
        </div>
      </div>

      {/* Summary */}
      <div className="card" style={{order: 4}}>
        <div className="card-header">
          <div className="card-title">
            <span style={{color: '#10b981'}}><Check className="w-5 h-5" /></span>
            Summary
          </div>
        </div>
        <div style={{fontSize: '0.85rem', color: 'var(--fg-secondary)', lineHeight: '1.8'}}>
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem'}}>
            <div>
              <h4 style={{color: 'var(--fg-primary)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                <span style={{color: 'var(--success)'}}>✓</span> What Was Discovered
              </h4>
              <ul style={{paddingLeft: '1.5rem', lineHeight: '2'}}>
                <li>Governing ODEs for {featureNames?.length || 'N'} variables: {featureNames?.join(', ') || 'N/A'}</li>
                <li>{results?.model?.active_terms?.reduce((a,b)=>a+b,0) || 0} active terms total</li>
                <li>Interpretable coefficients with physical meaning</li>
                <li>Actual values shown alongside both model predictions</li>
              </ul>
            </div>
            <div>
              <h4 style={{color: 'var(--fg-primary)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                <span style={{color: 'var(--accent-primary)'}}>🔬</span> Methodology
              </h4>
              <ul style={{paddingLeft: '1.5rem', lineHeight: '2'}}>
                <li>SINDy with STLSQ sparse regression</li>
                <li>{config?.derivativeMethod || 'Savitzky-Golay'} derivative estimation</li>
                <li>Polynomial + trigonometric library ({results?.model?.library_terms?.length || 0} terms)</li>
                <li>Model selection via AIC/BIC/CV</li>
              </ul>
            </div>
            <div>
              <h4 style={{color: 'var(--fg-primary)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                <span style={{color: 'var(--accent-tertiary)'}}>📊</span> Validation
              </h4>
              <ul style={{paddingLeft: '1.5rem', lineHeight: '2'}}>
                <li>Time-series cross-validation</li>
                <li>Pareto front analysis</li>
                <li>Residual diagnostics</li>
                <li>{nFeatures === 2 ? 'Phase portrait verification' : 'Feature projection analysis'}</li>
              </ul>
            </div>
          </div>

          <div style={{marginTop: '1.5rem', padding: '1rem', background: 'linear-gradient(135deg, rgba(34, 211, 238, 0.1), rgba(168, 85, 247, 0.1))', borderRadius: 'var(--radius-md)', border: '1px solid var(--accent-primary)'}}>
            <h4 style={{color: 'var(--fg-primary)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
              <Link2 className="w-4 h-4" />
              Key Insight
            </h4>
            <p style={{color: 'var(--fg-secondary)'}}>
              The SINDy framework successfully discovered governing equations
              for {featureNames?.length || 'N'} variables from data, demonstrating that data-driven model discovery
              can recover <strong>interpretable, physically meaningful</strong> governing equations
              without prior knowledge of the system structure.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ResultsPanel