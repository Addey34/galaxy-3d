/**
 * `--principal` : tourne le maillage dans ses AXES PRINCIPAUX d'inertie (solide homogène) :
 * plus grande inertie sur Y (l'axe de rotation de la scène), plus petite sur X (le grand axe),
 * du côté de l'ancien +X pour garder le méridien 0 du fichier, et Z tel que la rotation soit
 * PROPRE (déterminant +1, jamais un miroir). Pour un corps dont le repère publié n'est pas
 * celui de sa rotation, ou pas défini : Hypérion (rotation chaotique), Halley (repère du modèle,
 * nord le long du grand axe), Protée (presque rond, repère de Voyager). Pas pour un corps dont
 * la texture est posée dans le repère IAU : ce repère-là doit rester celui du fichier.
 *
 * Modifie `pos` ; rend les trois axes (lignes de la rotation, repère de la scène), le centre et l'inclinaison de départ :
 * une carte faite au repère du fichier se met au repère du modèle avec eux (`prepare-small-body-maps.mjs`).
 */
export function alignToPrincipalAxes(pos, index, triangles) {
  const at = (t, k) => (index ? index[t * 3 + k] : t * 3 + k) * 3;
  let vol = 0;
  const c = [0, 0, 0];
  for (let t = 0; t < triangles; t++) {
    const [a, b, d] = [0, 1, 2].map((k) => at(t, k));
    const v =
      (pos[a] * (pos[b + 1] * pos[d + 2] - pos[b + 2] * pos[d + 1]) -
        pos[a + 1] * (pos[b] * pos[d + 2] - pos[b + 2] * pos[d]) +
        pos[a + 2] * (pos[b] * pos[d + 1] - pos[b + 1] * pos[d])) /
      6;
    vol += v;
    for (let k = 0; k < 3; k++)
      c[k] += (v * (pos[a + k] + pos[b + k] + pos[d + k])) / 4;
  }
  for (let k = 0; k < 3; k++) c[k] /= vol;
  const cov = new Array(9).fill(0);
  for (let t = 0; t < triangles; t++) {
    const p = [0, 1, 2].map((k) => {
      const o = at(t, k);
      return [pos[o] - c[0], pos[o + 1] - c[1], pos[o + 2] - c[2]];
    });
    const [a, b, d] = p;
    const v =
      (a[0] * (b[1] * d[2] - b[2] * d[1]) -
        a[1] * (b[0] * d[2] - b[2] * d[0]) +
        a[2] * (b[0] * d[1] - b[1] * d[0])) /
      6;
    const sum = [0, 1, 2].map((k) => a[k] + b[k] + d[k]);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        cov[i * 3 + j] +=
          (v / 20) *
          (a[i] * a[j] + b[i] * b[j] + d[i] * d[j] + sum[i] * sum[j]);
  }
  // Jacobi 3×3 : vecteurs propres de la covariance. Plus GRANDE valeur propre = plus PETITE
  // inertie (grand axe), et inversement.
  const m = [...cov];
  const V = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  for (let sweep = 0; sweep < 60; sweep++) {
    for (const [pp, q] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ]) {
      const apq = m[pp * 3 + q];
      if (Math.abs(apq) < 1e-300) continue;
      const theta = (m[q * 3 + q] - m[pp * 3 + pp]) / (2 * apq);
      const tt =
        Math.sign(theta || 1) /
        (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const cs = 1 / Math.sqrt(tt * tt + 1);
      const sn = tt * cs;
      for (let k = 0; k < 3; k++) {
        const kp = m[k * 3 + pp],
          kq = m[k * 3 + q];
        m[k * 3 + pp] = cs * kp - sn * kq;
        m[k * 3 + q] = sn * kp + cs * kq;
      }
      for (let k = 0; k < 3; k++) {
        const pk = m[pp * 3 + k],
          qk = m[q * 3 + k];
        m[pp * 3 + k] = cs * pk - sn * qk;
        m[q * 3 + k] = sn * pk + cs * qk;
      }
      for (let k = 0; k < 3; k++) {
        const kp = V[k * 3 + pp],
          kq = V[k * 3 + q];
        V[k * 3 + pp] = cs * kp - sn * kq;
        V[k * 3 + q] = sn * kp + cs * kq;
      }
    }
  }
  const values = [m[0], m[4], m[8]];
  const col = (k) => [V[k], V[3 + k], V[6 + k]];
  const order = [0, 1, 2].sort((x, y) => values[y] - values[x]);
  let ex = col(order[0]); // grand axe
  let ey = col(order[2]); // plus grande inertie
  if (ex[0] < 0) ex = ex.map((v) => -v);
  if (ey[1] < 0) ey = ey.map((v) => -v);
  const ez = [
    ex[1] * ey[2] - ex[2] * ey[1],
    ex[2] * ey[0] - ex[0] * ey[2],
    ex[0] * ey[1] - ex[1] * ey[0],
  ];
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i] - c[0],
      y = pos[i + 1] - c[1],
      z = pos[i + 2] - c[2];
    pos[i] = ex[0] * x + ex[1] * y + ex[2] * z + c[0];
    pos[i + 1] = ey[0] * x + ey[1] * y + ey[2] * z + c[1];
    pos[i + 2] = ez[0] * x + ez[1] * y + ez[2] * z + c[2];
  }
  const tilt =
    (Math.acos(Math.min(1, Math.abs(col(order[2])[1]))) * 180) / Math.PI;
  return { ex, ey, ez, center: c, tilt };
}
