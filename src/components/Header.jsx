import React from 'react'
import { Brain, Loader2, Settings, Upload, X } from 'lucide-react'

function Header({
  config,
  onConfigChange,
  showConfig,
  setShowConfig,
  loading,
  processingStage,
  thresholdLog = [],
  dataSource,
  selectedBuiltin,
  builtinDatasets,
  onBuiltinSelect,
  onFileUpload,
  uploadedFile,
  onClearUpload
}) {
  const fileInputRef = React.useRef(null)
  const completedThresholds = thresholdLog.filter(entry => entry.status === 'complete').length

  const handleFileSelect = event => {
    const file = event.target.files?.[0]
    if (file) onFileUpload(file)
    event.target.value = ''
  }

  return (
    <header className="header simple-header">
      <div className="container">
        <div className="simple-header-title">
          <Brain size={22} aria-hidden="true" />
          <div>
            <h1>SINDy Model Discovery</h1>
            <p>Upload a time-series CSV to compare predictions.</p>
          </div>
          <button
            className="btn btn-ghost settings-button"
            onClick={() => setShowConfig(!showConfig)}
            disabled={loading}
            aria-expanded={showConfig}
          >
            <Settings size={16} /> Settings
          </button>
        </div>

        <div className="simple-data-controls">
          {dataSource !== 'upload' && (
            <label className="simple-sample-select">
              <span>Sample</span>
              <select
                className="input"
                value={selectedBuiltin || ''}
                onChange={event => onBuiltinSelect(event.target.value)}
                disabled={loading}
              >
                {builtinDatasets.map(dataset => (
                  <option key={dataset.id} value={dataset.id}>{dataset.name}</option>
                ))}
              </select>
            </label>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt"
            onChange={handleFileSelect}
            disabled={loading}
            className="visually-hidden"
          />
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading}
          >
            <Upload size={16} />
            {uploadedFile ? 'Choose another CSV' : 'Upload CSV'}
          </button>

          {uploadedFile && (
            <span className="uploaded-filename">{uploadedFile.name}</span>
          )}

          {uploadedFile && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onClearUpload}
              disabled={loading}
              aria-label="Remove uploaded dataset"
            >
              <X size={16} /> Remove
            </button>
          )}

        </div>

        {loading && (
          <div className="processing-status" role="status" aria-live="polite">
            <Loader2 size={16} className="animate-spin" />
            <span>{processingStage || 'Processing dataset'}</span>
          </div>
        )}
        {thresholdLog.length > 0 && (
          <details className="threshold-log" open={loading}>
            <summary>
              STLSQ validation thresholds ({completedThresholds}/{thresholdLog.length} complete)
            </summary>
            <ol style={{maxHeight: '180px', overflowY: 'auto', paddingLeft: '1.5rem', margin: '0.5rem 0', fontFamily: 'monospace', fontSize: '0.8rem'}}>
              {thresholdLog.map(entry => (
                <li key={entry.index}>
                  <strong>λ = {entry.threshold.toPrecision(4)}</strong>
                  {entry.status === 'complete'
                    ? ` · validation RMSE ${Number.isFinite(entry.rmse) ? entry.rmse.toPrecision(4) : 'N/A'} · R² ${Number.isFinite(entry.r2) ? entry.r2.toPrecision(4) : 'N/A'}`
                    : ' · testing…'}
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>

      {showConfig && (
        <div className="config-panel simple-config-panel">
          <div className="container simple-config-grid">
            <label className="label">
              Sparsity threshold (λ)
              <input
                className="input"
                type="number"
                min="0.001"
                step="0.001"
                value={config.threshold}
                onChange={event => onConfigChange('threshold', Number(event.target.value))}
              />
            </label>
            <label className="label">
              Polynomial order
              <select
                className="input"
                value={config.polyOrder}
                onChange={event => onConfigChange('polyOrder', Number(event.target.value))}
              >
                {[2, 3, 4, 5].map(order => (
                  <option key={order} value={order}>{order}</option>
                ))}
              </select>
            </label>
            <label className="label">
              Derivative method
              <select
                className="input"
                value={config.derivativeMethod}
                onChange={event => onConfigChange('derivativeMethod', event.target.value)}
              >
                <option value="savgol">Savitzky-Golay</option>
                <option value="spline">Spline</option>
                <option value="finite_diff">Finite differences</option>
              </select>
            </label>
            <label className="label">
              Maximum iterations
              <input
                className="input"
                type="number"
                min="1"
                value={config.maxIter}
                onChange={event => onConfigChange('maxIter', Number(event.target.value))}
              />
            </label>
            <label className="label" style={{display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
              <input
                type="checkbox"
                checked={config.normalizeData}
                onChange={event => onConfigChange('normalizeData', event.target.checked)}
              />
              Normalize states using training z-scores
            </label>
          </div>
        </div>
      )}
    </header>
  )
}

export default Header
