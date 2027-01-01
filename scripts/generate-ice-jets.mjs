#!/usr/bin/env node
/* global AbortSignal, Buffer, console, fetch, process */
/**
 * LES JETS DES MONDES GLACÉS (lot 66) → `public/assets/ice-jets/jets.json`. `pnpm icejets:generate`, `--check`, `--refresh`.
 *
 * ENCELADE. La table des jets (Porco, DiNino et Nimmo 2014) est sous droits réservés ; la NASA publie en revanche la CARTE où ils sont tous
 * placés (PIA17188, domaine public) : un cercle par jet, centré sur sa source, large comme son incertitude. Ce script y relève chaque cercle, puis
 * cale cette carte sur la mosaïque que Galaxy montre, parce que les deux n'ont pas été assemblées ensemble et s'écartent de 8 km par endroits.
 *
 * TÉMOIN. La légende compte 100 geysers, dont deux croix et cinq cercles pointillés : un autre compte est un échec. L'écart de calage qui reste est
 * mesuré et écrit dans le fichier.
 *
 * TRITON ET EUROPE. Les deux panaches confirmés de Triton ont leur place dans la nomenclature de l'UAI ; les lieux soupçonnés d'Europe sont cités de
 * deux articles, et leurs phrases cherchées dans les pages lues.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = resolve(ROOT, '.cache/ice-jets');
const OUT = resolve(ROOT, 'public/assets/ice-jets/jets.json');
const TEXTURE = resolve(
  ROOT,
  'public/assets/textures/enceladus/enceladus_surface_8k.jpg'
);
const REFRESH = process.argv.includes('--refresh');
const CHECK = process.argv.includes('--check');
const AGENT = 'small-body-catalogue/1.0';
const RADIUS_KM = 252.1;
/** Le bord de la carte : 65° sud, dit par la projection et retrouvé par le calage. */
const EDGE_COLAT = 25;
const NASA = 'https://science.nasa.gov';

/** Chaque page lue, et les mots qu'on y cherche : un texte qui change se voit ici. */
const PAGES = {
  map: {
    url: `${NASA}/resource/surveyors-map-of-enceladus-geyser-basin/`,
    words: [
      'all 100 geysers have been plotted',
      'Five sources are indicated by dashed circles',
      'The two crosses',
      'The uncertainty attached to each location is given by the size of the surrounding circle',
    ],
  },
  tides: {
    url: `${NASA}/resource/enceladus-plume-brightness-variations/`,
    words: ['tidal stresses are important'],
  },
  triton: {
    url: `${NASA}/photojournal/tritons-dark-plume/`,
    words: [
      'rises vertically nearly eight kilometers',
      'drifts 150 kilometers (90 miles) westward',
    ],
  },
  hubble: {
    url: `${NASA}/photojournal/hubble-sees-recurring-plume-erupting-from-europa/`,
    words: [
      'rises about 62 miles (100 kilometers)',
      'about 30 miles (50 kilometers) high',
    ],
  },
  galileo: {
    url: `${NASA}/solar-system/old-data-reveal-new-evidence-of-europa-plumes/`,
    words: ['spacecraft in 1997'],
  },
  webb: {
    url: `${NASA}/missions/webb/nasas-webb-finds-carbon-source-on-surface-of-jupiters-moon-europa/`,
    words: ['shows no evidence of plume activity'],
  },
  doubt: {
    url: 'https://www.eurekalert.org/news-releases/1128508',
    words: [
      '99.9% confidence',
      'less than 90% confidence',
      'arrives in the Jupiter system in 2030',
    ],
  },
};
/** Les articles ouverts dont viennent une place ou un nombre, lus en entier le 2027-01-01. */
const PAPERS = {
  brightness: 'https://arxiv.org/abs/2305.13489',
  triton: 'https://arxiv.org/abs/2112.04627',
  europa: 'https://arxiv.org/abs/1711.03628',
};
const MAP_IMAGE =
  'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/p/i/a/PIA17188.jpg';

