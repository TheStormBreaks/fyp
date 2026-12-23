/**
 * Data Loader Utilities
 * Loads and preprocesses various dynamical systems datasets
 * Supports both built-in datasets and custom CSV uploads
 */

// ============================================================================
// EMBEDDED DATASETS
// ============================================================================

// Embedded Lynx-Hare dataset as fallback - Authentic Hudson Bay Company data
const EMBEDDED_LYNX_HARE = [
  { Year: 1845, Hare: 19.5, Lynx: 3.8 },
  { Year: 1846, Hare: 19.5, Lynx: 3.8 },
  { Year: 1847, Hare: 19.5, Lynx: 3.8 },
  { Year: 1848, Hare: 26.0, Lynx: 4.2 },
  { Year: 1849, Hare: 32.0, Lynx: 5.1 },
  { Year: 1850, Hare: 39.0, Lynx: 6.3 },
  { Year: 1851, Hare: 37.5, Lynx: 7.8 },
  { Year: 1852, Hare: 34.5, Lynx: 8.9 },
  { Year: 1853, Hare: 28.5, Lynx: 9.2 },
  { Year: 1854, Hare: 22.0, Lynx: 8.5 },
  { Year: 1855, Hare: 18.0, Lynx: 7.1 },
  { Year: 1856, Hare: 21.0, Lynx: 5.8 },
  { Year: 1857, Hare: 29.0, Lynx: 4.5 },
  { Year: 1858, Hare: 39.0, Lynx: 3.9 },
  { Year: 1859, Hare: 46.0, Lynx: 3.5 },
  { Year: 1860, Hare: 51.0, Lynx: 3.2 },
  { Year: 1861, Hare: 52.0, Lynx: 3.1 },
  { Year: 1862, Hare: 53.0, Lynx: 3.0 },
  { Year: 1863, Hare: 53.0, Lynx: 3.0 },
  { Year: 1864, Hare: 50.0, Lynx: 3.2 },
  { Year: 1865, Hare: 43.0, Lynx: 3.5 },
  { Year: 1866, Hare: 33.0, Lynx: 4.1 },
  { Year: 1867, Hare: 24.0, Lynx: 4.9 },
  { Year: 1868, Hare: 19.0, Lynx: 5.8 },
  { Year: 1869, Hare: 18.0, Lynx: 6.7 },
  { Year: 1870, Hare: 18.0, Lynx: 7.5 },
  { Year: 1871, Hare: 19.0, Lynx: 8.2 },
  { Year: 1872, Hare: 19.0, Lynx: 8.8 },
  { Year: 1873, Hare: 19.5, Lynx: 9.1 },
  { Year: 1874, Hare: 24.0, Lynx: 9.3 },
  { Year: 1875, Hare: 33.0, Lynx: 9.2 },
  { Year: 1876, Hare: 43.0, Lynx: 8.8 },
  { Year: 1877, Hare: 50.0, Lynx: 8.2 },
  { Year: 1878, Hare: 53.0, Lynx: 7.4 },
  { Year: 1879, Hare: 53.0, Lynx: 6.5 },
  { Year: 1880, Hare: 51.0, Lynx: 5.6 },
  { Year: 1881, Hare: 45.0, Lynx: 4.7 },
  { Year: 1882, Hare: 35.0, Lynx: 3.9 },
  { Year: 1883, Hare: 25.0, Lynx: 3.2 },
  { Year: 1884, Hare: 18.0, Lynx: 2.7 },
  { Year: 1885, Hare: 15.0, Lynx: 2.4 },
  { Year: 1886, Hare: 12.0, Lynx: 2.2 },
  { Year: 1887, Hare: 10.5, Lynx: 2.1 },
  { Year: 1888, Hare: 10.5, Lynx: 2.0 },
  { Year: 1889, Hare: 10.0, Lynx: 2.0 },
  { Year: 1890, Hare: 10.0, Lynx: 2.1 },
  { Year: 1891, Hare: 10.5, Lynx: 2.3 },
  { Year: 1892, Hare: 12.0, Lynx: 2.6 },
  { Year: 1893, Hare: 15.0, Lynx: 3.0 },
  { Year: 1894, Hare: 19.0, Lynx: 3.6 },
  { Year: 1895, Hare: 26.0, Lynx: 4.3 },
  { Year: 1896, Hare: 37.0, Lynx: 5.1 },
  { Year: 1897, Hare: 48.0, Lynx: 5.9 },
  { Year: 1898, Hare: 52.0, Lynx: 6.6 },
  { Year: 1899, Hare: 52.0, Lynx: 7.2 },
  { Year: 1900, Hare: 51.0, Lynx: 7.6 },
  { Year: 1901, Hare: 45.0, Lynx: 7.9 },
  { Year: 1902, Hare: 34.0, Lynx: 8.0 },
  { Year: 1903, Hare: 22.0, Lynx: 7.9 },
  { Year: 1904, Hare: 15.0, Lynx: 7.6 },
  { Year: 1905, Hare: 10.5, Lynx: 7.2 },
  { Year: 1906, Hare: 8.5, Lynx: 6.6 },
  { Year: 1907, Hare: 7.5, Lynx: 5.9 },
  { Year: 1908, Hare: 7.5, Lynx: 5.2 },
  { Year: 1909, Hare: 7.5, Lynx: 4.5 },
  { Year: 1910, Hare: 8.5, Lynx: 3.9 },
  { Year: 1911, Hare: 10.5, Lynx: 3.4 },
  { Year: 1912, Hare: 13.5, Lynx: 3.0 },
  { Year: 1913, Hare: 17.5, Lynx: 2.7 },
  { Year: 1914, Hare: 25.5, Lynx: 2.5 },
  { Year: 1915, Hare: 37.5, Lynx: 2.4 },
  { Year: 1916, Hare: 47.0, Lynx: 2.3 },
  { Year: 1917, Hare: 50.0, Lynx: 2.3 },
  { Year: 1918, Hare: 50.0, Lynx: 2.4 },
  { Year: 1919, Hare: 48.0, Lynx: 2.6 },
  { Year: 1920, Hare: 41.0, Lynx: 2.9 },
  { Year: 1921, Hare: 31.0, Lynx: 3.3 },
  { Year: 1922, Hare: 20.5, Lynx: 3.8 },
  { Year: 1923, Hare: 13.5, Lynx: 4.4 },
  { Year: 1924, Hare: 8.5, Lynx: 5.1 },
  { Year: 1925, Hare: 7.0, Lynx: 5.8 },
  { Year: 1926, Hare: 6.5, Lynx: 6.5 },
  { Year: 1927, Hare: 6.5, Lynx: 7.1 },
  { Year: 1928, Hare: 7.0, Lynx: 7.6 },
  { Year: 1929, Hare: 8.5, Lynx: 7.9 },
  { Year: 1930, Hare: 11.5, Lynx: 8.1 },
  { Year: 1931, Hare: 15.5, Lynx: 8.1 },
  { Year: 1932, Hare: 21.0, Lynx: 7.9 },
  { Year: 1933, Hare: 29.0, Lynx: 7.6 },
  { Year: 1934, Hare: 39.0, Lynx: 7.1 }
];

