/**
 * SINDy (Sparse Identification of Nonlinear Dynamics) - Client-side Implementation
 *
 * This is a JavaScript port of the SINDy algorithm for browser-based execution.
 * Based on: Brunton et al. (2016) "Discovering governing equations from data by
 * sparse identification of nonlinear dynamical systems" - PNAS
 *
 * Features:
 * - Feature library construction (polynomial, trigonometric, interaction terms)
 * - Numerical derivative estimation (finite differences, Savitzky-Golay)
 * - STLSQ (Sequential Thresholded Least Squares) sparse regression
 * - Model selection metrics (AIC, BIC, R²)
 */

export class SINDy {
  constructor(options = {}) {
    this.threshold = options.threshold || 0.05;
    this.maxIter = options.maxIter || 20;
    this.alpha = options.alpha || 1e-3;
    this.polyOrder = options.polyOrder || 3;
    this.includeTrig = options.includeTrig !== false;
    this.includeInteraction = options.includeInteraction !== false;
    this.derivativeMethod = options.derivativeMethod || 'savgol';

    // Internal state
    this.coefficients = null;
    this.libraryTerms = null;
    this.libraryNames = null;
    this.featureNames = null;
  }

  /**
   * Build the library of candidate functions Θ(X)
   * @param {number[][]} X - State data (n_samples x n_features)
   * @returns {Object} Library matrix and metadata
   */
  buildLibrary(X) {
    const nSamples = X.length;
    const nFeatures = X[0].length;
    const terms = [];
    const termNames = [];
    const termValues = [];

    // Constant term
    terms.push('constant');
    termNames.push('1');
    termValues.push(new Array(nSamples).fill(1));

    // Linear terms
    for (let i = 0; i < nFeatures; i++) {
      terms.push(`x${i}`);
      termNames.push(`x${i + 1}`);
      termValues.push(X.map(row => row[i]));
    }

    // Polynomial terms up to polyOrder
    for (let order = 2; order <= this.polyOrder; order++) {
      const generateCombos = (start, remaining, current) => {
        if (remaining === 0) {
          const name = current.map(idx => `x${idx + 1}`).join('');
          const vals = X.map(row => current.reduce((prod, idx) => prod * row[idx], 1));
          terms.push(current.join(','));
          termNames.push(name);
          termValues.push(vals);
          return;
        }
        for (let i = start; i < nFeatures; i++) {
          generateCombos(i, remaining - 1, [...current, i]);
        }
      };
      generateCombos(0, order, []);
    }

    // Trigonometric terms
    if (this.includeTrig) {
      for (let i = 0; i < nFeatures; i++) {
        terms.push(`sin(x${i})`);
        termNames.push(`sin(x${i + 1})`);
        termValues.push(X.map(row => Math.sin(row[i])));

        terms.push(`cos(x${i})`);
        termNames.push(`cos(x${i + 1})`);
        termValues.push(X.map(row => Math.cos(row[i])));
      }
    }

    // Interaction terms
    if (this.includeInteraction && nFeatures >= 2) {
      for (let i = 0; i < nFeatures; i++) {
        for (let j = 0; j < nFeatures; j++) {
          if (i !== j) {
            terms.push(`x${i}*sin(x${j})`);
            termNames.push(`x${i + 1}·sin(x${j + 1})`);
            termValues.push(X.map(row => row[i] * Math.sin(row[j])));

            terms.push(`x${i}*cos(x${j})`);
            termNames.push(`x${i + 1}·cos(x${j + 1})`);
            termValues.push(X.map(row => row[i] * Math.cos(row[j])));
          }
        }
      }
    }

    // Transpose to get n_samples x n_terms matrix
    const Theta = termValues[0].map((_, i) => termValues.map(col => col[i]));

    this.libraryTerms = terms;
    this.libraryNames = termNames;

    return { Theta, terms, termNames, termValues };
  }

