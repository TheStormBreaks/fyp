import { runSINDyAnalysis } from './algorithms/sindy';
import {
  detectFeatureColumns,
  detectTimeColumn,
  parseCSV,
  sortDataByTime
} from './utils/dataLoader';

self.onmessage = async ({ data: request }) => {
  try {
    let dataset;
    let timeColumn;
    let featureNames;
    let duplicateTimeRowsRemoved = 0;

    if (request.csvUrl) {
      self.postMessage({ type: 'progress', stage: 'Loading dataset file' });
      const response = await fetch(request.csvUrl);
      if (!response.ok) {
        throw new Error(`Could not load dataset: ${response.status} ${response.statusText}`);
      }
      request.csvText = await response.text();
    }

    if (request.csvText !== undefined) {
      self.postMessage({ type: 'progress', stage: 'Reading CSV rows' });
      await new Promise(resolve => setTimeout(resolve, 0));
      dataset = parseCSV(request.csvText);
      timeColumn = detectTimeColumn(dataset);
      if (!timeColumn) throw new Error('Could not detect a numeric time column');
      featureNames = detectFeatureColumns(dataset, timeColumn);
      if (!featureNames.length) throw new Error('No numeric feature columns found besides the time column');
      self.postMessage({ type: 'progress', stage: `Sorting ${dataset.length} rows by ${timeColumn}` });
      await new Promise(resolve => setTimeout(resolve, 0));
      const originalRowCount = dataset.length;
      dataset = sortDataByTime(dataset, timeColumn);
      duplicateTimeRowsRemoved = originalRowCount - dataset.length;
    } else {
      timeColumn = request.timeColumn || detectTimeColumn(request.data);
      featureNames = request.featureNames || detectFeatureColumns(request.data, timeColumn);
      self.postMessage({ type: 'progress', stage: `Sorting ${request.data.length} rows by ${timeColumn}` });
      await new Promise(resolve => setTimeout(resolve, 0));
      const originalRowCount = request.data.length;
      dataset = sortDataByTime(request.data, timeColumn);
      duplicateTimeRowsRemoved = originalRowCount - dataset.length;
    }

    const results = await runSINDyAnalysis(
      dataset,
      featureNames,
      request.config,
      timeColumn,
      progress => self.postMessage(
        typeof progress === 'string'
          ? { type: 'progress', stage: progress }
          : { type: 'progress', ...progress }
      )
    );
    self.postMessage({
      type: 'complete',
      results,
      dataset,
      timeColumn,
      featureNames,
      metadata: {
        ...request.metadata,
        nSamples: dataset.length,
        nFeatures: featureNames.length,
        duplicateTimeRowsRemoved
      }
    });
  } catch (error) {
    self.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : String(error)
    });
  }
};