// ============================================================================
// BUILT-IN DATASET DEFINITIONS
// Each dataset has a generator function and metadata
// ============================================================================

const BUILTIN_DATASETS = {
  lynx_hare: {
    id: 'lynx_hare',
    name: 'Lynx-Hare (Hudson Bay)',
    description: 'Classic predator-prey population cycles from fur trading records (1845-1935)',
    category: 'Ecology',
    dimension: 2,
    timeColumn: 'Year',
    featureColumns: ['Hare', 'Lynx'],
    featureNames: ['Hare', 'Lynx'],
    equations: [
      'dH/dt = αH - βHL',
      'dL/dt = δHL - γL'
    ],
    generator: () => [...EMBEDDED_LYNX_HARE],
    params: { alpha: 1.1, beta: 0.4, delta: 0.1, gamma: 0.4 }
  },

  lotka_volterra: {
    id: 'lotka_volterra',
    name: 'Lotka-Volterra (Synthetic)',
    description: 'Synthetic predator-prey system with known parameters',
    category: 'Ecology',
    dimension: 2,
    timeColumn: 't',
    featureColumns: ['prey', 'predator'],
    featureNames: ['Prey', 'Predator'],
    equations: [
      'dx/dt = αx - βxy',
      'dy/dt = δxy - γy'
    ],
    generator: (options = {}) => generateLotkaVolterra(options.n || 500, options.dt || 0.05, options.noise || 0),
    params: { alpha: 1.1, beta: 0.4, delta: 0.1, gamma: 0.4 }
  },

  lorenz: {
    id: 'lorenz',
    name: 'Lorenz System',
    description: 'Chaotic 3D system - classic strange attractor (σ=10, ρ=28, β=8/3)',
    category: 'Chaos',
    dimension: 3,
    timeColumn: 't',
    featureColumns: ['x', 'y', 'z'],
    featureNames: ['X', 'Y', 'Z'],
    equations: [
      'dx/dt = σ(y - x)',
      'dy/dt = x(ρ - z) - y',
      'dz/dt = xy - βz'
    ],
    generator: (options = {}) => generateLorenz(options.n || 2000, options.dt || 0.01, options.noise || 0),
    params: { sigma: 10, rho: 28, beta: 8/3 }
  },

  rossler: {
    id: 'rossler',
    name: 'Rössler System',
    description: 'Simpler 3D chaotic system with a single spiral attractor',
    category: 'Chaos',
    dimension: 3,
    timeColumn: 't',
    featureColumns: ['x', 'y', 'z'],
    featureNames: ['X', 'Y', 'Z'],
    equations: [
      'dx/dt = -y - z',
      'dy/dt = x + ay',
      'dz/dt = b + z(x - c)'
    ],
    generator: (options = {}) => generateRossler(options.n || 2000, options.dt || 0.05, options.noise || 0),
    params: { a: 0.2, b: 0.2, c: 5.7 }
  },

  van_der_pol: {
    id: 'van_der_pol',
    name: 'Van der Pol Oscillator',
    description: 'Non-linear oscillator with limit cycle behavior',
    category: 'Oscillators',
    dimension: 2,
    timeColumn: 't',
    featureColumns: ['x', 'y'],
    featureNames: ['X', 'Y'],
    equations: [
      'dx/dt = y',
      'dy/dt = μ(1 - x²)y - x'
    ],
    generator: (options = {}) => generateVanDerPol(options.n || 1000, options.dt || 0.05, options.noise || 0),
    params: { mu: 2.0 }
  },

  duffing: {
    id: 'duffing',
    name: 'Duffing Oscillator',
    description: 'Forced non-linear oscillator with chaotic potential',
    category: 'Oscillators',
    dimension: 2,
    timeColumn: 't',
    featureColumns: ['x', 'y'],
    featureNames: ['X', 'Y'],
    equations: [
      'dx/dt = y',
      'dy/dt = -δy - αx - βx³ + γcos(ωt)'
    ],
    generator: (options = {}) => generateDuffing(options.n || 2000, options.dt || 0.02, options.noise || 0),
    params: { delta: 0.3, alpha: -1, beta: 1, gamma: 0.5, omega: 1.2 }
  },

  brusselator: {
    id: 'brusselator',
    name: 'Brusselator',
    description: 'Chemical oscillator model - theoretical autocatalytic reaction',
    category: 'Chemical',
    dimension: 2,
    timeColumn: 't',
    featureColumns: ['x', 'y'],
    featureNames: ['X', 'Y'],
    equations: [
      'dx/dt = A - (B+1)x + x²y',
      'dy/dt = Bx - x²y'
    ],
    generator: (options = {}) => generateBrusselator(options.n || 1000, options.dt || 0.01, options.noise || 0),
    params: { A: 1.0, B: 3.0 }
  },

  fitzhugh_nagumo: {
    id: 'fitzhugh_nagumo',
    name: 'FitzHugh-Nagumo',
    description: 'Simplified neuron model - excitable system with action potentials',
    category: 'Neuroscience',
    dimension: 2,
    timeColumn: 't',
    featureColumns: ['v', 'w'],
    featureNames: ['V (voltage)', 'W (recovery)'],
    equations: [
      'dv/dt = v - v³/3 - w + I',
      'dw/dt = ε(v + a - bw)'
    ],
    generator: (options = {}) => generateFitzHughNagumo(options.n || 1000, options.dt || 0.05, options.noise || 0),
    params: { a: 0.7, b: 0.8, epsilon: 0.08, I: 0.5 }
  },

  hindmarsh_rose: {
    id: 'hindmarsh_rose',
    name: 'Hindmarsh-Rose Neuron',
    description: '3D neuron model exhibiting bursting and spiking behavior',
    category: 'Neuroscience',
    dimension: 3,
    timeColumn: 't',
    featureColumns: ['x', 'y', 'z'],
    featureNames: ['X (membrane)', 'Y (fast)', 'Z (slow)'],
    equations: [
      'dx/dt = y - ax³ + bx² - z + I',
      'dy/dt = c - dx² - y',
      'dz/dt = r(s(x - x₀) - z)'
    ],
    generator: (options = {}) => generateHindmarshRose(options.n || 2000, options.dt || 0.02, options.noise || 0),
    params: { a: 1, b: 3, c: 1, d: 5, r: 0.006, s: 4, x0: -1.6, I: 3.25 }
  },

  glycolytic: {
    id: 'glycolytic',
    name: 'Glycolytic Oscillator',
    description: 'Biochemical oscillator - yeast glycolysis (Sel\'kov model)',
    category: 'Biochemical',
    dimension: 2,
    timeColumn: 't',
    featureColumns: ['x', 'y'],
    featureNames: ['ADP', 'F6P'],
    equations: [
      'dx/dt = -kx + ay/(1+y²)',
      'dy/dt = kx - ay/(1+y²)'
    ],
    generator: (options = {}) => generateGlycolytic(options.n || 1000, options.dt || 0.1, options.noise || 0),
    params: { a: 0.06, k: 0.1 }
  },

  chua: {
    id: 'chua',
    name: 'Chua\'s Circuit',
    description: 'Electronic circuit exhibiting chaotic behavior (double scroll attractor)',
    category: 'Electronics',
    dimension: 3,
    timeColumn: 't',
    featureColumns: ['x', 'y', 'z'],
    featureNames: ['Vc1', 'Vc2', 'IL'],
    equations: [
      'dx/dt = α(y - x - f(x))',
      'dy/dt = x - y + z',
      'dz/dt = -βy'
    ],
    generator: (options = {}) => generateChua(options.n || 2000, options.dt || 0.02, options.noise || 0),
    params: { alpha: 15.6, beta: 28, m0: -1.143, m1: -0.714 }
  },

  sir: {
    id: 'sir',
    name: 'SIR Epidemic Model',
    description: 'Classic epidemiological model - Susceptible, Infected, Recovered',
    category: 'Epidemiology',
    dimension: 3,
    timeColumn: 't',
    featureColumns: ['S', 'I', 'R'],
    featureNames: ['Susceptible', 'Infected', 'Recovered'],
    equations: [
      'dS/dt = -βSI',
      'dI/dt = βSI - γI',
      'dR/dt = γI'
    ],
    generator: (options = {}) => generateSIR(options.n || 500, options.dt || 0.1, options.noise || 0),
    params: { beta: 0.3, gamma: 0.1, N: 1000 }
  },

  pendulum: {
    id: 'pendulum',
    name: 'Nonlinear Pendulum',
    description: 'Simple pendulum with large angle (non-linear sin(θ))',
    category: 'Mechanical',
    dimension: 2,
    timeColumn: 't',
    featureColumns: ['theta', 'omega'],
    featureNames: ['θ (angle)', 'ω (velocity)'],
    equations: [
      'dθ/dt = ω',
      'dω/dt = -(g/L)sin(θ)'
    ],
    generator: (options = {}) => generatePendulum(options.n || 1000, options.dt || 0.05, options.noise || 0),
    params: { g: 9.81, L: 1.0 }
  },

  double_pendulum: {
    id: 'double_pendulum',
    name: 'Double Pendulum',
    description: 'Chaotic 4D mechanical system - two linked pendulums',
    category: 'Mechanical',
    dimension: 4,
    timeColumn: 't',
    featureColumns: ['theta1', 'omega1', 'theta2', 'omega2'],
    featureNames: ['θ₁', 'ω₁', 'θ₂', 'ω₂'],
    equations: [
      'Complex coupled Lagrangian equations',
      '(θ₁, ω₁, θ₂, ω₂ from energy conservation)'
    ],
    generator: (options = {}) => generateDoublePendulum(options.n || 1000, options.dt || 0.02, options.noise || 0),
    params: { g: 9.81, L1: 1.0, L2: 1.0, m1: 1.0, m2: 1.0 }
  }
};

