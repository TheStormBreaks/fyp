import React, { useState, useEffect, useCallback, useRef } from 'react'
import { Activity, BookOpen, Database, LayoutDashboard, LineChart, Sigma, SlidersHorizontal, Table2, Target } from 'lucide-react'
import Header from './components/Header'
import DataPanel from './components/DataPanel'
import PreprocessingPanel from './components/PreprocessingPanel'
import LibraryPanel from './components/LibraryPanel'
import RegressionPanel from './components/RegressionPanel'
import ModelSelectionPanel from './components/ModelSelectionPanel'
import ResultsPanel from './components/ResultsPanel'
import MethodologyPanel from './components/MethodologyPanel'
import Footer from './components/Footer'
import { getBuiltinDatasets } from './utils/dataLoader'

const steps = [
  { id: 'overview', label: 'Overview', group: 'Analysis', Icon: LayoutDashboard },
  { id: 'data', label: 'Data & features', group: 'Analysis', Icon: Database },
  { id: 'preprocessing', label: 'Preprocessing', group: 'Analysis', Icon: Activity },
  { id: 'library', label: 'Feature library', group: 'Analysis', Icon: Table2 },
  { id: 'regression', label: 'STLSQ', group: 'Experiments', Icon: Sigma },
  { id: 'selection', label: 'Model selection', group: 'Experiments', Icon: SlidersHorizontal },
  { id: 'results', label: 'Validation', group: 'Experiments', Icon: LineChart }
]

