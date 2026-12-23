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
  const delimiter = detectCSVDelimiter(text);
  const rows = parseCSVRows(text, delimiter);
  if (rows.length < 2) {
    throw new Error('CSV must contain a header and at least one data row');
  }

  const headers = rows[0].map((header, index) =>
    (index === 0 ? header.replace(/^\uFEFF/, '') : header).trim()
  );
  if (headers.some(header => !header)) {
    throw new Error('CSV headers must not be empty');
  }
  const data = [];

  for (let i = 1; i < rows.length; i++) {
    const values = rows[i].map(value => value.trim());
    if (values.length !== headers.length) {
      throw new Error(`Row ${i + 1}: expected ${headers.length} columns, got ${values.length}`);
    }

    const row = {};
    headers.forEach((header, index) => {
      const value = values[index];
      const isGroupedNumber = /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?([eE][+-]?\d+)?$/.test(value);
      const numericValue = value === ''
        ? NaN
        : Number(isGroupedNumber ? value.replace(/,/g, '') : value);
      row[header] = Number.isFinite(numericValue)
        ? Number(numericValue.toPrecision(5))
        : value;
    });
    data.push(row);
  }

  return data;
}

function detectCSVDelimiter(text) {
  const firstLine = text.split(/\r?\n/).find(line => line.trim()) || '';
  const counts = { ',': 0, '\t': 0, ';': 0 };
  let inQuotes = false;

  for (let i = 0; i < firstLine.length; i++) {
    const char = firstLine[i];
    if (char === '"' && firstLine[i + 1] === '"' && inQuotes) {
      i++;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes && Object.prototype.hasOwnProperty.call(counts, char)) {
      counts[char]++;
    }
  }

  return Object.entries(counts).reduce((best, entry) =>
    entry[1] > best[1] ? entry : best
  , [',', -1])[0];
}

function parseCSVRows(text, delimiter) {
  const rows = [];
  let row = [];
  let value = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        value += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        value += char;
      }
    } else if (char === '"' && value === '') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(value);
      value = '';
    } else if (char === '\n' || char === '\r') {
      row.push(value);
      if (row.some(cell => cell.trim() !== '')) rows.push(row);
      row = [];
      value = '';
      if (char === '\r' && text[i + 1] === '\n') i++;
    } else {
      value += char;
    }
  }

  if (inQuotes) {
    throw new Error('CSV contains an unterminated quoted field');
  }
  row.push(value);
  if (row.some(cell => cell.trim() !== '')) rows.push(row);
  return rows;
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
  const numericCount = key =>
    data.filter(row => typeof row[key] === 'number' && Number.isFinite(row[key])).length;
  const isUsableNumericColumn = key =>
    numericCount(key) >= Math.max(3, Math.ceil(data.length * 0.5));

  for (const candidate of timeCandidates) {
    if (keys.includes(candidate)) {
      return isUsableNumericColumn(candidate) ? candidate : null;
    }
  }
  for (const key of keys) {
    if (timeCandidates.some(candidate => candidate.toLowerCase() === key.toLowerCase())) {
      return isUsableNumericColumn(key) ? key : null;
    }
  }

  const numericColumns = keys.filter(isUsableNumericColumn);
  if (numericColumns.length < 2) return null;

  for (const key of keys) {
    if (!isUsableNumericColumn(key)) continue;
    const values = data.map(row => row[key]).filter(Number.isFinite);
    let increasing = true;
    for (let i = 1; i < values.length; i++) {
      if (values[i] <= values[i - 1]) {
        increasing = false;
        break;
      }
    }
    if (increasing) return key;
  }

  return null;
}

export function detectFeatureColumns(data, timeColumn) {
  if (!data.length) return [];
  const keys = Object.keys(data[0]);
  const minimumNumericValues = Math.max(3, Math.ceil(data.length * 0.5));
  return keys.filter(key =>
    key !== timeColumn &&
    data.filter(row => typeof row[key] === 'number' && Number.isFinite(row[key])).length >= minimumNumericValues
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
