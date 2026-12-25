import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { parseShapeGlb } from '@/components/celestial/shapeGlb';
import { localDirectionToGeographic } from '@/core/frames';

/**
 * LA CARTE D'UN PETIT CORPS EST POSÉE DANS LE REPÈRE DE SON MODÈLE (2026-12-26).
 *
 * Tempel 1, Hartley 2 et Šteins : la photomosaïque et le modèle viennent des mêmes images, mais de deux fichiers, et chacun
 * passe par son propre script. Une carte tournée ou en miroir reste belle ; rien d'autre que ceci ne le dirait.
 */

const { degToRad } = THREE.MathUtils;

interface Raster {
  data: Buffer;
  width: number;
  height: number;
}

async function shippedMap(body: string): Promise<Raster> {
  const { data, info } = await sharp(
    `public/assets/textures/${body}/${body}_surface_1k.jpg`
  )
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** Teinte moyenne de la carte à moins de `radiusDeg` d'un point. */
function tone(map: Raster, lat: number, lon: number, radiusDeg: number) {
  const perDeg = map.width / 360;
  const x0 = ((((lon + 180) % 360) + 360) % 360) * perDeg;
  const y0 = (90 - lat) * perDeg;
  const half = (radiusDeg * perDeg) / Math.max(0.1, Math.cos(degToRad(lat)));
  let sum = 0;
  let count = 0;
  for (
    let y = Math.max(0, Math.floor(y0 - radiusDeg * perDeg));
    y <= Math.min(map.height - 1, y0 + radiusDeg * perDeg);
    y++
  )
    for (let x = Math.floor(x0 - half); x <= x0 + half; x++) {
      const column = ((x % map.width) + map.width) % map.width;
      sum += map.data[y * map.width + column]!;
      count++;
    }
  return sum / count;
}

function vertices(body: string): THREE.Vector3[] {
  const file = readFileSync(
    `public/assets/models/${body}/${body}_shape_2k.glb`
  );
  const { scene } = parseShapeGlb(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
  );
  const out: THREE.Vector3[] = [];
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const position = (o.geometry as THREE.BufferGeometry).getAttribute(
      'position'
    );
    for (let i = 0; i < position.count; i++)
      out.push(new THREE.Vector3().fromBufferAttribute(position, i));
  });
  return out;
}

const correlation = (a: number[], b: number[], w = a.map(() => 1)): number => {
  const total = w.reduce((s, v) => s + v, 0);
  const mean = (x: number[]) => x.reduce((s, v, i) => s + v * w[i]!, 0) / total;
  const [ma, mb] = [mean(a), mean(b)];
  const cross = (x: number[], mx: number, y: number[], my: number) =>
    x.reduce((s, v, i) => s + w[i]! * (v - mx) * (y[i]! - my), 0);
  return (
    cross(a, ma, b, mb) / Math.sqrt(cross(a, ma, a, ma) * cross(b, mb, b, mb))
  );
};

/** [latitude, longitude Est, rayon en km, teinte à 2° moins teinte à 9°], lus dans les fichiers du PDS, à leur repère. */
type Witness = readonly [number, number, number, number];

/**
 * Le modèle publié (`tempel1_2012_plan.tab`, `hartley2_2012_plan.tab`) et la mosaïque (`…_8ppd_imagemosaic….png`) partagent
 * leur repère : les points que le modèle dit fixés par des points de contrôle (drapeau 1) sont ceux que la mosaïque montre, à
 * 81,5 % pour Tempel 1 et 75,7 % pour Hartley 2, contre 76,1 et 71,6 % au mieux pour une carte en miroir ou renversée
 * (mesuré le 2026-12-26, par pas de 5°). Les points ci-dessous disent que la chaîne de Galaxy a gardé cet accord : leur rayon
 * se retrouve dans le modèle livré, leur teinte dans la carte livrée, au même endroit.
 */
const WITNESSES: Record<
  string,
  { axes?: [number, number, number][]; centre?: number[]; points: Witness[] }
