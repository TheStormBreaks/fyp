import React from 'react'
import { Brain, Github, ExternalLink, Settings, Info, Sun, Moon, Upload, X, Database, Loader2, CheckCircle, AlertCircle } from 'lucide-react'

function Header({
  config,
  onConfigChange,
  showConfig,
  setShowConfig,
  loading,
  onRun,
  onReset,
  // New props for data source management
  dataSource,
  selectedBuiltin,
  builtinDatasets,
  onBuiltinSelect,
  onFileUpload,
  uploadedFile,
  onClearUpload,
  featureNames,
  timeColumn,
  dataMetadata
}) {
  const [darkMode, setDarkMode] = React.useState(
    () => document.documentElement.classList.contains('dark') ||
    window.matchMedia('(prefers-color-scheme: dark)').matches
  )
  const [dragActive, setDragActive] = React.useState(false)
  const fileInputRef = React.useRef(null)

  React.useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark')
    } else {
      document.documentElement.classList.remove('dark')
    }
  }, [darkMode])

  const handleDrag = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true)
    } else if (e.type === 'dragleave') {
      setDragActive(false)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      onFileUpload(e.dataTransfer.files[0])
    }
  }

  const handleFileSelect = (e) => {
    if (e.target.files && e.target.files[0]) {
      onFileUpload(e.target.files[0])
    }
    // Reset input so same file can be selected again
    e.target.value = ''
  }

  const getDatasetName = (id) => {
    const ds = builtinDatasets.find(d => d.id === id)
    return ds ? ds.name : id
  }

  return (
    <header className="header" style={{
      position: 'sticky',
      top: 0,
      zIndex: 100,
      background: 'rgba(var(--bg-primary), 0.95)',
      backdropFilter: 'blur(10px)',
      borderBottom: '1px solid var(--border)',
      padding: '1rem 0'
    }}>
      <div className="container" style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem'}}>
        <div style={{display: 'flex', alignItems: 'center', gap: '1rem'}}>
          <div style={{
            width: '40px', height: '40px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <span style={{color: '#ffffff'}}><Brain className="w-6 h-6" /></span>
          </div>
          <div>
            <h1 style={{fontSize: '1.5rem', fontWeight: '700', background: 'linear-gradient(135deg, var(--fg-primary), var(--accent-primary))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent'}}>SINDy Framework</h1>
            <p style={{fontSize: '0.75rem', color: 'var(--fg-muted)', textTransform: 'uppercase', letterSpacing: '0.1em'}}>
              Sparse Identification of Nonlinear Dynamics
            </p>
          </div>
        </div>

        <div style={{display: 'flex', alignItems: 'center', gap: '0.75rem'}}>
          {/* Config Toggle */}
          <button
            className={`btn ${showConfig ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setShowConfig(!showConfig)}
            disabled={loading}
          >
            <Settings className="w-4 h-4" /> Config
          </button>

          {/* Theme Toggle */}
          <button
            className="btn btn-ghost"
            onClick={() => setDarkMode(!darkMode)}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>

          {/* Links */}
          <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="btn btn-ghost" aria-label="GitHub">
            <Github className="w-5 h-5" />
          </a>
          <a href="https://www.pnas.org/doi/10.1073/pnas.1517384113" target="_blank" rel="noopener noreferrer" className="btn btn-ghost" aria-label="Original Paper">
            <ExternalLink className="w-5 h-5" />
          </a>
        </div>
      </div>

      {/* Data Source Panel - Always visible below header */}
      <div className="data-source-panel" style={{
        background: 'var(--bg-secondary)',
        borderBottom: '1px solid var(--border)',
        padding: '1rem 0',
        animation: 'slideDown 0.3s ease'
      }}>
        <div className="container">
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem', alignItems: 'end'}}>
            {/* Built-in Dataset Selector */}
            <div>
              <label className="label" style={{display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                <Database className="w-4 h-4" />
                Built-in Dataset
              </label>
              <select
                className="input"
                value={selectedBuiltin || ''}
                onChange={(e) => onBuiltinSelect(e.target.value)}
                disabled={loading || dataSource === 'upload'}
                style={{marginTop: '0.5rem'}}
              >
                {builtinDatasets.map(ds => (
                  <option key={ds.id} value={ds.id}>
                    {ds.name} ({ds.dimension}D, {ds.category})
                  </option>
                ))}
              </select>
              <p style={{fontSize: '0.7rem', color: 'var(--fg-muted)', marginTop: '0.25rem'}}>
                {builtinDatasets.length} datasets across {new Set(builtinDatasets.map(d => d.category)).size} categories
              </p>
            </div>

            {/* File Upload Zone */}
            <div>
              <label className="label" style={{display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                <Upload className="w-4 h-4" />
                Upload CSV
              </label>
              <div
                className={`upload-zone ${dragActive ? 'drag-active' : ''} ${uploadedFile ? 'has-file' : ''}`}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                style={{
                  marginTop: '0.5rem',
                  padding: '1rem',
                  border: '2px dashed var(--border)',
                  borderRadius: '8px',
                  background: dragActive ? 'var(--accent-primary-alpha)' : 'var(--bg-tertiary)',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.75rem',
                  minHeight: '80px'
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleFileSelect}
                  style={{display: 'none'}}
                />

                {uploadedFile ? (
                  <div style={{display: 'flex', alignItems: 'center', gap: '1rem', width: '100%', flexWrap: 'wrap'}}>
                    <div style={{display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1, minWidth: '200px'}}>
                      <CheckCircle className="w-5 h-5" style={{color: 'var(--success)'}} />
                      <div>
                        <div style={{fontWeight: '500', fontSize: '0.875rem'}}>{uploadedFile.name}</div>
                        <div style={{fontSize: '0.7rem', color: 'var(--fg-muted)'}}>
                          {dataMetadata ? `${dataMetadata.nSamples} rows × ${dataMetadata.nFeatures} features` : `${(uploadedFile.size / 1024).toFixed(1)} KB`}
                        </div>
                      </div>
                    </div>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={(e) => { e.stopPropagation(); onClearUpload(); }}
                      style={{padding: '0.25rem 0.75rem'}}
                    >
                      <X className="w-4 h-4" /> Remove
                    </button>
                  </div>
                ) : (
                  <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', textAlign: 'center'}}>
                    <Upload className="w-8 h-8" style={{color: 'var(--fg-muted)'}} />
                    <span style={{color: 'var(--fg-secondary)', fontSize: '0.875rem'}}>
                      Drag & drop CSV file here, or click to browse
                    </span>
                    <span style={{fontSize: '0.7rem', color: 'var(--fg-muted)'}}>
                      Auto-detects time column & features • Header row required
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Current Data Info */}
            {dataMetadata && (
              <div style={{padding: '0.75rem 1rem', background: 'var(--bg-tertiary)', borderRadius: '8px', border: '1px solid var(--border)'}}>
                <div style={{display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem'}}>
                  <span style={{fontWeight: '600', fontSize: '0.875rem'}}>
                    {dataSource === 'upload' ? 'Uploaded Data' : getDatasetName(selectedBuiltin)}
                  </span>
                  {dataSource === 'upload' && (
                    <span style={{fontSize: '0.65rem', padding: '0.125rem 0.5rem', background: 'var(--accent-primary-alpha)', color: 'var(--accent-primary)', borderRadius: '9999px'}}>
                      Custom
                    </span>
                  )}
                </div>
                <div style={{display: 'flex', flexWrap: 'wrap', gap: '1rem', fontSize: '0.75rem', color: 'var(--fg-muted)'}}>
                  <span><strong>{dataMetadata.nSamples || dataMetadata?.nSamples || featureNames.length}</strong> samples</span>
                  <span><strong>{dataMetadata.nFeatures || featureNames.length}</strong> features</span>
                  <span>Time: <code>{timeColumn}</code></span>
                  {dataMetadata.category && <span>Category: {dataMetadata.category}</span>}
                </div>
                <div style={{marginTop: '0.5rem', fontSize: '0.7rem', color: 'var(--fg-muted)'}}>
                  Features: {featureNames.map((f, i) => <code key={i} style={{marginRight: '0.25rem'}}>{f}</code>)}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Config Panel */}
      {showConfig && (
        <div className="config-panel" style={{
          background: 'var(--bg-secondary)',
          borderBottom: '1px solid var(--border)',
          padding: '1.5rem 0',
          animation: 'slideDown 0.3s ease'
        }}>
          <div className="container">
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.5rem'}}>
              <div>
                <label className="label">Sparsity Threshold (λ)</label>
                <div style={{display: 'flex', alignItems: 'center', gap: '1rem'}}>
                  <input
                    type="range"
                    min="0.001"
                    max="0.5"
                    step="0.001"
                    value={config.threshold}
                    onChange={(e) => onConfigChange('threshold', parseFloat(e.target.value))}
                    style={{flex: 1}}
                  />
                  <span style={{fontFamily: 'monospace', minWidth: '60px', color: 'var(--accent-primary)'}}>
                    {config.threshold.toFixed(3)}
                  </span>
                </div>
                <p style={{fontSize: '0.75rem', color: 'var(--fg-muted)', marginTop: '0.25rem'}}>
                  Higher = sparser model (fewer terms)
                </p>
              </div>

              <div>
                <label className="label">Polynomial Order</label>
                <select
                  className="input"
                  value={config.polyOrder}
                  onChange={(e) => onConfigChange('polyOrder', parseInt(e.target.value))}
                >
                  <option value={2}>2 (Quadratic)</option>
                  <option value={3}>3 (Cubic)</option>
                  <option value={4}>4 (Quartic)</option>
                  <option value={5}>5 (Quintic)</option>
                </select>
              </div>

              <div>
                <label className="label">Derivative Method</label>
                <select
                  className="input"
                  value={config.derivativeMethod}
                  onChange={(e) => onConfigChange('derivativeMethod', e.target.value)}
                >
                  <option value="savgol">Savitzky-Golay (Recommended)</option>
                  <option value="spline">Cubic Spline</option>
                  <option value="finite_diff">Finite Differences</option>
                </select>
              </div>

              <div>
                <label className="label">Max Iterations</label>
                <input
                  type="number"
                  className="input"
                  min="5"
                  max="100"
                  value={config.maxIter}
                  onChange={(e) => onConfigChange('maxIter', parseInt(e.target.value))}
                />
              </div>

              <div>
                <label className="label" style={{display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer'}}>
                  <input
                    type="checkbox"
                    checked={config.normalizeData}
                    onChange={(e) => onConfigChange('normalizeData', e.target.checked)}
                    style={{width: '18px', height: '18px', accentColor: 'var(--accent-primary)'}}
                  />
                  Normalize Data
                </label>
              </div>
            </div>

            <div style={{display: 'flex', gap: '1rem', marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid var(--border)'}}>
              <button className="btn btn-primary" onClick={onRun} disabled={loading || !featureNames.length}>
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Running...
                  </>
                ) : (
                  'Run Analysis'
                )}
              </button>
              <button className="btn btn-secondary" onClick={onReset}>
                Reset to Defaults
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes slideDown {
          from { opacity: 0; transform: translateY(-10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .upload-zone.drag-active {
          border-color: var(--accent-primary) !important;
          background: var(--accent-primary-alpha) !important;
        }
        .upload-zone.has-file {
          border-color: var(--success) !important;
          background: rgba(var(--success-rgb, 34, 197, 94), 0.1) !important;
        }
        .upload-zone:hover:not(.has-file) {
          border-color: var(--accent-primary);
        }
        .animate-spin {
          animation: spin 1s linear infinite;
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .btn-sm {
          padding: 0.375rem 0.75rem !important;
          font-size: 0.75rem !important;
        }
        code {
          background: var(--bg-tertiary);
          padding: 0.125rem 0.375rem;
          border-radius: 4px;
          font-size: 0.8em;
        }
      `}</style>
    </header>
  )
}

export default Header