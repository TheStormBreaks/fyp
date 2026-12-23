import React, { useState, useEffect, useCallback, useRef } from 'react'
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

function App() {
  const [currentStep, setCurrentStep] = useState(1)
  const [analysisResults, setAnalysisResults] = useState(null)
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

  const steps = [
    { id: 'methodology', label: 'Overview' },
    { id: 'data', label: 'Data' },
    { id: 'preprocessing', label: 'Preprocess' },
    { id: 'library', label: 'Feature library' },
    { id: 'regression', label: 'STLSQ' },
    { id: 'selection', label: 'Model selection' },
    { id: 'results', label: 'Validation' }
  ]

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
    setConfig(prev => ({ ...prev, [key]: value }))
  }

  const handleStepClick = (index) => {
    setCurrentStep(index)
  }

  // Load a built-in dataset
  const handleBuiltinSelect = async (datasetId) => {
    setLoading(true)
    setError(null)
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

  return (
    <div className="app">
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
      />

      <main className="main-content">
        <div className="container">
          {/* Progress Steps */}
          <nav className="steps-container simple-steps no-print" aria-label="Analysis steps">
            <div className="steps">
              {steps.map((step, index) => (
                <button
                  key={step.id}
                  className={`step ${index < currentStep ? 'completed' : ''} ${index === currentStep ? 'active' : ''}`}
                  onClick={() => handleStepClick(index)}
                  aria-current={index === currentStep ? 'step' : undefined}
                  disabled={loading}
                >
                  <span className="step-label">{step.label}</span>
                </button>
              ))}
            </div>
          </nav>

          {/* Error Display */}
          {error && (
            <div className="card animate-slide-up" style={{borderColor: 'var(--error)', marginBottom: '1.5rem'}}>
              <div style={{display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--error)'}}>
                <span style={{fontSize: '1.25rem'}}>⚠</span>
                <span>{error}</span>
              </div>
            </div>
          )}

          {data && (
            <div className="panels" style={{minHeight: '500px'}}>
            <MethodologyPanel
              active={currentStep === 0}
            />
            <DataPanel
              data={data}
              results={analysisResults}
              active={currentStep === 1}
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
            />
            <ModelSelectionPanel
              data={data}
              results={analysisResults}
              config={config}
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
              onThresholdChange={(threshold) => handleConfigChange('threshold', threshold)}
              featureNames={featureNames}
              timeColumn={timeColumn}
            />
            </div>
          )}

        </div>
      </main>

      <Footer />
    </div>
  )
}

export default App