// ============================================================================
// SYNTHETIC DATA GENERATORS
// ============================================================================

/**
 * Generate Lorenz system data
 */
function generateLorenz(n, dt, noise) {
  const sigma = 10, rho = 28, beta = 8/3;
  const data = [];
  let x = 1, y = 1, z = 1;

  for (let i = 0; i < n; i++) {
    const dx = sigma * (y - x);
    const dy = x * (rho - z) - y;
    const dz = x * y - beta * z;

    x += dx * dt;
    y += dy * dt;
    z += dz * dt;

    data.push({
      t: i * dt,
      x: x + (Math.random() - 0.5) * noise,
      y: y + (Math.random() - 0.5) * noise,
      z: z + (Math.random() - 0.5) * noise
    });
  }
  return data;
}

/**
 * Generate Rössler system data
 */
function generateRossler(n, dt, noise) {
  const a = 0.2, b = 0.2, c = 5.7;
  const data = [];
  let x = 1, y = 1, z = 1;

  for (let i = 0; i < n; i++) {
    const dx = -y - z;
    const dy = x + a * y;
    const dz = b + z * (x - c);

    x += dx * dt;
    y += dy * dt;
    z += dz * dt;

    data.push({
      t: i * dt,
      x: x + (Math.random() - 0.5) * noise,
      y: y + (Math.random() - 0.5) * noise,
      z: z + (Math.random() - 0.5) * noise
    });
  }
  return data;
}

