/**
 * Dataset loading and parsing utilities.
 * CSV values are the only state and feature values used by the application.
 */

export async function loadCSV(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not load dataset: ${response.status} ${response.statusText}`);
  }
  return parseCSV(await response.text());
}

export async function loadLynxHareData() {
  return loadCSV('/lynx_hare_data.csv');
}

export function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/).filter(line => line.trim());
  if (lines.length < 2) {
    throw new Error('CSV must contain a header and at least one data row');
  }

  const headers = lines[0].split(',').map(header => header.trim().replace(/^"|"$/g, ''));
  const data = [];

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(',').map(value => value.trim().replace(/^"|"$/g, ''));
    if (values.length !== headers.length) {
      throw new Error(`Row ${i + 1}: expected ${headers.length} columns, got ${values.length}`);
    }

    const row = {};
    headers.forEach((header, index) => {
      const value = Number(values[index]);
      if (!Number.isFinite(value)) {
        throw new Error(`Row ${i + 1}: "${header}" must be numeric`);
      }
      row[header] = value;
    });
    data.push(row);
  }

  return data;
}

export function parseAndValidateCSV(csvText) {
  const data = parseCSV(csvText);
  if (data.length === 0) {
    throw new Error('No valid data rows found');
  }

  const timeColumn = detectTimeColumn(data);
  if (!timeColumn) {
    throw new Error('Could not detect a numeric time column');
  }

  const featureColumns = detectFeatureColumns(data, timeColumn);
  if (featureColumns.length === 0) {
    throw new Error('No numeric feature columns found besides the time column');
  }
  const sortedData = sortDataByTime(data, timeColumn);

  return {
    timeColumn,
    featureColumns,
    featureNames: featureColumns,
    data: sortedData,
    rawData: sortedData,
    nSamples: sortedData.length,
    nFeatures: featureColumns.length
  };
}

export function sortDataByTime(data, timeColumn) {
  const sorted = data
    .map((row, index) => ({ row, index }))
    .sort((a, b) => a.row[timeColumn] - b.row[timeColumn] || a.index - b.index)
    .map(item => item.row);

  return sorted.filter((row, index) => index === 0 || row[timeColumn] !== sorted[index - 1][timeColumn]);
}

export function detectTimeColumn(data) {
  if (!data.length) return null;
  const keys = Object.keys(data[0]);
  const timeCandidates = ['t', 'time', 'Year', 'year', 'Time', 'timestamp', 'Timestamp'];

  for (const candidate of timeCandidates) {
    if (keys.includes(candidate)) return candidate;
  }
  for (const key of keys) {
    if (timeCandidates.some(candidate => candidate.toLowerCase() === key.toLowerCase())) return key;
  }

  for (const key of keys) {
    const values = data.map(row => row[key]);
    let increasing = true;
    for (let i = 1; i < values.length; i++) {
      if (values[i] <= values[i - 1]) {
        increasing = false;
        break;
      }
    }
    if (increasing) return key;
  }

  return keys[0];
}

export function detectFeatureColumns(data, timeColumn) {
  if (!data.length) return [];
  const keys = Object.keys(data[0]);
  return keys.filter(key =>
    key !== timeColumn &&
    data.every(row => typeof row[key] === 'number' && Number.isFinite(row[key]))
  );
}

export function computeStats(data, featureNames) {
  const stats = {};
  featureNames.forEach(featureName => {
    const values = data.map(row => row[featureName]).filter(value => Number.isFinite(value));
    if (!values.length) {
      stats[featureName] = { n: 0, mean: 0, std: 0, min: 0, max: 0, variance: 0 };
      return;
    }
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
    stats[featureName] = {
      n: values.length,
      mean,
      std: Math.sqrt(variance),
      min: Math.min(...values),
      max: Math.max(...values),
      variance
    };
  });
  return stats;
}

export function normalizeData(X) {
  const nFeatures = X[0].length;
  const means = Array(nFeatures).fill(0);
  const stds = Array(nFeatures).fill(1);

  for (let j = 0; j < nFeatures; j++) {
    const column = X.map(row => row[j]);
    means[j] = column.reduce((sum, value) => sum + value, 0) / column.length;
    const variance = column.reduce((sum, value) => sum + (value - means[j]) ** 2, 0) / column.length;
    stds[j] = Math.sqrt(variance) || 1;
  }

  return {
    XNorm: X.map(row => row.map((value, j) => (value - means[j]) / stds[j])),
    means,
    stds
  };
}

export const DEFAULT_CONFIG = {
  threshold: 0.05,
  polyOrder: 3,
  maxIter: 20,
  alpha: 1e-3,
  includeTrig: true,
  includeInteraction: true,
  derivativeMethod: 'savgol',
  normalizeData: true
};

export function getBuiltinDatasets() {
  return [{
    id: 'lynx_hare',
    name: 'Lynx-Hare Population',
    description: 'Hudson Bay Company dataset from public CSV',
    category: 'Ecology',
    dimension: 2,
    featureNames: ['Hare', 'Lynx'],
    timeColumn: 'Year'
  }];
}

export async function loadBuiltinDataset(id) {
  if (id !== 'lynx_hare') {
    throw new Error(`Unknown dataset: ${id}`);
  }
  const data = await loadLynxHareData();
  return {
    timeColumn: 'Year',
    featureColumns: ['Hare', 'Lynx'],
    featureNames: ['Hare', 'Lynx'],
    data,
    metadata: {
      id: 'lynx_hare',
      name: 'Lynx-Hare Population',
      description: 'Hudson Bay Company dataset from public CSV',
      category: 'Ecology',
      dimension: 2,
      nSamples: data.length,
      nFeatures: 2,
      source: 'public CSV'
    }
  };
}