async function cached(name, url) {
  const file = resolve(CACHE, name);
  if (!REFRESH && existsSync(file)) return readFileSync(file);
  const answer = await fetch(url, {
    headers: { 'User-Agent': AGENT },
    signal: AbortSignal.timeout(60_000),
  });
  if (!answer.ok) throw new Error(`${url} : HTTP ${answer.status}`);
  const bytes = Buffer.from(await answer.arrayBuffer());
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(file, bytes);
  writeFileSync(
    resolve(CACHE, 'read.json'),
    JSON.stringify({ retrieved: new Date().toISOString().slice(0, 10) })
  );
  return bytes;
}

// ── 1. les cercles de la carte ──
const HUES = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'magenta'];
const WHITE = HUES.length + 1;
/** Le plus petit cercle pointillé a six coupures ; aucun cercle plein n'en a plus de trois. */
const DASHES = 5;

/** La teinte de chaque pixel : 0 rien, 1 à 7 une couleur franche, 8 un blanc. */
function huesOf(data, count) {
  const hue = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const [r, g, b] = [data[3 * i], data[3 * i + 1], data[3 * i + 2]];
    const [top, low] = [Math.max(r, g, b), Math.min(r, g, b)];
    if (top > 85 && (top - low) / top > 0.45) {
      const d = top - low;
      const turn =
        top === r ? (g - b) / d : top === g ? 2 + (b - r) / d : 4 + (r - g) / d;
      const h = (turn * 60 + 360) % 360;
      hue[i] =
        1 +
        (h < 14 || h > 340
          ? 0
          : [44, 80, 150, 200, 265, 341].findIndex((to) => h < to) + 1);
    } else if (low > 150) hue[i] = WHITE;
  }
  return hue;
}

/** Les pixels d'une teinte, réunis par morceaux ; un trou de `gap` pixels ne sépare pas (cercles pointillés ou coupés par un autre). */
function patches(hue, size, colour, gap) {
  const seen = new Uint8Array(hue.length);
  const found = [];
  for (let i = 0; i < hue.length; i++) {
    if (hue[i] !== colour || seen[i]) continue;
    const queue = [i];
    seen[i] = 1;
    for (let k = 0; k < queue.length; k++) {
      const [x, y] = [queue[k] % size, Math.floor(queue[k] / size)];
      for (let dy = -gap; dy <= gap; dy++)
        for (let dx = -gap; dx <= gap; dx++) {
          const j = (y + dy) * size + x + dx;
          if (x + dx < 0 || x + dx >= size || hue[j] !== colour || seen[j])
            continue;
          seen[j] = 1;
          queue.push(j);
        }
    }
    if (queue.length > 40 && queue.length < 9000) found.push(queue);
  }
  return found;
}

