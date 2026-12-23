import { runSINDyAnalysis } from './algorithms/sindy';
import {
  detectFeatureColumns,
  detectTimeColumn,
  parseCSV,
  sortDataByTime
} from './utils/dataLoader';

function addRowIndexTimeColumn(data) {
  const keys = new Set(data.flatMap(row => Object.keys(row)));
  let timeColumn = 'Row index';
  let suffix = 2;
  while (keys.has(timeColumn)) {
    timeColumn = `Row index ${suffix}`;
    suffix++;
  }

  return {
    timeColumn,
    data: data.map((row, index) => ({ ...row, [timeColumn]: index }))
  };
}

function transposeFeatureRows(data) {
  if (data.length < 2) return null;
  const headers = Object.keys(data[0]);
  const labelColumn = headers.find(key => {
    const labels = data.map(row => row[key]);
    return labels.every(name => typeof name === 'string' && name.trim()) &&
      new Set(labels).size === labels.length;
  });
  if (!labelColumn) return null;
  const featureNames = data.map(row => row[labelColumn]);

  const timeHeaders = headers.filter(header => header !== labelColumn)
    .map(header => ({ header, time: Number(header) }))
    .filter(({ header, time }) => header.trim() !== '' && Number.isFinite(time));
  if (timeHeaders.length < 12 || data.length >= timeHeaders.length) return null;

  let timeColumn = 'Time';
  const featureNameSet = new Set(featureNames);
  let suffix = 2;
  while (featureNameSet.has(timeColumn)) {
    timeColumn = `Time ${suffix}`;
    suffix++;
  }

  const transposed = timeHeaders.map(({ header, time }) => {
    const entries = [[timeColumn, time]];
    data.forEach((row, index) => entries.push([featureNames[index], row[header]]));
    return Object.fromEntries(entries);
  });

  if (transposed.filter(row => featureNames.every(feature => Number.isFinite(row[feature]))).length < 12) return null;
  return { data: transposed, featureNames, timeColumn };
}

self.onmessage = async ({ data: request }) => {
  try {
    let dataset;
    let timeColumn;
    let featureNames;
    let duplicateTimeRowsRemoved = 0;
    let nonNumericRowsRemoved = 0;
    let timeColumnGenerated = false;
    let rowsTransposed = false;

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
      const transposed = transposeFeatureRows(dataset);
      if (transposed) {
        dataset = transposed.data;
        featureNames = transposed.featureNames;
        timeColumn = transposed.timeColumn;
        rowsTransposed = true;
        self.postMessage({
          type: 'progress',
          stage: `Detected ${featureNames.length} named feature rows; transposed into ${dataset.length} samples`
        });
      } else {
        timeColumn = detectTimeColumn(dataset);
        if (!timeColumn) {
          const rowIndex = addRowIndexTimeColumn(dataset);
          dataset = rowIndex.data;
          timeColumn = rowIndex.timeColumn;
          timeColumnGenerated = true;
          self.postMessage({
            type: 'progress',
            stage: `No numeric time column found; using row order for ${dataset.length} samples`
          });
        }
        featureNames = detectFeatureColumns(dataset, timeColumn);
      }
      if (!featureNames.length) throw new Error('No numeric feature columns found besides the time column');
      const originalRowCount = dataset.length;
      dataset = dataset.filter(row =>
        Number.isFinite(row[timeColumn]) &&
        featureNames.every(feature => Number.isFinite(row[feature]))
      );
      nonNumericRowsRemoved = originalRowCount - dataset.length;
      if (nonNumericRowsRemoved > 0) {
        self.postMessage({
          type: 'progress',
          stage: `Skipped ${nonNumericRowsRemoved} rows with missing or nonnumeric time/feature values`
        });
      }
      self.postMessage({
        type: 'progress',
        stage: timeColumnGenerated
          ? `Keeping ${dataset.length} rows in file order`
          : `Sorting ${dataset.length} rows by ${timeColumn}`
      });
      await new Promise(resolve => setTimeout(resolve, 0));
      if (!timeColumnGenerated) dataset = sortDataByTime(dataset, timeColumn);
      duplicateTimeRowsRemoved = originalRowCount - nonNumericRowsRemoved - dataset.length;
    } else {
      timeColumn = request.timeColumn || detectTimeColumn(request.data);
      dataset = request.data;
      if (!timeColumn || !dataset.every(row =>
        typeof row[timeColumn] === 'number' && Number.isFinite(row[timeColumn])
      )) {
        const rowIndex = addRowIndexTimeColumn(dataset);
        dataset = rowIndex.data;
        timeColumn = rowIndex.timeColumn;
        timeColumnGenerated = true;
        self.postMessage({
          type: 'progress',
          stage: `No numeric time column found; using row order for ${dataset.length} samples`
        });
      }
      featureNames = request.featureNames || detectFeatureColumns(dataset, timeColumn);
      const originalRowCount = dataset.length;
      dataset = dataset.filter(row =>
        Number.isFinite(row[timeColumn]) &&
        featureNames.every(feature => Number.isFinite(row[feature]))
      );
      nonNumericRowsRemoved = originalRowCount - dataset.length;
      self.postMessage({
        type: 'progress',
        stage: timeColumnGenerated
          ? `Keeping ${dataset.length} rows in file order`
          : `Sorting ${dataset.length} rows by ${timeColumn}`
      });
      await new Promise(resolve => setTimeout(resolve, 0));
      if (!timeColumnGenerated) dataset = sortDataByTime(dataset, timeColumn);
      duplicateTimeRowsRemoved = originalRowCount - nonNumericRowsRemoved - dataset.length;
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
        duplicateTimeRowsRemoved,
        nonNumericRowsRemoved,
        timeColumnGenerated,
        rowsTransposed
      }
    });
  } catch (error) {
    self.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : String(error)
    });
  }
};