function App() {
  const [currentStep, setCurrentStep] = useState(0)
  const [analysisResults, setAnalysisResults] = useState(null)
  const [finalizedThreshold, setFinalizedThreshold] = useState(null)
  const [config, setConfig] = useState({
    threshold: 0.05,
    polyOrder: 3,
    derivativeMethod: 'savgol',
    maxIter: 20,
    normalizeData: true
  })

  // Data source state
  const [dataSource, setDataSource] = useState('builtin') // 'builtin' | 'upload'
  const [selectedBuiltin, setSelectedBuiltin] = useState('lynx_hare')
  const [uploadedFile, setUploadedFile] = useState(null)
  const [data, setData] = useState(null)
  const [featureNames, setFeatureNames] = useState([])
  const [timeColumn, setTimeColumn] = useState(null)
  const [dataMetadata, setDataMetadata] = useState(null)
  const [loading, setLoading] = useState(false)
  const [processingStage, setProcessingStage] = useState('')
  const [thresholdLog, setThresholdLog] = useState([])
  const [error, setError] = useState(null)
  const [showConfig, setShowConfig] = useState(false)
  const [builtinDatasets, setBuiltinDatasets] = useState([])
  const workerRef = useRef(null)
  const analysisReadyRef = useRef(false)

  // Load built-in dataset list on mount
  useEffect(() => {
    setBuiltinDatasets(getBuiltinDatasets())
  }, [])

  const runAnalysis = useCallback((request = {}) => {
    setLoading(true)
    setError(null)
    setProcessingStage('Starting analysis')
    setThresholdLog([])
    if (workerRef.current) workerRef.current.terminate()

    return new Promise(resolve => {
      const worker = new Worker(new URL('./analysis.worker.js', import.meta.url), { type: 'module' })
      workerRef.current = worker
      worker.onmessage = event => {
        const message = event.data
        if (message.type === 'progress') {
          setProcessingStage(message.stage)
          if (message.kind === 'threshold') {
            setThresholdLog(current => {
              const existingIndex = current.findIndex(entry => entry.index === message.index)
              if (existingIndex < 0) return [...current, message]
              const updated = [...current]
              updated[existingIndex] = { ...updated[existingIndex], ...message }
              return updated
            })
          }
        } else if (message.type === 'complete') {
          setData(message.dataset)
          setTimeColumn(message.timeColumn)
          setFeatureNames(message.featureNames)
          setDataMetadata(message.metadata)
          setAnalysisResults(message.results)
          setLoading(false)
          setProcessingStage('')
          analysisReadyRef.current = true
          worker.terminate()
          workerRef.current = null
          resolve(message.results)
        } else if (message.type === 'error') {
          setError(message.message)
          setLoading(false)
          setProcessingStage('')
          worker.terminate()
          workerRef.current = null
          resolve(null)
        }
      }
      worker.onerror = event => {
        const message = event.message || 'Analysis worker failed'
        setError(message)
        setLoading(false)
        setProcessingStage('')
        worker.terminate()
        workerRef.current = null
        resolve(null)
      }
      worker.postMessage({ ...request, config })
    })
  }, [config])

  useEffect(() => {
    runAnalysis({
      csvUrl: '/lynx_hare_data.csv',
      metadata: { id: 'lynx_hare', name: 'Lynx-Hare Population', source: 'sample CSV' }
    }).catch(err => setError(err.message))
    return () => workerRef.current?.terminate()
  }, [])

  useEffect(() => {
    if (!analysisReadyRef.current || !data || !featureNames.length) return
    const timer = setTimeout(() => {
      runAnalysis({ data, featureNames, timeColumn, metadata: dataMetadata }).catch(err => setError(err.message))
    }, 250)
    return () => clearTimeout(timer)
  }, [config])

  const handleConfigChange = (key, value) => {
    if (config[key] !== value) setFinalizedThreshold(null)
    setConfig(prev => ({ ...prev, [key]: value }))
  }

  const handleStepClick = (index) => {
    setCurrentStep(index)
    window.scrollTo(0, 0)
  }

  const handleExportResults = () => {
    if (!analysisResults) return
    const blob = new Blob([JSON.stringify({
      dataset: dataMetadata,
      timeColumn,
      featureNames,
      config,
      results: analysisResults
    }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${dataMetadata?.name || 'sindy-results'}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }

  // Load a built-in dataset
  const handleBuiltinSelect = async (datasetId) => {
    setLoading(true)
    setError(null)
    setFinalizedThreshold(null)
    setData(null)
    setAnalysisResults(null)
    setDataMetadata(null)
    setDataSource('builtin')
    setSelectedBuiltin(datasetId)
    setUploadedFile(null)
    try {
      const selected = builtinDatasets.find(dataset => dataset.id === datasetId)
      await runAnalysis({
        csvUrl: '/lynx_hare_data.csv',
        metadata: { ...selected, source: 'sample CSV' }
      })
    } catch (err) {
      setError(err.message)
    }
  }

  // Handle CSV file upload
  const handleFileUpload = async (file) => {
    if (!file) return

    // Validate file type
    if (!/\.(csv|txt)$/i.test(file.name)) {
      setError('Please upload a CSV file')
      return
    }

    setDataSource('upload')
    setFinalizedThreshold(null)
    setUploadedFile(file)
    setSelectedBuiltin(null)
    setCurrentStep(1)
    setLoading(true)
    setError(null)
    setData(null)
    setAnalysisResults(null)
    setDataMetadata(null)
    setProcessingStage('Reading uploaded file')
    try {
      const csvText = await file.text()
      await runAnalysis({
        csvText,
        metadata: { name: file.name, source: 'uploaded CSV' }
      })
    } catch (err) {
      setError(err.message)
      setLoading(false)
      setProcessingStage('')
    }
  }

  // Clear upload and go back to built-in
  const handleClearUpload = async () => {
    setUploadedFile(null)
    setFinalizedThreshold(null)
    setDataSource('builtin')
    setSelectedBuiltin('lynx_hare')
    setData(null)
    setAnalysisResults(null)
    setDataMetadata(null)
    try {
      await runAnalysis({
        csvUrl: '/lynx_hare_data.csv',
        metadata: { id: 'lynx_hare', name: 'Lynx-Hare Population', source: 'sample CSV' }
      })
    } catch (err) {
      setError(err.message)
    }
  }

  const activePage = steps[currentStep]
  const isMethodology = currentStep === steps.length
  const pageTitle = currentStep === 0
    ? dataMetadata?.name || 'Overview'
    : isMethodology ? 'Methodology' : activePage.label
  const pageDescription = [
    'Review the observed time series, discovered equations, and model performance.',
    'Inspect the uploaded samples, data quality, and summary statistics.',
    'Explore the derivative estimates and preprocessing choices used by the model.',
    'Review the candidate terms generated from the dataset features.',
    'See how sequential thresholding builds sparse governing equations.',
    'Compare model-selection criteria and the selected sparse model.',
    'Compare SINDy and traditional regression predictions with the actual dataset values.'
  ][currentStep] || 'Learn how the SINDy analysis pipeline turns data into a governing equation.'

  return (
    <div className="workspace-shell">
      <aside className="workspace-sidebar">
        <div className="workspace-brand">
          <svg viewBox="0 0 44 44" width="38" height="38" aria-hidden="true">
            <g stroke="currentColor" fill="none" strokeWidth="1.7">
              {[0, 60, 120].map(angle => (
                <ellipse key={angle} cx="22" cy="22" rx="8" ry="20" transform={`rotate(${angle} 22 22)`} />
              ))}
            </g>
            <circle cx="22" cy="22" r="2.8" fill="currentColor" />
          </svg>
          <div>
            <strong>SINDy</strong>
            <span>Equation lab</span>
          </div>
        </div>
        <nav className="workspace-nav" aria-label="Analysis steps">
          {['Analysis', 'Experiments'].map(group => (
            <div key={group}>
              <div className="workspace-nav-title">{group}</div>
              {steps.map((step, index) => {
                if (step.group !== group) return null
                const Icon = step.Icon
                return (
                  <button
                    key={step.id}
                    type="button"
                    className="workspace-nav-item"
                    aria-current={index === currentStep ? 'page' : undefined}
                    onClick={() => handleStepClick(index)}
                    disabled={loading}
                  >
                    <Icon aria-hidden="true" />
                    <span>{step.label}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </nav>
        <div className="workspace-rail-footer">
          <button
            type="button"
            className="workspace-nav-item workspace-methodology-link"
            aria-current={isMethodology ? 'page' : undefined}
            onClick={() => handleStepClick(steps.length)}
          >
            <BookOpen aria-hidden="true" />
            <span>Methodology</span>
          </button>
          <p>Sparse Identification of Nonlinear Dynamics</p>
        </div>
      </aside>

      <main className="workspace-main">
        <Header
          config={config}
          onConfigChange={handleConfigChange}
          showConfig={showConfig}
          setShowConfig={setShowConfig}
          loading={loading}
          processingStage={processingStage}
          thresholdLog={thresholdLog}
          dataSource={dataSource}
          selectedBuiltin={selectedBuiltin}
          builtinDatasets={builtinDatasets}
          onBuiltinSelect={handleBuiltinSelect}
          onFileUpload={handleFileUpload}
          uploadedFile={uploadedFile}
          onClearUpload={handleClearUpload}
          onExportResults={handleExportResults}
          hasResults={Boolean(analysisResults)}
        />
        <div className="workspace-content">
          <div className="workspace-intro">
            <div className="workspace-eyebrow">
              {dataMetadata?.source || 'Dataset'} <span>/</span> {data?.length?.toLocaleString() || '—'} samples
            </div>
            <h1>{pageTitle}</h1>
            <p>{currentStep === 0 && dataMetadata?.description ? dataMetadata.description : pageDescription}</p>
          </div>

          {error && (
            <div className="workspace-alert" role="alert">
              <strong>Analysis error</strong>
              <span>{error}</span>
            </div>
          )}

          {data ? (
            <div className="workspace-page">
              <DataPanel
                data={data}
                results={analysisResults}
                active={currentStep === 0 || currentStep === 1}
                compact={currentStep === 0}
                onInspectData={() => handleStepClick(1)}
                loading={loading}
                featureNames={featureNames}
                timeColumn={timeColumn}
                dataMetadata={dataMetadata}
              />
              <PreprocessingPanel
                data={data}
                results={analysisResults}
                active={currentStep === 2}
                loading={loading}
                featureNames={featureNames}
                timeColumn={timeColumn}
                config={config}
                onConfigChange={handleConfigChange}
              />
              <LibraryPanel
                data={data}
                results={analysisResults}
                config={config}
                active={currentStep === 3}
                loading={loading}
                featureNames={featureNames}
                timeColumn={timeColumn}
              />
              <RegressionPanel
                data={data}
                results={analysisResults}
                config={config}
                active={currentStep === 4}
                loading={loading}
                featureNames={featureNames}
                timeColumn={timeColumn}
                onConfigChange={handleConfigChange}
              />
              <ModelSelectionPanel
                data={data}
                results={analysisResults}
                config={config}
                finalizedThreshold={finalizedThreshold}
                onFinalizeEquation={() => setFinalizedThreshold(config.threshold)}
                onFinalizeThreshold={threshold => {
                  setConfig(previous => ({ ...previous, threshold }))
                  setFinalizedThreshold(threshold)
                }}
                active={currentStep === 5}
                loading={loading}
                featureNames={featureNames}
                timeColumn={timeColumn}
              />
              <ResultsPanel
                data={data}
                results={analysisResults}
                config={config}
                active={currentStep === 6}
                loading={loading}
                featureNames={featureNames}
                timeColumn={timeColumn}
                finalizedThreshold={finalizedThreshold}
              />
              <MethodologyPanel active={isMethodology} />
            </div>
          ) : (
            <section className="workspace-loading-card" role="status">
              <span className="animate-spin" aria-hidden="true">◌</span>
              <div>
                <strong>{loading ? processingStage || 'Preparing analysis' : 'No dataset loaded'}</strong>
                <p>{loading ? 'The analysis runs locally while your data is prepared.' : 'Choose a sample dataset or upload a CSV to begin.'}</p>
              </div>
            </section>
          )}
          <Footer />
        </div>
      </main>
    </div>
  )
}

export default App