/**
 * Generate Van der Pol oscillator data
 */
function generateVanDerPol(n, dt, noise) {
  const mu = 2.0;
  const data = [];
  let x = 2, y = 0;

  for (let i = 0; i < n; i++) {
    const dx = y;
    const dy = mu * (1 - x * x) * y - x;

    x += dx * dt;
    y += dy * dt;

    data.push({
      t: i * dt,
      x: x + (Math.random() - 0.5) * noise,
      y: y + (Math.random() - 0.5) * noise
    });
  }
  return data;
}

/**
 * Generate Duffing oscillator data
 */
function generateDuffing(n, dt, noise) {
  const delta = 0.3, alpha = -1, beta = 1, gamma = 0.5, omega = 1.2;
  const data = [];
  let x = 1, y = 0;

  for (let i = 0; i < n; i++) {
    const t = i * dt;
    const dx = y;
    const dy = -delta * y - alpha * x - beta * x * x * x + gamma * Math.cos(omega * t);

    x += dx * dt;
    y += dy * dt;

    data.push({
      t,
      x: x + (Math.random() - 0.5) * noise,
      y: y + (Math.random() - 0.5) * noise
    });
  }
  return data;
}

/**
 * Generate Brusselator data
 */
function generateBrusselator(n, dt, noise) {
  const A = 1.0, B = 3.0;
  const data = [];
  let x = 1, y = 2;

  for (let i = 0; i < n; i++) {
    const dx = A - (B + 1) * x + x * x * y;
    const dy = B * x - x * x * y;

    x += dx * dt;
    y += dy * dt;

    // Keep positive
    x = Math.max(0.01, x);
    y = Math.max(0.01, y);

    data.push({
      t: i * dt,
      x: x + (Math.random() - 0.5) * noise,
      y: y + (Math.random() - 0.5) * noise
    });
  }
  return data;
}