function circlesOf(hue, size) {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const at = (x, y) => hue[Math.round(y) * size + Math.round(x)] ?? 0;
  /** La part du cercle qui a cette teinte, moins ce qu'on en trouve juste dedans et juste dehors. */
  const fit = (x, y, r, colour) => {
    const n = Math.max(40, Math.round(2 * Math.PI * r));
    const share = (q) => {
      let hit = 0;
      for (let k = 0; k < n; k++) {
        const a = (2 * Math.PI * k) / n;
        if (at(x + q * Math.cos(a), y + q * Math.sin(a)) === colour) hit++;
      }
      return hit / n;
    };
    return share(r) - Math.max(share(r - 5), share(r + 6));
  };
  const through = (A, B, C) => {
    const d =
      2 * (A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1]));
    if (Math.abs(d) < 20) return null;
    const [a, b, c] = [A, B, C].map(([x, y]) => x * x + y * y);
    const x = (a * (B[1] - C[1]) + b * (C[1] - A[1]) + c * (A[1] - B[1])) / d;
    const y = (a * (C[0] - B[0]) + b * (A[0] - C[0]) + c * (B[0] - A[0])) / d;
    return [x, y, Math.hypot(A[0] - x, A[1] - y)];
  };
  const found = [];
  for (let colour = 1; colour <= WHITE; colour++) {
    // Le blanc est aussi la couleur des noms écrits sur la carte : il faut un cercle entier, et de la taille d'un cercle.
    const white = colour === WHITE;
    for (let patch of patches(hue, size, colour, white ? 3 : 10))
      for (let turn = 0; turn < 4 && patch.length > 30; turn++) {
        let best = [0];
        for (let k = 0; k < 2500; k++) {
          const pick = () => {
            const i = patch[Math.floor(random() * patch.length)];
            return [i % size, Math.floor(i / size)];
          };
          const circle = through(pick(), pick(), pick());
          if (!circle || circle[2] < 5 || circle[2] > 64) continue;
          const score = fit(...circle, colour);
          if (score > best[0]) best = [score, ...circle];
        }
        if (best[0] < (white ? 0.9 : 0.6)) break;
        for (let step = 1; step > 0.1; step /= 2)
          for (let more = true; more;) {
            more = false;
            for (const [dx, dy, dr] of [
              [1, 0, 0],
              [-1, 0, 0],
              [0, 1, 0],
              [0, -1, 0],
              [0, 0, 1],
              [0, 0, -1],
            ]) {
              const next = [
                best[1] + dx * step,
                best[2] + dy * step,
                best[3] + dr * step,
              ];
              const score = fit(...next, colour);
              if (score > best[0] + 1e-6) {
                best = [score, ...next];
                more = true;
              }
            }
          }
        const [, x, y, r] = best;
        const twin = found.some(
          (c) => c.colour === colour && Math.hypot(c.x - x, c.y - y) < 6
        );
        if (!twin && (!white || r > 12)) found.push({ colour, x, y, r });
        patch = patch.filter(
          (i) =>
            Math.abs(Math.hypot((i % size) - x, Math.floor(i / size) - y) - r) >
            5
        );
      }
  }
  // Un cercle pointillé s'interrompt tout autour ; un cercle plein, seulement là où un autre le recouvre. Sur cinq pixels de large : deux teintes qui
  // se touchent se mélangent, ce n'est pas un vide.
  for (const circle of found) {
    const n = 720;
    const on = Array.from({ length: n }, (_, k) => {
      const a = (2 * Math.PI * k) / n;
      return [-2, -1, 0, 1, 2].some(
        (d) =>
          at(
            circle.x + (circle.r + d) * Math.cos(a),
            circle.y + (circle.r + d) * Math.sin(a)
          ) !== 0
      );
    });
    circle.gaps = on.filter((v, k) => !v && on[(k + n - 1) % n]).length;
  }
  return found;
}

/** Les deux croix blanches : un trait couché et un trait debout de 50 pixels au moins, qui se coupent en leur milieu. */
function crossesOf(hue, size) {
  const run = (x, y, dx, dy) => {
    let n = 0;
    while (hue[(y + dy * (n + 1)) * size + x + dx * (n + 1)] === WHITE) n++;
    return n;
  };
  const hits = [];
  for (let y = 40; y < size - 40; y++)
    for (let x = 40; x < size - 40; x++) {
      if (hue[y * size + x] !== WHITE) continue;
      const arms = [
        run(x, y, 1, 0),
        run(x, y, -1, 0),
        run(x, y, 0, 1),
        run(x, y, 0, -1),
      ];
      if (Math.min(...arms) > 20 && Math.max(...arms) < 40) hits.push([x, y]);
    }
  const groups = [];
  for (const [x, y] of hits) {
    const near = groups.find((g) => Math.hypot(g[0][0] - x, g[0][1] - y) < 12);
    if (near) near.push([x, y]);
    else groups.push([[x, y]]);
  }
  return groups.map((g) => ({
    x: g.reduce((t, [x]) => t + x, 0) / g.length,
    y: g.reduce((t, [, y]) => t + y, 0) / g.length,
  }));
}

// ── 2. caler la carte sur la mosaïque de Galaxy ──
const GRID = 900;
const HALF = (GRID - 1) / 2;
const TAN = Math.tan((EDGE_COLAT * Math.PI) / 360);
const KM = (2 * RADIUS_KM * TAN) / HALF;

/** Un point de la grille polaire en latitude et longitude EST : 0° en bas, 90° ouest à droite, comme la carte. */
function toLatLon(x, y) {
  const [u, v] = [(x - HALF) / HALF, (y - HALF) / HALF];
  const colat = (2 * Math.atan(Math.hypot(u, v) * TAN) * 180) / Math.PI;
  const east = ((-Math.atan2(u, v) * 180) / Math.PI + 360) % 360;
  return [colat - 90, east];
}

