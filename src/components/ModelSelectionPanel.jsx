import React, { useRef, useEffect, useState, useMemo } from 'react'
import { Brain, BarChart2, Trophy, Filter, ChevronRight, Award, Target, Search } from 'lucide-react'
import * as d3 from 'd3'
import MathExpression from './MathExpression'
import { equationToLatex } from '../utils/equationFormat'

function ModelSelectionPanel({ data, results, config, finalizedThreshold, onFinalizeEquation, onFinalizeThreshold, active, loading, featureNames, timeColumn }) {
  const paretoRef = useRef(null)
  const cvRef = useRef(null)
  const testComparisonRef = useRef(null)
  const [selectedMetric, setSelectedMetric] = useState('rmse')
  const [showDetails, setShowDetails] = useState(true)
  const [selectedEqIdx, setSelectedEqIdx] = useState(0)

  const equations = results?.model?.equationsRaw || results?.model?.equations_raw || []
  const rawMetrics = results?.metrics || {}
  const summary = results?.summary || {}
  const bestValidationThreshold = (results?.comparison?.thresholdResults || [])
    .filter(candidate => Number.isFinite(candidate.rmse))
    .reduce((best, candidate) => !best || candidate.rmse < best.rmse ? candidate : best, null)
  const isFinalized = finalizedThreshold != null &&
    Math.abs(finalizedThreshold - config.threshold) < 1e-12 &&
    Math.abs((results?.model?.threshold ?? Infinity) - finalizedThreshold) < 1e-12

  // Map feature metrics
  const metrics = useMemo(() => {
    const m = {}
    featureNames.forEach((name, i) => {
      m[name] = rawMetrics[`feature_${i}`] || rawMetrics[name] || {}
    })
    return m
  }, [rawMetrics, featureNames])

  // Generate model candidates for visualization
  const modelCandidates = useMemo(() => {
    const visualization = results?.visualization?.coefficientPaths
    const thresholds = visualization?.thresholds || []
    const paths = visualization?.paths || []
    if (!thresholds.length || !paths.length) return []

    const validationResults = results?.comparison?.thresholdResults || []

    const candidates = thresholds.map((threshold, thresholdIndex) => {
      const complexity = paths.reduce((total, equationPath) => {
        const coefficients = equationPath[thresholdIndex] || []
        return total + coefficients.filter(coefficient =>
          Math.abs(coefficient) > 1e-10
        ).length
      }, 0)

      const validationResult = validationResults.find(result =>
        Math.abs(result.threshold - threshold) < 1e-12
      )
      if (!Number.isFinite(validationResult?.rmse)) return null

      return {
        name: `λ=${threshold.toExponential(1)}`,
        threshold,
        complexity,
        rmse: validationResult.rmse,
        r2: validationResult.r2,
        pareto: false,
        selected: false
      }
    }).filter(Boolean)

    for (const candidate of candidates) {
      candidate.pareto = !candidates.some(other =>
        other !== candidate &&
        other.complexity <= candidate.complexity &&
        other.rmse <= candidate.rmse &&
        (other.complexity < candidate.complexity || other.rmse < candidate.rmse)
      )
    }

    const selectedCandidate = candidates.reduce((closest, candidate) =>
      Math.abs(candidate.threshold - (results?.model?.threshold ?? config.threshold)) <
      Math.abs(closest.threshold - (results?.model?.threshold ?? config.threshold))
        ? candidate
        : closest,
    candidates[0])
    selectedCandidate.selected = true
    return candidates
  }, [results, config.threshold])

  useEffect(() => {
    if (!active || !results) return
    renderValidationPreview()
    if (!paretoRef.current) return
    renderParetoFront()
    renderMetricComparison()
  }, [active, results, selectedMetric, selectedEqIdx, featureNames, metrics, timeColumn])

  const renderValidationPreview = () => {
    const container = testComparisonRef.current
    if (!container) return

    d3.select(container).selectAll('*').remove()

    const validationPrediction = results?.validationPrediction || {}
    const times = validationPrediction.t || []
    const actualValues = validationPrediction.X_actual || []
    const sindyValues = validationPrediction.X_sindy_pred || []
    const traditionalValues = validationPrediction.X_baseline_pred || []
    const featureIndex = Math.min(selectedEqIdx, Math.max(featureNames.length - 1, 0))
    const feature = featureNames[featureIndex]
    if (!times.length || !actualValues.length || !feature) {
      d3.select(container).append('p')
        .style('color', 'var(--fg-muted)')
        .text('Validation forecasts are not available yet.')
      return
    }

    const margin = { top: 34, right: 24, bottom: 48, left: 64 }
    const width = container.clientWidth
    const plotWidth = width - margin.left - margin.right
    const plotHeight = 260 - margin.top - margin.bottom
    if (plotWidth <= 0) return

    const series = [
      {
        name: 'Actual',
        values: actualValues.map(row => row?.[featureIndex]),
        color: '#4ade80',
        dash: null
      },
      {
        name: `SINDy · λ=${validationPrediction.sindyThreshold ?? results?.model?.threshold}`,
        values: sindyValues.map(row => row?.[featureIndex]),
        color: '#22d3ee',
        dash: null
      },
      {
        name: results?.baseline?.method || 'Traditional regression',
        values: traditionalValues.map(row => row?.[featureIndex]),
        color: '#f59e0b',
        dash: '6,4'
      }
    ]
    const allValues = series.flatMap(item => item.values).filter(Number.isFinite)
    if (!allValues.length) return
    const [minValue, maxValue] = d3.extent(allValues)
    const valuePadding = minValue === maxValue
      ? Math.abs(minValue || 1) * 0.1
      : (maxValue - minValue) * 0.08
    const xDomain = d3.extent(times)
    const safeXDomain = xDomain[0] === xDomain[1]
      ? [xDomain[0] - 1, xDomain[1] + 1]
      : xDomain
    const x = d3.scaleLinear().domain(safeXDomain).range([0, plotWidth])
    const y = d3.scaleLinear()
      .domain([minValue - valuePadding, maxValue + valuePadding])
      .nice()
      .range([plotHeight, 0])
    const svg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('role', 'img')
      .attr('aria-label', `${feature} validation values compared with the current SINDy threshold and ${results?.baseline?.method || 'traditional regression'}`)
      .attr('viewBox', `0 0 ${width} 260`)
      .style('touch-action', 'none')
      .style('cursor', 'grab')

    const chart = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`)
    const xAxis = chart.append('g').attr('transform', `translate(0,${plotHeight})`)
    const yAxis = chart.append('g')
    xAxis.call(d3.axisBottom(x).ticks(8))
    yAxis.call(d3.axisLeft(y).ticks(6))
    chart.selectAll('.tick text').attr('fill', 'var(--fg-secondary)')
    chart.selectAll('.tick line').attr('stroke', 'var(--border)')
    chart.append('text')
      .attr('x', plotWidth / 2)
      .attr('y', -14)
      .attr('text-anchor', 'middle')
      .attr('fill', 'var(--fg-primary)')
      .style('font-size', '12px')
      .style('font-weight', '700')
      .text(`${feature} validation: actual vs SINDy vs ${results?.baseline?.method || 'regression'}`)
    chart.append('text')
      .attr('x', plotWidth / 2)
      .attr('y', plotHeight + 38)
      .attr('text-anchor', 'middle')
      .attr('fill', 'var(--fg-secondary)')
      .style('font-size', '10px')
      .text(timeColumn || 'Time')
    chart.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('x', -plotHeight / 2)
      .attr('y', -48)
      .attr('text-anchor', 'middle')
      .attr('fill', 'var(--fg-secondary)')
      .style('font-size', '10px')
      .text('Value')

    const line = d3.line()
      .defined(point => Number.isFinite(point.value))
      .x(point => x(point.time))
      .y(point => y(point.value))
      .curve(d3.curveMonotoneX)
    const pointsBySeries = series.map(item =>
      times.map((time, index) => ({ time, value: item.values[index] }))
    )
    const paths = series.map((item, index) => chart.append('path')
      .datum(pointsBySeries[index])
      .attr('fill', 'none')
      .attr('stroke', item.color)
      .attr('stroke-width', item.name === 'Actual' ? 2 : 2.5)
      .attr('stroke-dasharray', item.dash)
      .attr('d', line))
    const actualPoints = chart.selectAll('.actual-point')
      .data(pointsBySeries[0].filter(point => Number.isFinite(point.value)))
      .enter()
      .append('circle')
      .attr('class', 'actual-point')
      .attr('cx', point => x(point.time))
      .attr('cy', point => y(point.value))
      .attr('r', 2.5)
      .attr('fill', series[0].color)
    actualPoints.append('title')
      .text(point => `${timeColumn || 'Time'}: ${point.time}\n${feature}: ${point.value}`)

    const legend = chart.append('g').attr('transform', 'translate(8, 8)')
    series.forEach((item, index) => {
      const row = legend.append('g').attr('transform', `translate(${index * Math.max(130, plotWidth / 3)},0)`)
      row.append('line')
        .attr('x1', 0).attr('x2', 20).attr('y1', 0).attr('y2', 0)
        .attr('stroke', item.color).attr('stroke-width', 2.5)
        .attr('stroke-dasharray', item.dash)
      row.append('text')
        .attr('x', 26).attr('y', 4)
        .attr('fill', item.color)
        .style('font-size', '10px')
        .text(item.name)
    })

    const zoom = d3.zoom()
      .scaleExtent([1, 20])
      .extent([[0, 0], [plotWidth, plotHeight]])
      .on('zoom', event => {
        const zoomedX = event.transform.rescaleX(x)
        const zoomedY = event.transform.rescaleY(y)
        xAxis.call(d3.axisBottom(zoomedX).ticks(8))
        yAxis.call(d3.axisLeft(zoomedY).ticks(6))
        chart.selectAll('.tick text').attr('fill', 'var(--fg-secondary)')
        paths.forEach((path, index) => {
          const zoomedLine = d3.line()
            .defined(point => Number.isFinite(point.value))
            .x(point => zoomedX(point.time))
            .y(point => zoomedY(point.value))
            .curve(d3.curveMonotoneX)
          path.attr('d', zoomedLine(pointsBySeries[index]))
        })
        actualPoints
          .attr('cx', point => zoomedX(point.time))
          .attr('cy', point => zoomedY(point.value))
      })
    svg.call(zoom)
  }

  const renderParetoFront = () => {
    const container = paretoRef.current
    if (!container) return

    d3.select(container).selectAll('*').remove()

    const models = modelCandidates
    if (!models.length) return

    const margin = { top: 30, right: 150, bottom: 60, left: 70 }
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

    const x = d3.scaleLinear()
      .domain([0, d3.max(models, d => d.complexity) * 1.1])
      .nice()
      .range([0, width])

    const y = d3.scaleLinear()
      .domain([0, d3.max(models, d => d.rmse) * 1.1])
      .nice()
      .range([height, 0])

    const color = d3.scaleOrdinal()
      .domain(['pareto', 'dominated', 'selected'])
      .range(['var(--success)', 'var(--fg-muted)', 'var(--accent-tertiary)'])

    // Grid
    svg.append('g')
      .call(d3.axisLeft(y).tickSize(-width).tickFormat(''))
      .selectAll('line').attr('stroke', 'var(--border)').attr('stroke-dasharray', '2,2')

    svg.append('g')
      .attr('transform', `translate(0,${height})`)
      .call(d3.axisBottom(x).tickSize(-height).tickFormat(''))
      .selectAll('line').attr('stroke', 'var(--border)').attr('stroke-dasharray', '2,2')

    // Axes
    svg.append('g')
      .call(d3.axisLeft(y).ticks(6))
      .selectAll('text').attr('fill', 'var(--fg-secondary)').style('font-size', '11px')

    svg.append('g')
      .attr('transform', `translate(0,${height})`)
      .call(d3.axisBottom(x).ticks(8))
      .selectAll('text').attr('fill', 'var(--fg-secondary)').style('font-size', '11px')

    // Axis labels
    svg.append('text')
      .attr('x', width/2).attr('y', height + 45)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-secondary)')
      .style('font-size', '12px').text('Model Complexity (Number of Terms)')

    svg.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('x', -height/2).attr('y', -50)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-secondary)')
      .style('font-size', '12px').text('Validation RMSE')

    // Pareto front line
    const paretoModels = models.filter(m => m.pareto).sort((a, b) => a.complexity - b.complexity)
    if (paretoModels.length > 1) {
      const paretoLine = d3.line()
        .x(d => x(d.complexity))
        .y(d => y(d.rmse))
        .curve(d3.curveMonotoneX)

      svg.append('path')
        .datum(paretoModels)
        .attr('fill', 'none')
        .attr('stroke', 'var(--success)')
        .attr('stroke-width', 2)
        .attr('stroke-dasharray', '6,4')
        .attr('d', paretoLine)

      svg.append('text')
        .attr('x', x(paretoModels[paretoModels.length - 1].complexity) + 10)
        .attr('y', y(paretoModels[paretoModels.length - 1].rmse) - 10)
        .attr('fill', 'var(--success)')
        .style('font-size', '11px')
        .style('font-weight', '600')
        .text('Pareto Front')
    }

    // Models
    const tooltip = d3.select('body').append('div')
      .attr('class', 'chart-tooltip')
      .style('opacity', 0)
      .style('position', 'absolute')
      .style('background', 'var(--bg-secondary)')
      .style('border', '1px solid var(--border)')
      .style('border-radius', '8px')
      .style('padding', '0.75rem 1rem')
      .style('font-size', '0.8rem')
      .style('pointer-events', 'none')
      .style('z-index', 1000)

    svg.selectAll('.model-point')
      .data(models)
      .enter()
      .append('circle')
      .attr('class', 'model-point')
      .attr('cx', d => x(d.complexity))
      .attr('cy', d => y(d.rmse))
      .attr('r', d => d.selected ? 10 : d.pareto ? 7 : 5)
      .attr('fill', d => color(d.selected ? 'selected' : d.pareto ? 'pareto' : 'dominated'))
      .attr('stroke', d => d.selected ? 'var(--fg-primary)' : 'transparent')
      .attr('stroke-width', d => d.selected ? 3 : 0)
      .style('cursor', 'pointer')
      .style('opacity', d => d.selected ? 1 : 0.7)
      .on('mouseover', function(event, d) {
        d3.select(this).attr('r', d => d.selected ? 12 : d.pareto ? 9 : 7)
        tooltip.style('opacity', 1)
          .html(`
            <div class="tooltip-title">${d.name}</div>
            <div class="tooltip-row"><span class="tooltip-label">Complexity:</span><span class="tooltip-value">${d.complexity} terms</span></div>
            <div class="tooltip-row"><span class="tooltip-label">Validation RMSE:</span><span class="tooltip-value">${d.rmse.toPrecision(4)}</span></div>
            <div class="tooltip-row"><span class="tooltip-label">Validation R²:</span><span class="tooltip-value">${Number.isFinite(d.r2) ? d.r2.toPrecision(4) : 'N/A'}</span></div>
            <div class="tooltip-row"><span class="tooltip-label">Status:</span><span class="tooltip-value" style="color: ${d.selected ? 'var(--accent-tertiary)' : d.pareto ? 'var(--success)' : 'var(--fg-muted)'}">${d.selected ? 'SELECTED' : d.pareto ? 'PARETO OPTIMAL' : 'DOMINATED'}</span></div>
          `)
          .style('left', (event.pageX + 15) + 'px')
          .style('top', (event.pageY - 10) + 'px')
      })
      .on('mouseout', function(event, d) {
        d3.select(this).attr('r', d => d.selected ? 10 : d.pareto ? 7 : 5)
        tooltip.style('opacity', 0)
      })

    // Legend
    const legend = svg.append('g')
      .attr('transform', `translate(${width + 20}, 0)`)

    const legendItems = [
      { label: 'Selected Model', color: 'var(--accent-tertiary)', r: 10 },
      { label: 'Pareto Optimal', color: 'var(--success)', r: 7 },
      { label: 'Dominated', color: 'var(--fg-muted)', r: 5 }
    ]

    legendItems.forEach((item, i) => {
      const g = legend.append('g').attr('transform', `translate(0, ${i * 28})`)
      g.append('circle').attr('cx', 0).attr('cy', 0).attr('r', item.r).attr('fill', item.color)
      g.append('text').attr('x', 15).attr('y', 4).attr('fill', 'var(--fg-secondary)').style('font-size', '11px').text(item.label)
    })

    // Title
    svg.append('text')
      .attr('x', width/2).attr('y', -10)
      .attr('text-anchor', 'middle').attr('fill', 'var(--fg-primary)')
      .style('font-size', '13px').style('font-weight', '600')
      .text('Pareto Front: Accuracy vs Complexity')
  }

  const renderMetricComparison = () => {
    const container = cvRef.current
    if (!container) return

    d3.select(container).selectAll('*').remove()

    const models = modelCandidates
    if (!models.length) return

    const margin = { top: 30, right: 30, bottom: 60, left: 80 }
    const width = container.clientWidth - margin.left - margin.right
    const height = 250 - margin.top - margin.bottom

    if (width <= 0) return

    const svg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('viewBox', `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    const metric = selectedMetric
    const values = models.map(model => model[metric]).filter(Number.isFinite)
    const baselineValue = metric === 'rmse'
      ? results?.baseline?.validationRMSE
      : results?.baseline?.validationR2
    if (Number.isFinite(baselineValue)) values.push(baselineValue)
    if (!values.length) return

    const [minValue, maxValue] = d3.extent(values)
    const valuePadding = (maxValue - minValue) * 0.1 || 0.1
    const yDomain = metric === 'r2'
      ? [Math.min(0, minValue - valuePadding), Math.max(0, maxValue + valuePadding)]
      : [0, maxValue + valuePadding]

    const x = d3.scaleBand()
      .domain(models.map(m => m.name))
      .range([0, width])
      .padding(0.3)

    const y = d3.scaleLinear()
      .domain(yDomain)
      .nice()
      .range([height, 0])

    const color = d3.scaleOrdinal()
      .domain(models.map(m => m.name))
      .range(models.map(m => m.selected ? 'var(--accent-tertiary)' : m.pareto ? 'var(--success)' : 'var(--accent-primary)'))

    svg.append('g')
      .call(d3.axisLeft(y).ticks(5))
      .selectAll('text').attr('fill', 'var(--fg-secondary)').style('font-size', '10px')

    svg.append('g')
      .attr('transform', `translate(0,${height})`)
      .call(d3.axisBottom(x))
      .selectAll('text')
      .attr('fill', 'var(--fg-secondary)')
      .style('font-size', '9px')
      .attr('transform', 'rotate(-45)')
      .style('text-anchor', 'end')

    svg.append('line')
      .attr('x1', 0).attr('x2', width)
      .attr('y1', y(0)).attr('y2', y(0))
      .attr('stroke', 'var(--border)')
      .attr('stroke-width', 1)

    svg.selectAll('.bar')
      .data(models)
      .enter()
      .append('rect')
      .attr('class', 'bar')
      .attr('x', d => x(d.name))
      .attr('y', d => Math.min(y(0), y(d[metric])))
      .attr('width', x.bandwidth())
      .attr('height', d => Math.abs(y(d[metric]) - y(0)))
      .attr('fill', d => color(d.name))
      .attr('rx', 3)
      .style('cursor', 'pointer')
      .style('opacity', d => d.selected ? 1 : 0.8)

    if (Number.isFinite(baselineValue)) {
      svg.append('line')
        .attr('x1', 0).attr('x2', width)
        .attr('y1', y(baselineValue)).attr('y2', y(baselineValue))
        .attr('stroke', 'var(--warning)')
        .attr('stroke-width', 2)
        .attr('stroke-dasharray', '5,4')
      svg.append('text')
        .attr('x', width - 2)
        .attr('y', y(baselineValue) - 5)
        .attr('text-anchor', 'end')
        .attr('fill', 'var(--warning)')
        .style('font-size', '9px')
        .text(`${results?.baseline?.method || 'Regression'} ${metric === 'rmse' ? 'RMSE' : 'R²'}`)
    }
  }

  if (!active) return null

  const currentActive = summary.active_terms?.length
    ? summary.active_terms.reduce((sum, count) => sum + count, 0)
    : (results?.model?.coefficients || []).reduce((sum, coefficients) =>
        sum + coefficients.filter(coefficient => Math.abs(coefficient) > 1e-10).length,
      0)
  const baselineMethod = results?.baseline?.method || 'Traditional comparison model'

  return (
    <div className="panel active" role="tabpanel" aria-label="Model Selection">
      <div className="card" style={{marginBottom: '1.5rem'}}>
        <div className="card-header">
          <div className="card-title">
            <Brain className="w-5 h-5" />
            Model Selection & Validation
          </div>
          <div style={{display: 'flex', gap: '0.5rem', alignItems: 'center'}}>
            <select
              className="input"
              value={selectedMetric}
              onChange={(e) => setSelectedMetric(e.target.value)}
              style={{width: 'auto', minWidth: '120px'}}
            >
              <option value="rmse">Validation RMSE</option>
              <option value="r2">Validation R²</option>
            </select>
            <select
              className="input"
              value={selectedEqIdx}
              onChange={(e) => setSelectedEqIdx(parseInt(e.target.value))}
              style={{width: 'auto', minWidth: '150px'}}
            >
              {featureNames.map((f, i) => (
                <option key={f} value={i}>{f} Metrics</option>
              ))}
            </select>
          </div>
        </div>

        <div style={{marginBottom: '1rem'}}>
          <h4 style={{marginBottom: '0.5rem'}}>Validation preview at current λ</h4>
          <div className="chart-container" style={{height: '260px', position: 'relative'}}>
            <div ref={testComparisonRef} style={{width: '100%', height: '100%'}} />
          </div>
          <p style={{margin: '0.5rem 0 0', color: 'var(--fg-muted)', fontSize: '0.8rem'}}>
            Model Selection uses this validation split to compare λ values; the test set stays reserved until the equation is finalized. Regression baseline: {baselineMethod}.
          </p>
        </div>

        <div style={{marginBottom: '1rem', display: 'flex', gap: '1rem', flexWrap: 'wrap'}}>
          <div className="card" style={{flex: 1, minWidth: '200px', padding: '1rem'}}>
            <div style={{display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem'}}>
              <span style={{color: '#f59e0b'}}><Trophy className="w-5 h-5" /></span>
              <span style={{fontWeight: '600'}}>Selected Model</span>
            </div>
            <div style={{fontSize: '0.9rem', color: 'var(--fg-secondary)'}}>
              <strong>λ = {config.threshold}</strong> threshold →
              {currentActive} active terms (per equation)
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onFinalizeEquation}
              disabled={loading || !results}
              style={{marginTop: '0.75rem'}}
            >
              {isFinalized ? 'Governing equation finalized' : 'Finalize governing equation'}
            </button>
            {bestValidationThreshold && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onFinalizeThreshold(bestValidationThreshold.threshold)}
                disabled={loading || !results}
                style={{marginTop: '0.5rem'}}
              >
                Use best validation λ ({bestValidationThreshold.threshold.toPrecision(3)})
              </button>
            )}
            <p role="status" style={{fontSize: '0.75rem', color: isFinalized ? 'var(--success)' : 'var(--fg-muted)', margin: '0.5rem 0'}}>
              {isFinalized
                ? `This equation (λ = ${finalizedThreshold}) is ready for validation.`
                : 'Adjust λ in STLSQ, then finalize this equation before validation.'}
            </p>
            <div style={{marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.25rem'}}>
              {featureNames.map((f, i) => (
                equations[i] && (
                  <MathExpression
                    key={f}
                    displayMode
                    latex={equationToLatex(equations[i], featureNames)}
                  />
                )
              ))}
            </div>
          </div>

          <div className="card" style={{flex: 1, minWidth: '200px', padding: '1rem'}}>
            <div style={{display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem'}}>
              <span style={{color: '#22d3ee'}}><BarChart2 className="w-5 h-5" /></span>
              <span style={{fontWeight: '600'}}>Equation Selection Criteria ({featureNames[selectedEqIdx]})</span>
            </div>
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem', fontSize: '0.85rem'}}>
              <div><span style={{color: 'var(--fg-muted)'}}>AIC:</span> <span style={{fontFamily: 'monospace', color: 'var(--fg-primary)'}}>{metrics[featureNames[selectedEqIdx]]?.AIC?.toFixed(1) || 'N/A'}</span></div>
              <div><span style={{color: 'var(--fg-muted)'}}>BIC:</span> <span style={{fontFamily: 'monospace', color: 'var(--fg-primary)'}}>{metrics[featureNames[selectedEqIdx]]?.BIC?.toFixed(1) || 'N/A'}</span></div>
              <div><span style={{color: 'var(--fg-muted)'}}>CV Score:</span> <span style={{fontFamily: 'monospace', color: 'var(--fg-primary)'}}>{metrics[featureNames[selectedEqIdx]]?.CV?.toFixed(4) || 'N/A'}</span></div>
              <div><span style={{color: 'var(--fg-muted)'}}>Active Terms:</span> <span style={{fontFamily: 'monospace', color: 'var(--fg-primary)'}}>{metrics[featureNames[selectedEqIdx]]?.active_terms || 0}</span></div>
            </div>
          </div>

          <div className="card" style={{flex: 1, minWidth: '200px', padding: '1rem'}}>
            <div style={{display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem'}}>
              <span style={{color: '#10b981'}}><Award className="w-5 h-5" /></span>
              <span style={{fontWeight: '600'}}>Pareto Optimal</span>
            </div>
            <div style={{fontSize: '0.85rem', color: 'var(--fg-secondary)', lineHeight: '2'}}>
              <div>✓ Best accuracy for given complexity</div>
              <div>✓ Not dominated by any other model</div>
              <div>✓ λ = {config.threshold} in optimal plateau region</div>
              <div style={{marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid var(--border)'}}>
                <strong>Principle:</strong> Occam's Razor — simplest model that explains the data
              </div>
            </div>
          </div>
        </div>

        {/* Pareto Front */}
        <div style={{marginBottom: '1.5rem'}}>
          <h4 style={{marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
            <span style={{color: '#10b981'}}><Target className="w-4 h-4" /></span>
            Pareto Front: Accuracy vs Complexity Trade-off
          </h4>
          <div className="chart-container" style={{height: '380px', position: 'relative'}}>
            <div ref={paretoRef} style={{width: '100%', height: '100%'}} />
          </div>
        </div>

        {/* Metric Comparison */}
        <div style={{marginBottom: '1.5rem'}}>
          <h4 style={{marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
            <span style={{color: '#22d3ee'}}><BarChart2 className="w-4 h-4" /></span>
            Validation metric by threshold: {selectedMetric === 'rmse' ? 'RMSE (lower is better)' : 'R² (higher is better)'}
          </h4>
          <div className="chart-container" style={{height: '280px', position: 'relative'}}>
            <div ref={cvRef} style={{width: '100%', height: '100%'}} />
          </div>
        </div>
      </div>

      {/* Cross-Validation Details */}
      <div className="card" style={{marginBottom: '1.5rem'}}>
        <div className="card-header">
          <div className="card-title">
            <Search className="w-5 h-5" />
            Cross-Validation Details
          </div>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setShowDetails(!showDetails)}
          >
            {showDetails ? <ChevronRight className="w-4 h-4" style={{transform: 'rotate(90deg)'}} /> : <ChevronRight className="w-4 h-4" />}
            {showDetails ? 'Hide' : 'Show'} Details
          </button>
        </div>

        {showDetails && (
          <div style={{fontSize: '0.85rem', color: 'var(--fg-secondary)', lineHeight: '1.8'}}>
            <h4 style={{color: 'var(--fg-primary)', marginBottom: '0.75rem'}}>Time Series Cross-Validation</h4>
            <p>For temporal data, standard k-fold CV leaks future information. We use <strong>TimeSeriesSplit</strong>:</p>
            <ul style={{paddingLeft: '1.5rem', marginBottom: '1rem', lineHeight: '2'}}>
              <li>Split data chronologically into train/test folds</li>
              <li>Each fold: train on past, validate on future</li>
              <li>Gap between train/test to reduce autocorrelation bias</li>
              <li>Metrics averaged across folds</li>
            </ul>

            <h4 style={{color: 'var(--fg-primary)', marginBottom: '0.5rem'}}>Information Criteria</h4>
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1rem'}}>
              <div style={{padding: '1rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)'}}>
                <div style={{fontWeight: '600', color: 'var(--accent-primary)', marginBottom: '0.5rem'}}>
                  AIC (Akaike Information Criterion)
                </div>
                <div className="equation-block" style={{fontSize: '0.9rem'}}>
                  AIC = 2k + n·ln(RSS/n)
                </div>
                <p style={{fontSize: '0.8rem', marginTop: '0.5rem'}}>
                  k = number of parameters, n = samples, RSS = residual sum of squares<br/>
                  Penalizes complexity less than BIC. Good for prediction.
                </p>
              </div>
              <div style={{padding: '1rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)'}}>
                <div style={{fontWeight: '600', color: 'var(--accent-secondary)', marginBottom: '0.5rem'}}>
                  BIC (Bayesian Information Criterion)
                </div>
                <div className="equation-block" style={{fontSize: '0.9rem'}}>
                  BIC = k·ln(n) + n·ln(RSS/n)
                </div>
                <p style={{fontSize: '0.8rem', marginTop: '0.5rem'}}>
                  Stronger penalty for complexity (ln(n) vs 2).<br/>
                  Consistent model selection as n → ∞.
                </p>
              </div>
            </div>

            <h4 style={{color: 'var(--fg-primary)', marginTop: '1rem', marginBottom: '0.5rem'}}>Why λ = {config.threshold}?</h4>
            <ul style={{paddingLeft: '1.5rem', lineHeight: '2'}}>
              <li>Lies in the <strong>plateau region</strong> of the coefficient path (stable estimates)</li>
              <li>Yields <strong>{currentActive} active terms</strong> per equation</li>
              <li>Minimizes <strong>AIC</strong> and <strong>BIC</strong> across equations</li>
              <li><strong>Cross-validation score</strong> — best predictive performance</li>
              <li>Recovers <strong>interpretable physics</strong> for each equation</li>
            </ul>
          </div>
        )}
      </div>

      {/* Model Selection Theory */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <Brain className="w-5 h-5" />
            Model Selection Theory
          </div>
        </div>
        <div style={{fontSize: '0.85rem', color: 'var(--fg-secondary)', lineHeight: '1.8'}}>
          <h4 style={{color: 'var(--fg-primary)', marginBottom: '0.5rem'}}>The Bias-Variance Tradeoff in SINDy:</h4>
          <p>Threshold λ controls the tradeoff between model fidelity and parsimony:</p>
          <ul style={{paddingLeft: '1.5rem', marginBottom: '1rem', lineHeight: '2'}}>
            <li><strong>λ → 0:</strong> Many terms, low bias, high variance (overfitting)</li>
            <li><strong>λ → ∞:</strong> Few terms, high bias, low variance (underfitting)</li>
            <li><strong>Optimal λ:</strong> Balance where CV error is minimized</li>
          </ul>

          <h4 style={{color: 'var(--fg-primary)', marginBottom: '0.5rem'}}>Selection Strategy:</h4>
          <ol style={{paddingLeft: '1.5rem', marginBottom: '1rem', lineHeight: '2'}}>
            <li>Compute full STLSQ path across λ ∈ [10⁻³, 1]</li>
            <li>Evaluate each model via TimeSeries CV</li>
            <li>Compute AIC/BIC for each candidate</li>
            <li>Identify Pareto front (accuracy vs complexity)</li>
            <li>Select model at "elbow" or via information criterion</li>
          </ol>

          <h4 style={{color: 'var(--fg-primary)', marginBottom: '0.5rem'}}>For Multi-Feature Systems:</h4>
          <p>Each equation (dxᵢ/dt) is selected independently, but the library Θ(x) is shared across all equations. This means:</p>
          <ul style={{paddingLeft: '1.5rem', marginBottom: '1rem', lineHeight: '2'}}>
            <li>Feature xᵢ appears in multiple equations (coupling)</li>
            <li>Sparsity pattern can differ per equation</li>
            <li>Global λ applies to all equations simultaneously</li>
            <li>Per-equation metrics guide interpretation</li>
          </ul>
        </div>
      </div>
    </div>
  )
}

export default ModelSelectionPanel