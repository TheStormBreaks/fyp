import React from 'react'
import { Download, Loader2, Settings, Upload, X } from 'lucide-react'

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
  onClearUpload,
  onExportResults,
  hasResults
}) {
  const fileInputRef = React.useRef(null)
  const completedThresholds = thresholdLog.filter(entry => entry.status === 'complete').length

  const handleFileSelect = event => {
    const file = event.target.files?.[0]
    if (file) onFileUpload(file)
    event.target.value = ''
  }

  return (
    <header className="workspace-topbar">
      <div className="workspace-topbar-inner">
        <div className="workspace-topbar-actions">
          {dataSource !== 'upload' && (
            <label className="dataset-control">
              <span className="visually-hidden">Dataset</span>
              <select
                className="input"
                aria-label="Dataset"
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
            aria-hidden="true"
            tabIndex={-1}
          />
          <button
            type="button"
            className="workspace-button workspace-button-soft"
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
              className="workspace-button workspace-button-quiet"
              onClick={onClearUpload}
              disabled={loading}
              aria-label="Remove uploaded dataset"
            >
              <X size={16} /> Remove
            </button>
          )}
        </div>

        <div className="workspace-topbar-actions">
          <button
            type="button"
            className="workspace-button workspace-button-soft"
            onClick={() => setShowConfig(!showConfig)}
            disabled={loading}
            aria-expanded={showConfig}
          >
            <Settings size={16} /> Settings
          </button>
          <button
            type="button"
            className="workspace-button workspace-button-primary"
            onClick={onExportResults}
            disabled={!hasResults || loading}
          >
            <Download size={16} /> Export results
          </button>
        </div>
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
          <ol>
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

      {showConfig && (
        <div className="workspace-settings">
          <div className="workspace-settings-grid">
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
            <label className="workspace-normalize-option">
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