async function relief(values) {
  const bytes = Buffer.from(values.map((v) => Math.max(0, Math.min(255, v))));
  const blur = (sigma) =>
    sharp(bytes, { raw: { width: GRID, height: GRID, channels: 1 } })
      .blur(sigma)
      .greyscale()
      .raw()
      .toBuffer();
  const [fine, wide] = await Promise.all([blur(3), blur(16)]);
  // Bornés : les cercles et les noms, très clairs, ne doivent pas compter plus que le sol.
  return Float32Array.from(fine, (v, i) =>
    Math.max(-25, Math.min(25, v - wide[i]))
  );
}

const basis = (x, y) => {
  const [u, v] = [(x - 450) / 450, (y - 450) / 450];
  return [1, u, v, u * u, u * v, v * v, u ** 3, u * u * v, u * v * v, v ** 3];
};
const apply = (w, q) => w.reduce((t, v, i) => t + v * q[i], 0);
/** Moindres carrés. */
function solve(rows, goals) {
  const K = rows[0].length;
  const M = Array.from({ length: K }, () => new Float64Array(K + 1));
  rows.forEach((q, i) => {
    for (let a = 0; a < K; a++) {
      for (let b = 0; b < K; b++) M[a][b] += q[a] * q[b];
      M[a][K] += q[a] * goals[i];
    }
  });
  for (let a = 0; a < K; a++) {
    let p = a;
    for (let b = a + 1; b < K; b++)
      if (Math.abs(M[b][a]) > Math.abs(M[p][a])) p = b;
    [M[a], M[p]] = [M[p], M[a]];
    for (let b = 0; b < K; b++) {
      if (b === a) continue;
      const f = M[b][a] / M[a][a];
      for (let j = a; j <= K; j++) M[b][j] -= f * M[a][j];
    }
  }
  return M.map((q, a) => q[K] / q[a]);
}

async function alignment(map, size) {
  const texture = await sharp(TEXTURE, { limitInputPixels: false })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = texture.info;
  const nasa = new Float32Array(GRID * GRID);
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) {
      const at =
        Math.round((y * (size - 1)) / (GRID - 1)) * size +
        Math.round((x * (size - 1)) / (GRID - 1));
      nasa[y * GRID + x] =
        (map[3 * at] + map[3 * at + 1] + map[3 * at + 2]) / 3;
    }
  const ours = (place) => {
    const out = new Float32Array(GRID * GRID);
    for (let y = 0; y < GRID; y++)
      for (let x = 0; x < GRID; x++) {
        const [lat, lon] = toLatLon(...place(x, y));
        const px = Math.floor((((lon + 180) % 360) / 360) * width);
        const py = Math.min(
          height - 1,
          Math.floor(((90 - lat) / 180) * height)
        );
        out[y * GRID + x] = texture.data[py * width + px];
      }
    return out;
  };
  const left = await relief(nasa);
  let wx = new Array(10).fill(0);
  let wy = new Array(10).fill(0);
  let error = Infinity;
  let used = 0;
  for (const [half, reach] of [
    [50, 44],
    [50, 14],
    [40, 10],
  ]) {
    const [ax, ay] = [wx, wy];
    const place = (x, y) => {
      const q = basis(x, y);
      return [x + apply(ax, q), y + apply(ay, q)];
    };
    const right = await relief(ours(place));
    let good = [];
    for (let by = 75; by <= 825; by += 50)
      for (let bx = 75; bx <= 825; bx += 50) {
        if (Math.hypot(bx - 450, by - 450) > 395) continue;
        let best = [0.5];
        for (let dy = -reach; dy <= reach; dy++)
          for (let dx = -reach; dx <= reach; dx++) {
            let [a, b, ab] = [0, 0, 0];
            for (let y = -half; y < half; y += 2)
              for (let x = -half; x < half; x += 2) {
                const [xx, yy] = [bx + x + dx, by + y + dy];
                if (xx < 0 || yy < 0 || xx >= GRID || yy >= GRID) continue;
                const p = left[(by + y) * GRID + bx + x] ?? 0;
                const q = right[yy * GRID + xx];
                a += p * p;
                b += q * q;
                ab += p * q;
              }
            const score = ab / Math.sqrt(a * b || 1);
            if (score > best[0]) best = [score, dx, dy];
          }
        if (
          best.length > 1 &&
          Math.max(Math.abs(best[1]), Math.abs(best[2])) < reach
        )
          good.push({ bx, by, goal: place(bx + best[1], by + best[2]) });
      }
    for (let turn = 0; turn < 4; turn++) {
      const rows = good.map((g) => basis(g.bx, g.by));
      wx = solve(
        rows,
        good.map((g) => g.goal[0] - g.bx)
      );
      wy = solve(
        rows,
        good.map((g) => g.goal[1] - g.by)
      );
      const miss = good.map((g, i) =>
        Math.hypot(
          g.bx + apply(wx, rows[i]) - g.goal[0],
          g.by + apply(wy, rows[i]) - g.goal[1]
        )
      );
      const sorted = [...miss].sort((a, b) => a - b);
      error = sorted[sorted.length >> 1] * KM;
      used = good.length;
      const limit = Math.max(2, 3 * sorted[sorted.length >> 1]);
      if (!miss.some((m) => m > limit)) break;
      good = good.filter((_, i) => miss[i] <= limit);
    }
  }
  if (used < 60 || error > 0.6)
    throw new Error(
      `Encelade : calage de la carte mauvais (${used} zones, ${error.toFixed(2)} km)`
    );
  console.log(
    `calage de la carte sur la mosaïque : ${used} zones, écart médian ${error.toFixed(2)} km`
  );
  return {
    error,
    place(px, py) {
      const [x, y] = [
        (px * (GRID - 1)) / (size - 1),
        (py * (GRID - 1)) / (size - 1),
      ];
      const q = basis(x, y);
      return toLatLon(x + apply(wx, q), y + apply(wy, q));
    },
  };
}