  /**
   * Compute numerical derivatives dX/dt
   * @param {number[][]} X - State data
   * @param {number[]} t - Time points
   * @param {string} method - Derivative method
   * @returns {number[][]} Derivatives
   */
  computeDerivatives(X, t, method = 'savgol') {
    const nSamples = X.length;
    const nFeatures = X[0].length;
    const dXdt = Array(nSamples).fill().map(() => Array(nFeatures).fill(0));

    if (method === 'finite_diff') {
      // Central differences for interior points
      for (let i = 1; i < nSamples - 1; i++) {
        const dt = t[i + 1] - t[i - 1];
        for (let j = 0; j < nFeatures; j++) {
          dXdt[i][j] = (X[i + 1][j] - X[i - 1][j]) / dt;
        }
      }
      // Forward/backward differences for boundaries
      for (let j = 0; j < nFeatures; j++) {
        dXdt[0][j] = (X[1][j] - X[0][j]) / (t[1] - t[0]);
        dXdt[nSamples - 1][j] = (X[nSamples - 1][j] - X[nSamples - 2][j]) / (t[nSamples - 1] - t[nSamples - 2]);
      }
    } else if (method === 'savgol') {
      // Simplified Savitzky-Golay (5-point, 2nd order polynomial)
      // Coefficients for 1st derivative: [-2, -1, 0, 1, 2] / (10 * dt)
      const coeffs = [-0.2, -0.1, 0, 0.1, 0.2];
      const halfWindow = 2;

      for (let i = 0; i < nSamples; i++) {
        const isInterior = i >= halfWindow && i < nSamples - halfWindow;
        const localSteps = isInterior
          ? Array.from({ length: 2 * halfWindow }, (_, step) => t[i - halfWindow + step + 1] - t[i - halfWindow + step])
          : [];
        const referenceStep = localSteps[0];
        const hasUniformSpacing = localSteps.length > 0 && localSteps.every(step =>
          Math.abs(step - referenceStep) <= 1e-8 * Math.max(1, Math.abs(referenceStep))
        );

        if (!hasUniformSpacing) {
          const left = i === 0 ? 0 : i - 1;
          const right = i === nSamples - 1 ? nSamples - 1 : i + 1;
          const dt = t[right] - t[left];
          for (let j = 0; j < nFeatures; j++) {
            dXdt[i][j] = (X[right][j] - X[left][j]) / dt;
          }
          continue;
        }

        for (let j = 0; j < nFeatures; j++) {
          let sum = 0;
          for (let k = -halfWindow; k <= halfWindow; k++) {
            const idx = i + k;
            sum += coeffs[k + halfWindow] * X[idx][j];
          }
          dXdt[i][j] = sum / referenceStep;
        }
      }
    } else if (method === 'spline') {
      // Cubic spline interpolation (simplified - use finite diff as fallback)
      return this.computeDerivatives(X, t, 'finite_diff');
    }

    return dXdt;
  }