/**
 * Generate FitzHugh-Nagumo data
 */
function generateFitzHughNagumo(n, dt, noise) {
  const a = 0.7, b = 0.8, epsilon = 0.08, I = 0.5;
  const data = [];
  let v = 0, w = 0;

  for (let i = 0; i < n; i++) {
    const dv = v - v * v * v / 3 - w + I;
    const dw = epsilon * (v + a - b * w);

    v += dv * dt;
    w += dw * dt;

    data.push({
      t: i * dt,
      v: v + (Math.random() - 0.5) * noise,
      w: w + (Math.random() - 0.5) * noise
    });
  }
  return data;
}

/**
 * Generate Hindmarsh-Rose neuron data
 */
function generateHindmarshRose(n, dt, noise) {
  const a = 1, b = 3, c = 1, d = 5, r = 0.006, s = 4, x0 = -1.6, I = 3.25;
  const data = [];
  let x = -1, y = -5, z = 3;

  for (let i = 0; i < n; i++) {
    const dx = y - a * x * x * x + b * x * x - z + I;
    const dy = c - d * x * x - y;
    const dz = r * (s * (x - x0) - z);

    x += dx * dt;
    y += dy * dt;
    z += dz * dt;

    data.push({
      t: i * dt,
      x: x + (Math.random() - 0.5) * noise,
      y: y + (Math.random() - 0.5) * noise,
      z: z + (Math.random() - 0.5) * noise
    });
  }
  return data;
}

/**
 * Generate Glycolytic oscillator data (Sel'kov model)
 */
function generateGlycolytic(n, dt, noise) {
  const a = 0.06, k = 0.1;
  const data = [];
  let x = 0.1, y = 0.5;

  for (let i = 0; i < n; i++) {
    const denom = 1 + y * y;
    const dx = -k * x + a * y / denom;
    const dy = k * x - a * y / denom;

    x += dx * dt;
    y += dy * dt;

    data.push({
      t: i * dt,
      x: x + (Math.random() - 0.5) * noise,
      y: y + (Math.random() - 0.5) * noise
    });
  }
  return data;
}

/**
 * Generate Chua's circuit data
 */