> = {
  'tempel-1': {
    points: [
      [-22, 258, 2.6538, 33],
      [10, 324, 3.2935, 23],
      [64, 340, 2.8169, 21],
      [50, 336, 2.8393, 20],
      [6, 240, 2.6855, 19],
      [-34, 78, 3.1143, 19],
      [30, 228, 2.8792, 18],
      [30, 286, 2.4514, 17],
      [0, 322, 3.2511, 17],
      [40, 232, 2.7054, 17],
      [-62, 70, 2.2672, 17],
      [-10, 310, 3.3028, 17],
      [-16, 328, 2.8629, -20],
      [4, 352, 3.161, -19],
      [-2, 264, 2.4905, -19],
      [-20, 72, 3.258, -19],
      [-6, 312, 3.3517, -18],
      [-30, 66, 3.2962, -18],
      [20, 298, 2.7098, -17],
      [8, 268, 2.4236, -17],
      [42, 258, 2.4048, -17],
      [-34, 356, 2.4618, -16],
      [44, 344, 2.8455, -16],
      [-12, 292, 2.9134, -16],
    ],
  },
  'hartley-2': {
    // Rotation vers les axes principaux, repère de la scène : le pôle du fichier est le long du noyau.
    axes: [
      [0.0042558, -0.9999886, -0.0021468],
      [0.9607269, 0.0046844, -0.277456],
      [0.2774629, -0.0008817, 0.9607359],
    ],
    centre: [-0.0022721, 0.0011429, 0.0040372],
    points: [
      [12, 36, 0.3224, 43],
      [-40, 344, 0.5182, 35],
      [-18, 324, 0.4009, 33],
      [22, 64, 0.3337, 29],
      [6, 20, 0.3332, 27],
      [-26, 348, 0.4322, 27],
      [20, 52, 0.329, 20],
      [42, 6, 0.3698, 19],
      [-16, 14, 0.3761, 19],
      [-20, 44, 0.3853, 17],
      [-34, 24, 0.4575, 16],
      [-6, 48, 0.3427, 14],
      [4, 28, 0.3295, -31],
      [-4, 12, 0.3532, -23],
      [16, 50, 0.3242, -18],
      [-14, 0, 0.378, -17],
      [-18, 32, 0.372, -16],
      [-50, 350, 0.5881, -14],
      [14, 64, 0.3168, -14],
      [-20, 342, 0.4001, -14],
      [-28, 10, 0.4249, -14],
      [-4, 42, 0.3396, -12],
      [8, 294, 0.3905, -12],
      [40, 288, 0.4021, -11],
    ],
  },
};

describe('les points du fichier source, retrouvés dans le modèle et la carte livrés', () => {
  it.each(Object.keys(WITNESSES))('%s', async (body) => {
    const { axes, centre = [0, 0, 0], points } = WITNESSES[body]!;
    const map = await shippedMap(body);
    const model = vertices(body);
    const directions = model.map((v) => v.clone().normalize());
    const placed = points.map(([lat, lon, r]) => {
      const [a, o] = [degToRad(lat), degToRad(lon)];
      const p = new THREE.Vector3(
        Math.cos(a) * Math.cos(o),
        Math.sin(a),
        -Math.cos(a) * Math.sin(o)
      ).multiplyScalar(r);
      if (!axes) return p;
      const c = new THREE.Vector3(...(centre as [number, number, number]));
      const q = p.sub(c);
      return new THREE.Vector3(
        ...(axes.map((axis) => q.dot(new THREE.Vector3(...axis))) as [
          number,
          number,
          number,
        ])
      ).add(c);
    });
    const radius = (d: THREE.Vector3): number => {
      let best = 0;
      directions.forEach((v, i) => {
        if (v.dot(d) > directions[best]!.dot(d)) best = i;
      });
      return model[best]!.length();
    };
    const relief = placed.map(
      (p) => radius(p.clone().normalize()) / p.length()
    );
    const contrast = (turn: number, mirror = 1) =>
      placed.map((p) => {
        const { latitudeDeg, longitudeDeg } = localDirectionToGeographic(p);
        const lon = mirror * longitudeDeg + turn;
        return tone(map, latitudeDeg, lon, 2) - tone(map, latitudeDeg, lon, 9);
      });
    const published = points.map(([, , , t]) => t);
    const shipped = correlation(contrast(0), published);
    let others = -1;
    for (let turn = 0; turn < 360; turn += 5) {
      if (turn >= 10 && turn <= 350)
        others = Math.max(others, correlation(contrast(turn), published));
      others = Math.max(others, correlation(contrast(turn, -1), published));
    }
    expect(Math.min(...relief), `${body} rayon`).toBeGreaterThan(0.95);
    expect(Math.max(...relief), `${body} rayon`).toBeLessThan(1.05);
    expect(shipped, `${body} teinte`).toBeGreaterThan(0.95);
    expect(others, `${body} ailleurs`).toBeLessThan(0.7);
  });
});