  /**
   * Matrix multiplication
   */
  static multiply(A, B) {
    const m = A.length;
    const n = A[0].length;
    const p = B[0].length;
    const C = Array(m).fill().map(() => Array(p).fill(0));
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < p; j++) {
        for (let k = 0; k < n; k++) {
          C[i][j] += A[i][k] * B[k][j];
        }
      }
    }
    return C;
  }

  /**
   * Matrix transpose
   */
  static transpose(A) {
    return A[0].map((_, i) => A.map(row => row[i]));
  }

  /**
   * Solve linear system Ax = b using Gaussian elimination
   */
  static solve(A, b) {
    const n = A.length;
    // Augment matrix
    const M = A.map((row, i) => [...row, b[i][0]]);

    for (let i = 0; i < n; i++) {
      // Partial pivoting
      let maxRow = i;
      for (let k = i + 1; k < n; k++) {
        if (Math.abs(M[k][i]) > Math.abs(M[maxRow][i])) maxRow = k;
      }
      [M[i], M[maxRow]] = [M[maxRow], M[i]];

      // Normalize pivot row
      const pivot = M[i][i];
      if (Math.abs(pivot) < 1e-12) continue;
      for (let j = i; j <= n; j++) M[i][j] /= pivot;

      // Eliminate other rows
      for (let k = 0; k < n; k++) {
        if (k !== i) {
          const factor = M[k][i];
          for (let j = i; j <= n; j++) M[k][j] -= factor * M[i][j];
        }
      }
    }

    return M.map(row => [row[n]]);
  }

  /**
   * STLSQ (Sequential Thresholded Least Squares)
   * @param {number[][]} Theta - Library matrix
   * @param {number[]} y - Target derivatives
   * @returns {number[]} Sparse coefficients
   */
  initialRidgeCoefficients(Theta, y) {
    const nLib = Theta[0].length;
    const ThetaT = SINDy.transpose(Theta);
    const TT = SINDy.multiply(ThetaT, Theta);
    for (let i = 0; i < nLib; i++) TT[i][i] += this.alpha;
    const Ty = SINDy.multiply(ThetaT, y.map(v => [v]));
    return SINDy.solve(TT, Ty).map(v => v[0]);
  }

  refitThresholded(Theta, y, initialCoefficients, threshold) {
    let xi = [...initialCoefficients];
    for (let iter = 0; iter < this.maxIter; iter++) {
      const small = xi.map(v => Math.abs(v) < threshold);
      const newXi = xi.map((v, i) => small[i] ? 0 : v);

      const big = newXi.map((v, i) => v !== 0);
      if (!big.some(v => v)) break;

      // Refit on active terms
      const activeIdx = big.map((v, i) => v ? i : -1).filter(i => i >= 0);
      const ThetaActive = Theta.map(row => activeIdx.map(i => row[i]));
      const TTActive = SINDy.multiply(SINDy.transpose(ThetaActive), ThetaActive);
      for (let i = 0; i < activeIdx.length; i++) TTActive[i][i] += this.alpha;
      const TyActive = SINDy.multiply(SINDy.transpose(ThetaActive), y.map(v => [v]));

      const xiActive = SINDy.solve(TTActive, TyActive).map(v => v[0]);
      activeIdx.forEach((idx, i) => { newXi[idx] = xiActive[i]; });

      // Check convergence
      if (xi.every((v, i) => Math.abs(v - newXi[i]) < 1e-6)) break;
      xi = newXi;
    }

    return xi;
  }

  stlsq(Theta, y) {
    const initialCoefficients = this.initialRidgeCoefficients(Theta, y);
    return this.refitThresholded(Theta, y, initialCoefficients, this.threshold);
  }

  /**
   * Compute STLSQ regularization path for visualization
   * @param {number[][]} Theta - Library matrix
   * @param {number[]} y - Target derivatives
   * @param {number[]} thresholds - Array of threshold values
   * @returns {number[][]} Coefficient paths
   */
  stlsqPath(Theta, y, thresholds) {
    const initialCoefficients = this.initialRidgeCoefficients(Theta, y);
    return thresholds.map(threshold =>
      this.refitThresholded(Theta, y, initialCoefficients, threshold)
    );
  }

  /**
   * Fit the SINDy model to data
   * @param {number[][]} X - State data
   * @param {number[]} t - Time points
   * @returns {SINDy} this
   */
  fit(X, t) {
    // Build library
    const { Theta, terms, termNames } = this.buildLibrary(X);
    this.libraryTerms = terms;
    this.libraryNames = termNames;

    // Compute derivatives
    const dXdt = this.computeDerivatives(X, t, this.derivativeMethod);

    // Fit each equation
    const nFeatures = X[0].length;
    this.coefficients = Array(nFeatures).fill().map(() => Array(Theta[0].length).fill(0));

    for (let j = 0; j < nFeatures; j++) {
      const y = dXdt.map(row => row[j]);
      this.coefficients[j] = this.stlsq(Theta, y);
    }

    return this;
  }

  /**
   * Predict derivatives using discovered model
   * @param {number[][]} X - State data
   * @returns {number[][]} Predicted derivatives
   */
  predict(X) {
    const { Theta } = this.buildLibrary(X);
    const nSamples = X.length;
    const nFeatures = this.coefficients.length;
    const predictions = Array(nSamples).fill().map(() => Array(nFeatures).fill(0));

    for (let i = 0; i < nSamples; i++) {
      for (let j = 0; j < nFeatures; j++) {
        let sum = 0;
        for (let k = 0; k < Theta[0].length; k++) {
          sum += Theta[i][k] * this.coefficients[j][k];
        }
        predictions[i][j] = sum;
      }
    }

    return predictions;
  }

  /**
   * Integrate ODE using RK4 from initial conditions
   * @param {number[]} x0 - Initial state
   * @param {number[]} t - Time points
   * @returns {number[][]} Integrated trajectory
   */
  integrate(x0, t) {
    const nSteps = t.length;
    const nFeatures = x0.length;
    const trajectory = Array(nSteps).fill().map(() => Array(nFeatures).fill(0));
    trajectory[0] = [...x0];

    // Helper to compute dx/dt at a given state
    const computeDerivatives = (x) => {
      const { Theta } = this.buildLibrary([x]);
      const derivs = Array(nFeatures).fill(0);
      for (let j = 0; j < nFeatures; j++) {
        let sum = 0;
        for (let k = 0; k < Theta[0].length; k++) {
          sum += Theta[0][k] * this.coefficients[j][k];
        }
        derivs[j] = sum;
      }
      return derivs;
    };

    // RK4 integration
    for (let i = 0; i < nSteps - 1; i++) {
      const dt = t[i + 1] - t[i];
      const x = trajectory[i];

      const k1 = computeDerivatives(x);
      const x2 = x.map((v, j) => v + 0.5 * dt * k1[j]);
      const k2 = computeDerivatives(x2);
      const x3 = x.map((v, j) => v + 0.5 * dt * k2[j]);
      const k3 = computeDerivatives(x3);
      const x4 = x.map((v, j) => v + dt * k3[j]);
      const k4 = computeDerivatives(x4);

      trajectory[i + 1] = x.map((v, j) => v + (dt / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
    }

    return trajectory;
  }

  /**
   * Get equations as human-readable strings
   * @param {string[]} featureNames - Names of state variables
   * @param {number} precision - Decimal precision
   * @returns {string[]} Equations
   */
  equations(featureNames = null, precision = 4) {
    if (!this.coefficients || !this.libraryNames) return [];

    if (!featureNames) {
      featureNames = this.coefficients.map((_, i) => `x${i + 1}`);
    }

    const eqs = [];
    for (let j = 0; j < this.coefficients.length; j++) {
      const terms = [];
      for (let i = 0; i < this.coefficients[j].length; i++) {
        const coeff = this.coefficients[j][i];
        if (Math.abs(coeff) > 1e-10) {
          const name = this.libraryNames[i];
          if (name === '1') {
            terms.push(coeff.toFixed(precision));
          } else {
            terms.push(`${coeff.toFixed(precision)}·${name}`);
          }
        }
      }

      if (terms.length > 0) {
        eqs.push(`d${featureNames[j]}/dt = ${terms.join(' + ')}`);
      } else {
        eqs.push(`d${featureNames[j]}/dt = 0`);
      }
    }

    return eqs;
  }

  /**
   * Get model summary for visualization
   */
  getModelSummary(featureNames = null) {
    if (!featureNames) {
      featureNames = this.coefficients.map((_, i) => `x${i + 1}`);
    }

    const summary = {
      nFeatures: this.coefficients.length,
      nLibraryTerms: this.libraryNames?.length || 0,
      equations: this.equations(featureNames),
      coefficients: this.coefficients,
      libraryTerms: this.libraryNames,
      activeTerms: []
    };

    for (let j = 0; j < this.coefficients.length; j++) {
      const active = [];
      for (let i = 0; i < this.coefficients[j].length; i++) {
        const coeff = this.coefficients[j][i];
        if (Math.abs(coeff) > 1e-10) {
          active.push({
            term: this.libraryNames[i],
            coefficient: coeff,
            equation: featureNames[j]
          });
        }
      }
      summary.activeTerms.push(active);
    }

    return summary;
  }

  /**
   * Compute model selection metrics
   */
  computeMetrics(X, t, dXdtTrue, dXdtPred) {
    const nSamples = X.length;
    const nFeatures = X[0].length;
    const metrics = {};

    for (let j = 0; j < nFeatures; j++) {
      const yTrue = dXdtTrue.map(row => row[j]);
      const yPred = dXdtPred.map(row => row[j]);
      const residuals = yTrue.map((v, i) => v - yPred[i]);
      const rss = residuals.reduce((sum, v) => sum + v * v, 0);
      const k = this.coefficients[j].filter(v => Math.abs(v) > 1e-10).length;
      const tss = yTrue.reduce((sum, v) => sum + Math.pow(v - (yTrue.reduce((a, b) => a + b, 0) / nSamples)), 2);

      metrics[`feature_${j}`] = {
        RSS: rss,
        AIC: rss > 0 ? nSamples * Math.log(rss / nSamples) + 2 * k : -Infinity,
        BIC: rss > 0 ? nSamples * Math.log(rss / nSamples) + k * Math.log(nSamples) : -Infinity,
        activeTerms: k,
        R2: tss > 0 ? 1 - rss / tss : 0,
        RMSE: Math.sqrt(rss / nSamples)
      };
    }

    return metrics;
  }
}

/**
 * Normalize data (z-score)
 */
export function normalizeData(X) {
  const nFeatures = X[0].length;
  const means = Array(nFeatures).fill(0);
  const stds = Array(nFeatures).fill(1);

  for (let j = 0; j < nFeatures; j++) {
    const col = X.map(row => row[j]);
    means[j] = col.reduce((a, b) => a + b, 0) / col.length;
    const variance = col.reduce((sum, v) => sum + Math.pow(v - means[j], 2), 0) / col.length;
    stds[j] = Math.sqrt(variance) || 1;
  }

  const XNorm = X.map(row => row.map((v, j) => (v - means[j]) / stds[j]));

  return { XNorm, means, stds };
}

/**
 * Denormalize coefficients (approximate)
 */
export function denormalizeCoefficients(coefficients, libraryNames, means, stds) {
  // This is a simplified version - full denormalization is complex for nonlinear terms
  // For linear terms, we can adjust
  return coefficients;
}

function solveRidgeRegression(inputRows, targets, alpha) {
  const nFeatures = inputRows[0].length;
  const nOutputs = targets[0].length;
  const gram = Array(nFeatures).fill().map(() => Array(nFeatures).fill(0));
  const rhs = Array(nFeatures).fill().map(() => Array(nOutputs).fill(0));

  for (let i = 0; i < nFeatures; i++) {
    for (let j = 0; j < nFeatures; j++) {
      gram[i][j] = inputRows.reduce((sum, row) => sum + row[i] * row[j], 0);
    }
    if (i > 0) gram[i][i] += alpha;
  }

  for (let i = 0; i < nFeatures; i++) {
    for (let j = 0; j < nOutputs; j++) {
      rhs[i][j] = inputRows.reduce((sum, row, k) => sum + row[i] * targets[k][j], 0);
    }
  }

  const augmented = gram.map((row, i) => [...row, ...rhs[i]]);
  for (let i = 0; i < nFeatures; i++) {
    let pivotRow = i;
    for (let r = i + 1; r < nFeatures; r++) {
      if (Math.abs(augmented[r][i]) > Math.abs(augmented[pivotRow][i])) pivotRow = r;
    }
    [augmented[i], augmented[pivotRow]] = [augmented[pivotRow], augmented[i]];

    const pivot = augmented[i][i];
    if (Math.abs(pivot) < 1e-12) continue;
    for (let c = i; c < nFeatures + nOutputs; c++) augmented[i][c] /= pivot;
    for (let r = 0; r < nFeatures; r++) {
      if (r === i) continue;
      const factor = augmented[r][i];
      for (let c = i; c < nFeatures + nOutputs; c++) {
        augmented[r][c] -= factor * augmented[i][c];
      }
    }
  }

  return Array(nFeatures).fill().map((_, i) =>
    Array(nOutputs).fill().map((__, j) => augmented[i][nFeatures + j])
  );
}

function dynamicsFeatures(state, degree) {
  const features = [1, ...state];
  if (degree >= 2) {
    for (let i = 0; i < state.length; i++) {
      for (let j = i; j < state.length; j++) {
        features.push(state[i] * state[j]);
      }
    }
  }
  return features;
}

function fitAutoregressiveDynamics(X, alpha, degree) {
  if (X.length < 2) return null;
  const inputRows = X.slice(0, -1).map(row => dynamicsFeatures(row, degree));
  const targets = X.slice(1);
  return solveRidgeRegression(inputRows, targets, alpha);
}

function predictAutoregressiveDynamics(weights, x0, nSteps, degree) {
  if (!weights) return [];
  const nFeatures = weights[0].length;
  const predictions = [x0];
  for (let i = 1; i < nSteps; i++) {
    const input = dynamicsFeatures(predictions[i - 1], degree);
    predictions.push(Array(nFeatures).fill().map((_, outputIndex) =>
      input.reduce((sum, value, inputIndex) => sum + value * weights[inputIndex][outputIndex], 0)
    ));
  }
  return predictions;
}

function computePredictionMetrics(XTrue, XPred) {
  if (!XTrue.length || !XPred.length) return { features: {}, overall: {} };
  const nFeatures = XTrue[0].length;
  const featureMetrics = {};
  const allResiduals = [];

  for (let j = 0; j < nFeatures; j++) {
    const residuals = XTrue.map((row, i) => row[j] - (XPred[i]?.[j] ?? 0));
    const meanTrue = XTrue.reduce((sum, row) => sum + row[j], 0) / XTrue.length;
    const rss = residuals.reduce((sum, residual) => sum + residual * residual, 0);
    const tss = XTrue.reduce((sum, row) => sum + (row[j] - meanTrue) ** 2, 0);
    const residualMean = residuals.reduce((sum, residual) => sum + residual, 0) / residuals.length;
    const residualVariance = residuals.reduce((sum, residual) => sum + (residual - residualMean) ** 2, 0) / residuals.length;
    const residualStd = Math.sqrt(residualVariance);

    allResiduals.push(...residuals);
    featureMetrics[j] = {
      RMSE: Math.sqrt(rss / residuals.length),
      MAE: residuals.reduce((sum, residual) => sum + Math.abs(residual), 0) / residuals.length,
      R2: tss > 0 ? 1 - rss / tss : 0,
      residualMean,
      residualStd,
      confidence95Coverage: residuals.filter(residual =>
        Math.abs(residual - residualMean) <= 1.96 * residualStd
      ).length / residuals.length
    };
  }

  const meanResidual = allResiduals.reduce((sum, residual) => sum + residual, 0) / allResiduals.length;
  const overallVariance = allResiduals.reduce((sum, residual) => sum + (residual - meanResidual) ** 2, 0) / allResiduals.length;
  const overallStd = Math.sqrt(overallVariance);
  const overallRss = allResiduals.reduce((sum, residual) => sum + residual * residual, 0);
  const trueValues = XTrue.flat();
  const trueMean = trueValues.reduce((sum, value) => sum + value, 0) / trueValues.length;
  const overallTss = trueValues.reduce((sum, value) => sum + (value - trueMean) ** 2, 0);

  return {
    features: featureMetrics,
    overall: {
      RMSE: Math.sqrt(overallRss / allResiduals.length),
      MAE: allResiduals.reduce((sum, residual) => sum + Math.abs(residual), 0) / allResiduals.length,
      R2: overallTss > 0 ? 1 - overallRss / overallTss : 0,
      residualMean: meanResidual,
      residualStd: overallStd,
      confidence95Coverage: allResiduals.filter(residual =>
        Math.abs(residual - meanResidual) <= 1.96 * overallStd
      ).length / allResiduals.length
    }
  };
}

/**
 * Load and parse CSV data
 */
export async function loadCSV(url) {
  const response = await fetch(url);
  const text = await response.text();
  const lines = text.trim().split('\n');
  const headers = lines[0].split(',').map(h => h.trim());
  const data = lines.slice(1).map(line => {
    const values = line.split(',').map(v => parseFloat(v.trim()));
    const obj = {};
    headers.forEach((h, i) => obj[h] = values[i]);
    return obj;
  });
  return { headers, data };
}

/**
 * Default SINDy configuration
 */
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

const MIN_THRESHOLD_EXPONENT = -3;
const THRESHOLD_EXPONENT_RANGE = 2.85;
const MAX_LIBRARY_TERMS = 128;

function getLibraryTermCount(featureCount, config) {
  let termCount = 1;
  let polynomialTerms = 1;
  for (let order = 1; order <= config.polyOrder; order++) {
    polynomialTerms *= (featureCount + order - 1) / order;
    termCount += polynomialTerms;
  }
  if (config.includeTrig) termCount += featureCount * 2;
  if (config.includeInteraction && featureCount >= 2) {
    termCount += featureCount * (featureCount - 1) * 2;
  }
  return termCount;
}

/**
 * Run complete SINDy analysis pipeline
 */
export async function runSINDyAnalysis(data, featureNames, config = {}, timeColumn = 't', onProgress = () => {}) {
  const requestedConfig = { ...DEFAULT_CONFIG, ...config };
  const useCompactLibrary = getLibraryTermCount(featureNames.length, requestedConfig) > MAX_LIBRARY_TERMS;
  const cfg = useCompactLibrary
    ? { ...requestedConfig, polyOrder: 1, includeInteraction: false }
    : requestedConfig;

  if (!data.every(row => Number.isFinite(row[timeColumn]))) {
    throw new Error(`Time column "${timeColumn}" must contain numeric values`);
  }
  if (featureNames.length === 0) {
    throw new Error('At least one numeric feature column is required');
  }

  const t = data.map(row => row[timeColumn]);
  const X = data.map(row => featureNames.map(feature => row[feature]));
  if (!X.every(row => row.every(value => Number.isFinite(value)))) {
    throw new Error('All feature values must be numeric');
  }

  const nTotal = X.length;
  if (nTotal < 12) {
    throw new Error('Chronological modeling requires at least 12 numeric rows');
  }

  const nTrain = Math.max(6, Math.floor(nTotal * 0.70));
  const nValidation = Math.max(3, Math.floor(nTotal * 0.15));
  const nTest = nTotal - nTrain - nValidation;
  if (nTest < 3) {
    throw new Error('Dataset is too small to create training, validation, and test sets');
  }

  const tTrain = t.slice(0, nTrain);
  const XTrain = X.slice(0, nTrain);
  const tValidation = t.slice(nTrain, nTrain + nValidation);
  const XValidation = X.slice(nTrain, nTrain + nValidation);
  const tTest = t.slice(nTrain + nValidation);
  const XTest = X.slice(nTrain + nValidation);

  onProgress('Splitting rows into training, validation, and test sets');
  await new Promise(resolve => setTimeout(resolve, 0));
  onProgress('Preprocessing and normalizing training data');
  await new Promise(resolve => setTimeout(resolve, 0));
  if (useCompactLibrary) {
    onProgress('Large feature library detected; using a compact linear/trigonometric library for faster analysis');
    await new Promise(resolve => setTimeout(resolve, 0));
  }

  const identityNormalization = X => ({
    XNorm: X,
    means: Array(X[0].length).fill(0),
    stds: Array(X[0].length).fill(1)
  });
  const trainNormalization = cfg.normalizeData ? normalizeData(XTrain) : identityNormalization(XTrain);
  const XTrainNorm = trainNormalization.XNorm;
  const XValidationNorm = cfg.normalizeData
    ? XValidation.map(row =>
      row.map((value, j) => (value - trainNormalization.means[j]) / trainNormalization.stds[j])
    )
    : XValidation;

  const thresholdCandidateCount = featureNames.length > 8 ? 3 : 5;
  const thresholdGrid = Array.from({ length: thresholdCandidateCount }, (_, i) =>
    Math.pow(10, MIN_THRESHOLD_EXPONENT + (i * THRESHOLD_EXPONENT_RANGE) / (thresholdCandidateCount - 1))
  );
  const thresholds = [...new Set([...thresholdGrid, cfg.threshold])].sort((a, b) => a - b);

  onProgress('Evaluating STLSQ threshold candidates on validation data');
  await new Promise(resolve => setTimeout(resolve, 0));
  let selectedThreshold = cfg.threshold;
  const thresholdResults = [];
  let bestValidationCandidate = null;
  let selectedValidationPredictions = null;

  for (const [thresholdIndex, threshold] of thresholds.entries()) {
    const thresholdLog = {
      kind: 'threshold',
      index: thresholdIndex + 1,
      total: thresholds.length,
      threshold,
      stage: `Testing STLSQ threshold λ=${threshold.toPrecision(4)} (${thresholdIndex + 1}/${thresholds.length})`
    };
    onProgress({ ...thresholdLog, status: 'testing' });
    await new Promise(resolve => setTimeout(resolve, 0));
    const candidate = new SINDy({ ...cfg, threshold });
    candidate.fit(XTrainNorm, tTrain);
    const XValidationPredNorm = candidate.integrate(XValidationNorm[0], tValidation);
    const XValidationPred = XValidationPredNorm.map(row =>
      row.map((value, j) => value * trainNormalization.stds[j] + trainNormalization.means[j])
    );
    const metrics = computePredictionMetrics(XValidation, XValidationPred);
    thresholdResults.push({ threshold, rmse: metrics.overall.RMSE, r2: metrics.overall.R2 });
    if (!bestValidationCandidate || metrics.overall.RMSE < bestValidationCandidate.rmse) {
      bestValidationCandidate = {
        threshold,
        rmse: metrics.overall.RMSE,
        predictions: XValidationPred
      };
    }
    if (Math.abs(threshold - cfg.threshold) < 1e-12) {
      selectedValidationPredictions = XValidationPred;
    }
    onProgress({
      ...thresholdLog,
      stage: `Completed STLSQ threshold λ=${threshold.toPrecision(4)} (${thresholdIndex + 1}/${thresholds.length})`,
      status: 'complete',
      rmse: metrics.overall.RMSE,
      r2: metrics.overall.R2
    });
  }

  const trainAndValidationX = X.slice(0, nTrain + nValidation);
  const trainAndValidationT = t.slice(0, nTrain + nValidation);
  const finalNormalization = cfg.normalizeData
    ? normalizeData(trainAndValidationX)
    : identityNormalization(trainAndValidationX);
  const trainAndValidationNorm = finalNormalization.XNorm;

  const finalModel = new SINDy({ ...cfg, threshold: selectedThreshold });
  onProgress('Fitting the governing equation');
  await new Promise(resolve => setTimeout(resolve, 0));
  finalModel.fit(trainAndValidationNorm, trainAndValidationT);
  const XTestNorm = XTest.map(row =>
    row.map((value, j) => (value - finalNormalization.means[j]) / finalNormalization.stds[j])
  );
  const governingPredNorm = finalModel.integrate(XTestNorm[0], tTest);
  const governingPred = governingPredNorm.map(row =>
    row.map((value, j) => value * finalNormalization.stds[j] + finalNormalization.means[j])
  );

  const baselineCandidates = [
    { method: 'Linear autoregression (Ridge)', degree: 1 }
  ];
  const quadraticTermCount = 1 + featureNames.length + featureNames.length * (featureNames.length + 1) / 2;
  if (featureNames.length <= 6 && nTrain > quadraticTermCount) {
    baselineCandidates.push({ method: 'Quadratic autoregression (Ridge)', degree: 2 });
  }

  const validationBaselineCandidates = baselineCandidates.map(candidate => {
    const weights = fitAutoregressiveDynamics(XTrainNorm, cfg.alpha, candidate.degree);
    const predictionsNorm = predictAutoregressiveDynamics(weights, XValidationNorm[0], XValidationNorm.length, candidate.degree);
    const predictions = predictionsNorm.map(row =>
      row.map((value, j) => value * trainNormalization.stds[j] + trainNormalization.means[j])
    );
    const metrics = computePredictionMetrics(XValidation, predictions);
    return {
      ...candidate,
      weights,
      validationPredictions: predictions,
      validationRMSE: metrics.overall.RMSE,
      validationR2: metrics.overall.R2
    };
  });
  const selectableBaselines = validationBaselineCandidates.filter(candidate =>
    Number.isFinite(candidate.validationRMSE)
  );
  if (!selectableBaselines.length) {
    throw new Error('Unable to evaluate a traditional baseline model on the validation set');
  }
  const selectedBaseline = selectableBaselines.reduce((best, candidate) =>
    candidate.validationRMSE < best.validationRMSE ? candidate : best
  );
  const finalBaselineWeights = fitAutoregressiveDynamics(trainAndValidationNorm, cfg.alpha, selectedBaseline.degree);
  const baselinePredNorm = predictAutoregressiveDynamics(
    finalBaselineWeights,
    XTestNorm[0],
    XTestNorm.length,
    selectedBaseline.degree
  );
  const baselinePred = baselinePredNorm.map(row =>
    row.map((value, j) => value * finalNormalization.stds[j] + finalNormalization.means[j])
  );

  onProgress('Comparing test predictions and calculating accuracy');
  await new Promise(resolve => setTimeout(resolve, 0));
  const governingMetrics = computePredictionMetrics(XTest, governingPred);
  const baselineMetrics = computePredictionMetrics(XTest, baselinePred);

  const trainModel = new SINDy({ ...cfg, threshold: selectedThreshold });
  trainModel.fit(XTrainNorm, tTrain);
  const dXdtTrueTrain = trainModel.computeDerivatives(XTrainNorm, tTrain, cfg.derivativeMethod);
  const dXdtPredTrain = trainModel.predict(XTrainNorm);
  const metrics = trainModel.computeMetrics(XTrainNorm, tTrain, dXdtTrueTrain, dXdtPredTrain);
  const equations = finalModel.equations(featureNames);

  const { Theta } = trainModel.buildLibrary(XTrainNorm);
  const coefPaths = featureNames.map((_, j) => {
    const y = dXdtTrueTrain.map(row => row[j]);
    return trainModel.stlsqPath(Theta, y, thresholds);
  });

  const XFullNorm = X.map(row =>
    row.map((value, j) => (value - finalNormalization.means[j]) / finalNormalization.stds[j])
  );
  const dXdtTrue = finalModel.computeDerivatives(XFullNorm, t, cfg.derivativeMethod);
  const dXdtPred = finalModel.predict(XFullNorm);

  return {
    data: {
      t,
      X,
      featureNames,
      dXdtTrue,
      dXdtPred,
      t_train: tTrain,
      X_train: XTrain,
      t_validation: tValidation,
      X_validation: XValidation,
      t_test: tTest,
      X_test: XTest,
      trainEndIndex: nTrain,
      validationEndIndex: nTrain + nValidation
    },
    validationPrediction: {
      t: tValidation,
      X_actual: XValidation,
      X_sindy_pred: selectedValidationPredictions || bestValidationCandidate?.predictions || [],
      sindyThreshold: selectedValidationPredictions ? cfg.threshold : bestValidationCandidate?.threshold,
      bestSindyThreshold: bestValidationCandidate?.threshold,
      X_baseline_pred: selectedBaseline.validationPredictions
    },
    model: {
      equationsRaw: equations,
      equationsNormalized: equations,
      coefficients: finalModel.coefficients,
      libraryTerms: finalModel.libraryTerms,
      libraryNames: finalModel.libraryNames,
      threshold: selectedThreshold,
      polyOrder: cfg.polyOrder,
      derivativeMethod: cfg.derivativeMethod,
      libraryStrategy: useCompactLibrary
        ? `Compact library (${cfg.polyOrder === 1 ? 'linear' : `${cfg.polyOrder}-order polynomial`} + ${cfg.includeTrig ? 'trigonometric' : 'no trigonometric'} terms; interactions omitted)`
        : 'Configured feature library'
    },
    metrics,
    prediction: {
      t_pred: tTest,
      X_pred: governingPred
    },
    baseline: {
      method: selectedBaseline.method,
      validationRMSE: selectedBaseline.validationRMSE,
      validationR2: selectedBaseline.validationR2,
      validationScores: validationBaselineCandidates.map(({ method, validationRMSE, validationR2 }) => ({
        method,
        RMSE: validationRMSE,
        R2: validationR2
      })),
      t_pred: tTest,
      X_pred: baselinePred
    },
    comparison: {
      baseline: baselineMetrics,
      governingEquation: governingMetrics,
      selectedThreshold,
      thresholdResults,
      split: {
        train: nTrain,
        validation: nValidation,
        test: nTest
      }
    },
    visualization: {
      libraryMatrix: Theta,
      coefficientPaths: {
        thresholds,
        paths: coefPaths
      },
      sparsityProfile: {
        thresholds,
        nTerms: thresholds.map((_, i) =>
          coefPaths.flatMap(path => path[i] || []).filter(value =>
            Math.abs(value) > 1e-10
          ).length
        )
      }
    },
    summary: finalModel.getModelSummary(featureNames)
  };
}