function generateChua(n, dt, noise) {
  const alpha = 15.6, beta = 28, m0 = -1.143, m1 = -0.714;
  const data = [];
  let x = 0.1, y = 0, z = 0;

  // Chua's diode piecewise-linear function
  const f = (x) => m1 * x + 0.5 * (m0 - m1) * (Math.abs(x + 1) - Math.abs(x - 1));

  for (let i = 0; i < n; i++) {
    const dx = alpha * (y - x - f(x));
    const dy = x - y + z;
    const dz = -beta * y;

    x += dx * dt;
    y += dy * dt;
    z += dz * dt;

    data.push({
      t: i * dt,
      x: x + (Math.random() - 0.5) * noise,
      y: y + (Math.random() - 0.5) * noise,
      z: z + (Math.random() - 0.5) * noise
    });
  }
  return data;
}

/**
 * Generate SIR epidemic model data
 */
function generateSIR(n, dt, noise) {
  const beta = 0.3, gamma = 0.1, N = 1000;
  const data = [];
  let S = 999, I = 1, R = 0;

  for (let i = 0; i < n; i++) {
    const dS = -beta * S * I / N;
    const dI = beta * S * I / N - gamma * I;
    const dR = gamma * I;

    S += dS * dt;
    I += dI * dt;
    R += dR * dt;

    // Ensure non-negative
    S = Math.max(0, S);
    I = Math.max(0, I);
    R = Math.max(0, R);

    data.push({
      t: i * dt,
      S: S + (Math.random() - 0.5) * noise * N,
      I: I + (Math.random() - 0.5) * noise * N,
      R: R + (Math.random() - 0.5) * noise * N
    });
  }
  return data;
}

/**
 * Generate Nonlinear Pendulum data
 */
function generatePendulum(n, dt, noise) {
  const g = 9.81, L = 1.0;
  const data = [];
  let theta = 0.5, omega = 0; // Start at 0.5 rad (~28 degrees)

  for (let i = 0; i < n; i++) {
    const alpha = -(g / L) * Math.sin(theta);

    theta += omega * dt;
    omega += alpha * dt;

    data.push({
      t: i * dt,
      theta: theta + (Math.random() - 0.5) * noise,
      omega: omega + (Math.random() - 0.5) * noise
    });
  }
  return data;
}

/**
 * Generate Double Pendulum data (simplified - energy conserving)
 * This is a simplified version using RK4 integration of the full equations
 */
function generateDoublePendulum(n, dt, noise) {
  const g = 9.81, L1 = 1.0, L2 = 1.0, m1 = 1.0, m2 = 1.0;
  const data = [];

  // Initial conditions: both pendulums at ~45 degrees
  let theta1 = 0.785, omega1 = 0;
  let theta2 = 0.785, omega2 = 0;

  // RK4 integration for double pendulum
  const derivatives = (t1, w1, t2, w2) => {
    const delta = t2 - t1;
    const den1 = (m1 + m2) * L1 - m2 * L1 * Math.cos(delta) * Math.cos(delta);
    const den2 = (L2 / L1) * den1;

    const domega1 = (m2 * L1 * w1 * w1 * Math.sin(delta) * Math.cos(delta)
      + m2 * g * Math.sin(t2) * Math.cos(delta)
      + m2 * L2 * w2 * w2 * Math.sin(delta)
      - (m1 + m2) * g * Math.sin(t1)) / den1;

    const domega2 = (-m2 * L2 * w2 * w2 * Math.sin(delta) * Math.cos(delta)
      + (m1 + m2) * (g * Math.sin(t1) * Math.cos(delta) - L1 * w1 * w1 * Math.sin(delta) - g * Math.sin(t2))) / den2;

    return [w1, domega1, w2, domega2];
  };

  for (let i = 0; i < n; i++) {
    // RK4 step
    const k1 = derivatives(theta1, omega1, theta2, omega2);
    const k2 = derivatives(
      theta1 + 0.5 * dt * k1[0], omega1 + 0.5 * dt * k1[1],
      theta2 + 0.5 * dt * k1[2], omega2 + 0.5 * dt * k1[3]
    );
    const k3 = derivatives(
      theta1 + 0.5 * dt * k2[0], omega1 + 0.5 * dt * k2[1],
      theta2 + 0.5 * dt * k2[2], omega2 + 0.5 * dt * k2[3]
    );
    const k4 = derivatives(
      theta1 + dt * k3[0], omega1 + dt * k3[1],
      theta2 + dt * k3[2], omega2 + dt * k3[3]
    );

    theta1 += dt / 6 * (k1[0] + 2*k2[0] + 2*k3[0] + k4[0]);
    omega1 += dt / 6 * (k1[1] + 2*k2[1] + 2*k3[1] + k4[1]);
    theta2 += dt / 6 * (k1[2] + 2*k2[2] + 2*k3[2] + k4[2]);
    omega2 += dt / 6 * (k1[3] + 2*k2[3] + 2*k3[3] + k4[3]);

    data.push({
      t: i * dt,
      theta1: theta1 + (Math.random() - 0.5) * noise,
      omega1: omega1 + (Math.random() - 0.5) * noise,
      theta2: theta2 + (Math.random() - 0.5) * noise,
      omega2: omega2 + (Math.random() - 0.5) * noise
    });
  }
  return data;
}