/** Les rayures de tigre, suivies sur la carte (en millièmes de sa largeur) : à quelle fissure un jet appartient. */
const STRIPES = {
  alexandria: [
    [601, 105],
    [604, 127],
    [632, 192],
    [637, 226],
    [708, 315],
    [765, 369],
    [803, 404],
  ],
  cairo: [
    [497, 154],
    [481, 227],
    [507, 237],
    [524, 284],
    [560, 324],
    [585, 371],
    [611, 412],
    [632, 464],
    [658, 502],
    [691, 528],
    [714, 577],
    [732, 620],
    [735, 653],
  ],
  baghdad: [
    [228, 233],
    [243, 264],
    [284, 315],
    [338, 355],
    [399, 405],
    [440, 453],
    [476, 500],
    [499, 533],
    [515, 573],
    [532, 605],
    [553, 630],
    [594, 664],
    [621, 704],
    [650, 733],
    [672, 765],
    [691, 819],
  ],
  baghdadWest: [
    [532, 605],
    [539, 638],
    [545, 682],
    [549, 700],
    [567, 733],
  ],
  damascus: [
    [179, 362],
    [187, 380],
    [220, 407],
    [246, 457],
    [263, 474],
    [299, 508],
    [317, 541],
    [318, 582],
    [339, 603],
    [356, 643],
    [361, 671],
    [363, 728],
    [377, 778],
    [371, 797],
    [365, 831],
  ],
  damascusEast: [
    [361, 671],
    [388, 710],
    [414, 731],
    [444, 769],
  ],
};
const STRIPE_REACH = 24;
function stripeOf(x, y, size) {
  const [u, v] = [(x / size) * 1000, (y / size) * 1000];
  let best = [STRIPE_REACH, null];
  for (const [name, line] of Object.entries(STRIPES))
    for (let i = 1; i < line.length; i++) {
      const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
      const [dx, dy] = [bx - ax, by - ay];
      const s = Math.max(
        0,
        Math.min(1, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy))
      );
      const gap = Math.hypot(u - ax - s * dx, v - ay - s * dy);
      if (gap < best[0]) best = [gap, name.replace(/East|West/, '')];
    }
  return best[1];
}

