/**
 * L'HEURE OÙ UNE VAGUE ARRIVE (lot 67). Un tsunami est si long que toute l'eau bouge, du fond à la surface : sa vitesse ne dépend que de la
 * profondeur, racine de (g × h). Le chemin le plus court EN TEMPS se trouve de proche en proche (Dijkstra, trente-deux directions) sur une grille
 * de profondeurs. Une île arrête un pas qui la traverse. Pur : ni réseau, ni disque.
 */
const EARTH_KM = 6371;
const G = 9.81;
/** Une eau très peu profonde compterait comme un mur : sous ce fond, on garde cette profondeur. */
const SHALLOWEST_M = 10;

const STEPS = [];
for (let dy = -3; dy <= 3; dy++)
  for (let dx = -3; dx <= 3; dx++) {
    const common = gcd(Math.abs(dx), Math.abs(dy));
    if (common === 1) STEPS.push([dy, dx]);
  }
function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}

/** Une grille [lignes du pôle sud au pôle nord] × [colonnes de −180 à 180 exclu], en mètres, le fond négatif. */
export function oceanGrid(metres, rows, cols) {
  const slowness = new Float64Array(rows * cols); // minutes par kilomètre ; 0 = terre
  for (let i = 0; i < slowness.length; i++)
    if (metres[i] < 0)
      slowness[i] =
        1000 / 60 / Math.sqrt(G * Math.max(SHALLOWEST_M, -metres[i]));
  const stepDeg = 180 / (rows - 1);
  const lat = (row) => -90 + row * stepDeg;
  const r = Math.PI / 180;
  // La longueur d'un pas ne dépend que de sa ligne de départ et de sa direction.
  const lengths = STEPS.map(([dy, dx]) =>
    Float64Array.from({ length: rows }, (_, row) => {
      const a = lat(row) * r;
      const b = lat(row + dy) * r;
      const s =
        Math.sin((b - a) / 2) ** 2 +
        Math.cos(a) * Math.cos(b) * Math.sin((dx * stepDeg * r) / 2) ** 2;
      return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(Math.max(0, s))));
    })
  );
  return { rows, cols, stepDeg, slowness, lengths };
}

const cellOf = ({ rows, cols, stepDeg }, lat, lon) => [
  Math.max(0, Math.min(rows - 1, Math.round((lat + 90) / stepDeg))),
  ((Math.round((lon + 180) / stepDeg) % cols) + cols) % cols,
];

/** La case d'eau la plus proche d'un lieu, à `within` cases près ; −1 s'il n'y en a pas. */
export function nearestWater(grid, lat, lon, within = 4, times = null) {
  const [row, col] = cellOf(grid, lat, lon);
  const { rows, cols, slowness } = grid;
  const narrow = Math.cos((lat * Math.PI) / 180);
  let best = -1;
  let least = Infinity;
  for (let dy = -within; dy <= within; dy++)
    for (let dx = -within; dx <= within; dx++) {
      const y = row + dy;
      if (y < 0 || y >= rows) continue;
      const i = y * cols + ((((col + dx) % cols) + cols) % cols);
      const far = dy * dy + dx * dx * narrow * narrow;
      if (!slowness[i] || far >= least || (times && !isFinite(times[i])))
        continue;
      least = far;
      best = i;
    }
  return best;
}

/** Minutes depuis le départ, pour chaque case ; `Infinity` : terre, ou mer fermée. `sources` : des cases de départ. */
export function travelMinutes(grid, sources) {
  const { rows, cols, slowness, lengths } = grid;
  const time = new Float64Array(rows * cols).fill(Infinity);
  // Un tas binaire d'entrées (temps, case) ; une entrée dépassée est sautée à la sortie.
  let keys = new Float64Array(1 << 20);
  let ids = new Int32Array(1 << 20);
  let size = 0;
  const push = (key, id) => {
    if (size === keys.length) {
      const wider = new Float64Array(size * 2);
      wider.set(keys);
      keys = wider;
      const more = new Int32Array(size * 2);
      more.set(ids);
      ids = more;
    }
    let i = size++;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (keys[up] <= key) break;
      keys[i] = keys[up];
      ids[i] = ids[up];
      i = up;
    }
    keys[i] = key;
    ids[i] = id;
  };
  const pop = () => {
    const out = ids[0];
    const key = keys[--size];
    const id = ids[size];
    let i = 0;
    for (;;) {
      let next = 2 * i + 1;
      if (next >= size) break;
      if (next + 1 < size && keys[next + 1] < keys[next]) next++;
      if (keys[next] >= key) break;
      keys[i] = keys[next];
      ids[i] = ids[next];
      i = next;
    }
    keys[i] = key;
    ids[i] = id;
    return out;
  };
  for (const source of sources) {
    time[source] = 0;
    push(0, source);
  }
  const done = new Uint8Array(rows * cols);
  while (size) {
    const at = pop();
    if (done[at]) continue;
    done[at] = 1;
    const row = (at / cols) | 0;
    const col = at - row * cols;
    for (let k = 0; k < STEPS.length; k++) {
      const [dy, dx] = STEPS[k];
      const y = row + dy;
      if (y < 0 || y >= rows) continue;
      const to = y * cols + ((col + dx + cols) % cols);
      if (!slowness[to] || done[to]) continue;
      // Les cases traversées : toutes de l'eau, sinon le pas saute une île.
      const parts = Math.max(Math.abs(dy), Math.abs(dx));
      let sum = (slowness[at] + slowness[to]) / 2;
      let open = true;
      for (let p = 1; p < parts && open; p++) {
        const s =
          slowness[
            (row + Math.round((dy * p) / parts)) * cols +
              ((col + Math.round((dx * p) / parts) + cols) % cols)
          ];
        if (s) sum += s;
        else open = false;
      }
      if (!open) continue;
      const t = time[at] + (sum / parts) * lengths[k][row];
      if (t < time[to]) {
        time[to] = t;
        push(t, to);
      }
    }
  }
  return time;
}