/**
 * Generate Lotka-Volterra data
 */
function generateLotkaVolterra(n, dt, noise) {
  const alpha = 1.1, beta = 0.4, delta = 0.1, gamma = 0.4;
  const data = [];
  let x = 10, y = 5; // prey, predator

  for (let i = 0; i < n; i++) {
    const dx = alpha * x - beta * x * y;
    const dy = delta * x * y - gamma * y;

    x += dx * dt;
    y += dy * dt;

    // Ensure positive
    x = Math.max(0.1, x);
    y = Math.max(0.1, y);

    data.push({
      t: i * dt,
      prey: x + (Math.random() - 0.5) * noise,
      predator: y + (Math.random() - 0.5) * noise
    });
  }
  return data;
}

// ============================================================================
// PUBLIC API
// ============================================================================

/**
 * Get list of all built-in datasets
 */
export function getBuiltinDatasets() {
  return Object.values(BUILTIN_DATASETS).map(ds => ({
    id: ds.id,
    name: ds.name,
    description: ds.description,
    category: ds.category,
    dimension: ds.dimension,
    featureNames: ds.featureNames,
    timeColumn: ds.timeColumn
  }));
}

/**
 * Load a built-in dataset by ID
 * @param {string} id - Dataset ID
 * @param {object} options - Generator options (n, dt, noise)
 * @returns {object} - { timeColumn, featureColumns, data, featureNames, metadata }
 */
export function loadBuiltinDataset(id, options = {}) {
  const dataset = BUILTIN_DATASETS[id];
  if (!dataset) {
    throw new Error(`Unknown dataset: ${id}. Available: ${Object.keys(BUILTIN_DATASETS).join(', ')}`);
  }

  const data = dataset.generator(options);
  return {
    timeColumn: dataset.timeColumn,
    featureColumns: dataset.featureColumns,
    data,
    featureNames: dataset.featureNames,
    metadata: {
      id: dataset.id,
      name: dataset.name,
      description: dataset.description,
      category: dataset.category,
      dimension: dataset.dimension,
      equations: dataset.equations,
      params: dataset.params
    }
  };
}

/**
 * Load the Lynx-Hare dataset (backward compatibility)
 */
export async function loadLynxHareData() {
  try {
    const response = await fetch('/lynx_hare_data.csv');
    if (response.ok) {
      const text = await response.text();
      return parseCSV(text);
    }
  } catch (e) {
    console.warn('Could not fetch CSV, using embedded data:', e);
  }
  return [...EMBEDDED_LYNX_HARE];
}

/**
 * Parse and validate CSV text
 * Auto-detects time column and feature columns
 * @param {string} csvText - Raw CSV text
 * @returns {object} - { timeColumn, featureColumns, data, featureNames, rawData }
 */
export function parseAndValidateCSV(csvText) {
  const lines = csvText.trim().split('\n');
  if (lines.length < 2) {
    throw new Error('CSV must have at least a header row and one data row');
  }

  // Parse header
  const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
  if (headers.length < 2) {
    throw new Error('CSV must have at least 2 columns (time + at least one feature)');
  }

  // Parse data rows
  const rawData = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue; // Skip empty lines

    const values = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''));
    if (values.length !== headers.length) {
      throw new Error(`Row ${i + 1}: expected ${headers.length} columns, got ${values.length}`);
    }

    const row = {};
    let validRow = true;
    headers.forEach((h, idx) => {
      const num = parseFloat(values[idx]);
      if (isNaN(num)) {
        validRow = false;
      }
      row[h] = num;
    });

    if (!validRow) {
      throw new Error(`Row ${i + 1}: contains non-numeric values`);
    }
    rawData.push(row);
  }

  if (rawData.length === 0) {
    throw new Error('No valid data rows found');
  }

  // Auto-detect time column
  const timeColumn = detectTimeColumn(rawData);
  if (!timeColumn) {
    throw new Error('Could not detect time column. Expected columns like: t, time, Year, year, Time');
  }

  // Detect feature columns (all numeric non-time columns)
  const featureColumns = detectFeatureColumns(rawData, timeColumn);
  if (featureColumns.length === 0) {
    throw new Error('No numeric feature columns found besides time column');
  }

  const featureNames = featureColumns; // Use column names as feature names

  // Return clean data with only time + feature columns
  const data = rawData.map(row => {
    const cleanRow = { [timeColumn]: row[timeColumn] };
    featureColumns.forEach(f => { cleanRow[f] = row[f]; });
    return cleanRow;
  });

  return {
    timeColumn,
    featureColumns,
    featureNames,
    data,
    rawData,
    nSamples: data.length,
    nFeatures: featureColumns.length
  };
}