// ── 3. assembler ──
for (const [key, { url, words }] of Object.entries(PAGES)) {
  const html = (await cached(`${key}.html`, url)).toString('utf8');
  const text = html
    .replace(/<(script|style)[\s\S]*?<\/\1>|<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&#8217;|&rsquo;/g, '’')
    .replace(/\s+/g, ' ');
  for (const word of words)
    if (!text.includes(word))
      throw new Error(`${url} ne contient plus « ${word} »`);
}
const image = await sharp(await cached('PIA17188.jpg', MAP_IMAGE))
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const size = image.info.width;
if (size !== image.info.height) throw new Error('la carte n’est plus carrée');
const hue = huesOf(image.data, size * size);
const circles = circlesOf(hue, size);
const crosses = crossesOf(hue, size);
const dotted = circles.filter((c) => c.gaps >= DASHES);
console.log(
  `carte de la NASA : ${circles.length} cercles dont ${dotted.length} pointillés, ${crosses.length} croix`
);
if (
  circles.length + crosses.length !== 100 ||
  crosses.length !== 2 ||
  dotted.length !== 5
)
  throw new Error(
    'le compte de la légende (100 geysers, 5 pointillés, 2 croix) ne tombe pas juste'
  );
const fit = await alignment(image.data, size);
const pxKm = (KM * (GRID - 1)) / (size - 1);
const round = (v, n) => Number(v.toFixed(n));
const jets = [
  ...circles.map((c) => ({ ...c, sure: c.gaps < DASHES })),
  ...crosses.map((c) => ({ ...c, r: null, sure: false })),
]
  .map(({ x, y, r, sure }) => {
    const [lat, lon] = fit.place(x, y);
    return {
      stripe: stripeOf(x, y, size),
      row: [
        round(lat, 2),
        round(lon, 2),
        r === null ? null : round(r * pxKm, 1),
        sure ? 1 : 0,
      ],
    };
  })
  .sort((a, b) => a.row[0] - b.row[0]);
const byStripe = Object.fromEntries(
  ['damascus', 'baghdad', 'cairo', 'alexandria', null].map((name) => [
    name ?? 'other',
    jets.filter((j) => j.stripe === name).map((j) => j.row),
  ])
);
console.log(
  Object.entries(byStripe)
    .map(([name, rows]) => `${name} ${rows.length}`)
    .join(', ')
);

const names = JSON.parse(
  readFileSync(resolve(ROOT, 'public/assets/gazetteer/triton.json'), 'utf8')
);
const plume = (name, cloudKm) => {
  const found = names.find((n) => n.name === name && n.code === 'PU');
  if (!found) throw new Error(`l’UAI ne nomme plus ${name}`);
  return {
    id: name.toLowerCase(),
    name,
    lat: found.lat,
    lon: found.lon,
    cloudKm,
  };
};
const { retrieved } = JSON.parse(
  readFileSync(resolve(CACHE, 'read.json'), 'utf8')
);
const file = {
  retrieved,
  pages: Object.fromEntries(
    Object.entries(PAGES).map(([key, { url }]) => [key, url])
  ),
  papers: PAPERS,
  enceladus: { alignmentKm: round(fit.error, 1), stripes: byStripe },
  // La traînée de Mahilani dépasse 100 km (Hofgartner et al. 2022) ; celle de Hili n'a pas de longueur lue.
  triton: {
    heightKm: 8,
    plumes: [plume('Mahilani', 100), plume('Hili', null)],
  },
  // McGrath et Sparks 2017 : longitudes OUEST, retournées ici ; en 2012, deux taches à 55 et 75 degrés sud, un seul repère au milieu.
  europa: [
    { id: 'hubble-2012', lat: -65, lon: 180, heightKm: null },
    {
      id: 'hubble-2014',
      lat: -16.4,
      lon: round(360 - 275.7, 1),
      heightKm: [50, 100],
    },
  ],
};
const text = `${JSON.stringify(file)}\n`;
if (CHECK) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text) {
    console.error(
      'public/assets/ice-jets/jets.json n’est plus ce que le script écrit'
    );
    process.exit(1);
  }
  console.log('public/assets/ice-jets/jets.json à jour');
} else {
  mkdirSync(resolve(OUT, '..'), { recursive: true });
  writeFileSync(OUT, text);
  console.log(`écrit : ${OUT} (${text.length} o)`);
}
