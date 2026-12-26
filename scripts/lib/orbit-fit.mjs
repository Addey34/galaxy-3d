/**
 * Ce que partagent les deux familles de lunes placées par une ellipse ajustée (`generate-published-orbits.mjs`) : lire un fichier
 * d'une archive d'article, ajuster par moindres carrés, arrondir.
 */
/** Le fichier `name` d'une archive tar : en-têtes de 512 octets, taille en octal. */
export function fromTar(tar, name) {
  for (let at = 0; at + 512 <= tar.length;) {
    const entry = tar.toString('latin1', at, at + 100).replace(/\0.*$/s, '');
    if (!entry) break;
    const size = parseInt(tar.toString('latin1', at + 124, at + 136), 8);
    if (entry === name || entry.endsWith(`/${name}`))
      return tar.subarray(at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
  }
  throw new Error(`${name} absent de l'archive`);
}

/** Moindres carrés de Levenberg-Marquardt, dérivées numériques ; `residuals` rend un tableau à plat. */
export function fit(residuals, start, scale) {
  const cost = (r) => r.reduce((sum, x) => sum + x * x, 0);
  let p = [...start];
  let r = residuals(p);
  let best = cost(r);
  let damping = 1e-3;
  for (let round = 0; round < 60; round++) {
    const columns = p.map((value, k) => {
      const q = [...p];
      q[k] = value + scale[k] * 1e-6;
      return residuals(q).map((x, index) => (x - r[index]) / 1e-6);
    });
    const normal = columns.map((a) =>
      columns.map((b) => a.reduce((sum, x, index) => sum + x * b[index], 0))
    );
    const slope = columns.map((a) =>
      a.reduce((sum, x, index) => sum + x * r[index], 0)
    );
    let gained = 0;
    while (damping < 1e9) {
      const step = solve(
        normal.map((row, i) =>
          row.map((x, j) => (i === j ? x * (1 + damping) : x))
        ),
        slope
      );
      const q = p.map((value, k) => value - step[k] * scale[k]);
      const next = residuals(q);
      const value = cost(next);
      if (value < best) {
        gained = (best - value) / best;
        [p, r, best] = [q, next, value];
        damping /= 10;
        break;
      }
      damping *= 10;
    }
    if (gained < 1e-9) break;
  }
  return { p, rms: Math.sqrt(best / (r.length / 2)) };
}

/** Élimination de Gauss avec pivot. */
function solve(matrix, vector) {
  const n = vector.length;
  const m = matrix.map((row, i) => [...row, vector[i]]);
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let j = i + 1; j < n; j++)
      if (Math.abs(m[j][i]) > Math.abs(m[pivot][i])) pivot = j;
    [m[i], m[pivot]] = [m[pivot], m[i]];
    for (let j = i + 1; j < n; j++) {
      const f = m[j][i] / m[i][i];
      for (let k = i; k <= n; k++) m[j][k] -= f * m[i][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = m[i][n];
    for (let j = i + 1; j < n; j++) sum -= m[i][j] * x[j];
    x[i] = sum / m[i][i];
  }
  return x;
}

export const wrap = (deg) => ((deg % 360) + 360) % 360;
export const round = (value, digits) => Number(value.toFixed(digits));