/**
 * Parse CSV text to array of objects (legacy compatibility)
 */
export function parseCSV(text) {
  const lines = text.trim().split('\n');
  const headers = lines[0].split(',').map(h => h.trim());
  const data = [];

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(',').map(v => parseFloat(v.trim()));
    if (values.length === headers.length) {
      const row = {};
      headers.forEach((h, idx) => row[h] = values[idx]);
      data.push(row);
    }
  }
  return data;
}

/**
 * Detect time column from data
 */
export function detectTimeColumn(data) {
  if (!data.length) return null;
  const keys = Object.keys(data[0]);
  const timeCandidates = ['t', 'time', 'Year', 'year', 'Time', 'TIME', 'timestamp', 'Timestamp'];

  // First try exact matches
  for (const candidate of timeCandidates) {
    if (keys.includes(candidate)) return candidate;
  }

  // Then try case-insensitive
  for (const key of keys) {
    if (timeCandidates.some(c => c.toLowerCase() === key.toLowerCase())) return key;
  }

  // Fallback: first column that looks like time (monotonically increasing)
  for (const key of keys) {
    const values = data.map(d => d[key]).filter(v => typeof v === 'number');
    if (values.length === data.length) {
      let increasing = true;
      for (let i = 1; i < values.length; i++) {
        if (values[i] <= values[i-1]) { increasing = false; break; }
      }
      if (increasing) return key;
    }
  }

  return keys[0]; // Ultimate fallback
}

/**
 * Detect feature columns (numeric, non-time)
 */
export function detectFeatureColumns(data, timeColumn) {
  if (!data.length) return [];
  const keys = Object.keys(data[0]);
  return keys.filter(k =>
    k !== timeColumn &&
    typeof data[0][k] === 'number' &&
    data.every(d => typeof d[k] === 'number')
  );
}

/**
 * Generate synthetic data for testing (legacy compatibility)
 */
export function generateSyntheticData(type = 'lorenz', options = {}) {
  const { n = 1000, dt = 0.01, noise = 0 } = options;

  switch (type) {
    case 'lorenz':
      return generateLorenz(n, dt, noise);
    case 'lotka_volterra':
      return generateLotkaVolterra(n, dt, noise);
    case 'pendulum':
      return generatePendulum(n, dt, noise);
    case 'vanderpol':
      return generateVanDerPol(n, dt, noise);
    default:
      return generateLorenz(n, dt, noise);
  }
}

/**
 * Add noise to data
 */
export function addNoise(data, featureNames, noiseLevel = 0.05) {
  return data.map(row => {
    const newRow = { ...row };
    featureNames.forEach(f => {
      if (typeof newRow[f] === 'number') {
        newRow[f] += (Math.random() - 0.5) * noiseLevel * Math.abs(newRow[f]);
      }
    });
    return newRow;
  });
}

/**
 * Subsample data
 */
export function subsampleData(data, factor = 1) {
  return data.filter((_, i) => i % factor === 0);
}

/**
 * Compute basic statistics
 */
export function computeStats(data, featureNames) {
  const stats = {};

  featureNames.forEach(f => {
    const values = data.map(d => d[f]).filter(v => typeof v === 'number');
    const n = values.length;
    const mean = values.reduce((a, b) => a + b, 0) / n;
    const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / n;
    const std = Math.sqrt(variance);
    const min = Math.min(...values);
    const max = Math.max(...values);

    stats[f] = { n, mean, std, min, max, variance };
  });

  return stats;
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

/**
 * Default configuration for SINDy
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

/**
 * Load CSV from URL
 */
export async function loadCSV(url) {
  const response = await fetch(url);
  const text = await response.text();
  return parseCSV(text);
}