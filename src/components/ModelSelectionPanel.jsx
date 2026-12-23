import React, { useRef, useEffect, useState, useMemo } from 'react'
import { Brain, BarChart2, Trophy, ChevronRight, Search } from 'lucide-react'
import * as d3 from 'd3'
import MathExpression from './MathExpression'
import { equationToLatex } from '../utils/equationFormat'

function ModelSelectionPanel({ data, results, config, finalizedThreshold, onFinalizeEquation, onFinalizeThreshold, active, loading, featureNames, timeColumn }) {
  const testComparisonRef = useRef(null)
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

  useEffect(() => {
    if (!active || !results) return
    renderValidationPreview()
  }, [active, results, selectedEqIdx, featureNames, timeColumn])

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
            <li>Compare validation metrics across candidate thresholds</li>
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