/**
 * Šteins : la carte (Stooke) suit le méridien de Leyrat et al. (2010), le modèle celui du cratère Spinel, et aucun document ne
 * donne l'angle entre les deux. Il a été mesuré, 201°, sur l'ombrage de la mosaïque. Témoin INDÉPENDANT : le modèle n'a de
 * relief que là où Rosetta l'a photographié ; l'autre moitié, tirée de courbes de lumière, est lisse. La partie photographiée
 * de la carte doit donc tomber sur la moitié rugueuse. Large (l'accord baisse lentement), mais il refuse une erreur de plus de 30°.
 */
describe('la partie photographiée de Šteins tombe sur la moitié rugueuse du modèle', () => {
  it('steins', async () => {
    const [columns, rows] = [180, 90];
    const { data, width, height } = await shippedMap('steins');
    const counts = new Array<number>(256).fill(0);
    for (const v of data) counts[v]!++;
    const plain = counts.indexOf(Math.max(...counts));
    const cells = () => new Array<number>(columns * rows).fill(0);

    const [seen, total] = [cells(), cells()];
    data.forEach((v, i) => {
      const row = Math.floor((Math.floor(i / width) * rows) / height);
      const at = row * columns + Math.floor(((i % width) * columns) / width);
      total[at]!++;
      if (Math.abs(v - plain) > 1) seen[at]!++;
    });

    // Rayon du modèle par case de 2°, une case vide prenant sa voisine.
    const [sum, count] = [cells(), cells()];
    for (const v of vertices('steins')) {
      const { latitudeDeg, longitudeDeg } = localDirectionToGeographic(v);
      const row = Math.min(rows - 1, Math.floor((90 - latitudeDeg) / 2));
      const column = Math.floor((longitudeDeg + 180) / 2) % columns;
      sum[row * columns + column]! += v.length();
      count[row * columns + column]!++;
    }
    const radius = sum.map((v, i) => v / count[i]!);
    radius.forEach((v, i) => {
      if (Number.isNaN(v)) radius[i] = radius[i - 1] ?? 2.5;
    });

    const smooth = (grid: number[], degrees: number): number[] =>
      grid.map((_, i) => {
        const [row, column] = [Math.floor(i / columns), i % columns];
        const h = Math.round(degrees / 2);
        const cos = Math.cos(degToRad(89 - row * 2));
        const w = Math.min(89, Math.round(h / Math.max(0.05, cos)));
        let [s, n] = [0, 0];
        for (
          let y = Math.max(0, row - h);
          y <= Math.min(rows - 1, row + h);
          y++
        )
          for (let x = -w; x <= w; x++) {
            s += grid[y * columns + ((column + x + columns) % columns)]!;
            n++;
          }
        return s / n;
      });
    const base = smooth(radius, 10);
    const roughness = smooth(
      radius.map((r, i) => ((r - base[i]!) / base[i]!) ** 2),
      14
    ).map((v) => Math.log(v));

    const kept = roughness
      .map((_, i) => i)
      .filter((i) => i >= 6 * columns && i < (rows - 6) * columns);
    const weights = kept.map((i) =>
      Math.cos(degToRad(89 - Math.floor(i / columns) * 2))
    );
    const agreement = (turnDeg: number) =>
      correlation(
        kept.map((i) => {
          const row = Math.floor(i / columns);
          const at = row * columns + (((i % columns) + turnDeg / 2) % columns);
          return seen[at]! / total[at]!;
        }),
        kept.map((i) => roughness[i]!),
        weights
      );
    const curve = Array.from({ length: 36 }, (_, k) => agreement(k * 10));
    const best = curve.indexOf(Math.max(...curve)) * 10;
    expect(Math.min(best, 360 - best)).toBeLessThanOrEqual(20);
    expect(curve[0]).toBeGreaterThan(0.25);
    expect(agreement(160)).toBeLessThan(0);
  });
});
