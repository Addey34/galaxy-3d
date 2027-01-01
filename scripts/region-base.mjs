/* global fetch, Buffer, URL */
/**
 * LA CARTE GÉNÉRALE D'UN MONDE, LUE COMME LE NAVIGATEUR LA MONTRE : les tuiles du jeu de base au niveau le plus fin qu'il sert, en cache.
 *
 * Deux usages : apparier le ton d'une région à sa base (`region-tone-match.mjs`), et COMPLÉTER les carreaux qu'une image régionale ne
 * remplit pas (`bake-imagery-tiles.mjs`, `fillFromBase` de la recette).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

import { REGISTRY_CONFIG } from './lib/registry-config.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, '.cache', 'tone-match');

/** `region` : la carte à lire est celle de cette région (une image plus fine posée dedans), pas la carte générale. */
export async function openBase(body, region) {
  mkdirSync(CACHE, { recursive: true });
  const { createServer } = await import('vite');
  const loader = await createServer({
    configFile: REGISTRY_CONFIG,
    logLevel: 'error',
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    resolve: { alias: { '@': join(ROOT, 'src') } },
  });
  const load = (path) => loader.ssrLoadModule(path);
  const { SURFACE_TILESETS, REGIONAL_TILESETS } = await load(
    '/src/config/surfaceTilesets.ts'
  );
  const { tileUrl } = await load('/src/core/tileUrl.ts');
  const { tileBounds, tileIndexAt } = await load('/src/core/tilePyramid.ts');
  await loader.close();
  const base = region
    ? REGIONAL_TILESETS.get(body)?.find((r) => r.tileset.id === region)?.tileset
    : SURFACE_TILESETS.get(body);
  if (!base) throw new Error(`${region ?? body} : pas de carte à lire dessous`);

  async function fetchTile(index) {
    const url = tileUrl(base.service, index);
    const file = join(CACHE, createHash('sha1').update(url).digest('hex'));
    if (existsSync(file)) return readFileSync(file);
    // Une base cuite ici et pas encore téléversée se lit dans le dossier du cuiseur : mêmes octets, même chemin.
    const baked = join(
      ROOT,
      '.cache',
      'galaxy-data',
      decodeURIComponent(new URL(url).pathname)
    );
    if (existsSync(baked)) return readFileSync(baked);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} : HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    writeFileSync(file, bytes);
    return bytes;
  }

  /** Les octets sRGB d'une tuile de la base. */
  async function readTile(index) {
    const { data, info } = await sharp(await fetchTile(index))
      .removeAlpha()
      .toColourspace('srgb')
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { data, info, bounds: tileBounds(index, base.matrix) };
  }

  /**
   * Un lecteur de couleur sur une emprise : `at(lat, lon, out)` écrit rouge, vert, bleu. Interpolation bilinéaire DANS la tuile, bord
   * tenu, comme la carte graphique du visiteur : un bord complété se confond alors avec la base voisine.
   */
  async function sampler({ west, east, south, north }) {
    const level = base.maxLevel;
    const first = tileIndexAt(level, north, west, base.matrix);
    const last = tileIndexAt(level, south, east, base.matrix);
    const tiles = new Map();
    for (let row = first.row; row <= last.row; row += 1)
      for (let column = first.column; column <= last.column; column += 1)
        tiles.set(`${row}/${column}`, await readTile({ level, row, column }));
    const edge = 1e-9;
    return (lat, lon, out) => {
      const { row, column } = tileIndexAt(
        level,
        Math.min(north - edge, Math.max(south + edge, lat)),
        Math.min(east - edge, Math.max(west + edge, lon)),
        base.matrix
      );
      const { data, info, bounds } = tiles.get(`${row}/${column}`);
      const x = Math.min(
        info.width - 1,
        Math.max(
          0,
          ((lon - bounds.west) / (bounds.east - bounds.west)) * info.width - 0.5
        )
      );
      const y = Math.min(
        info.height - 1,
        Math.max(
          0,
          ((bounds.north - lat) / (bounds.north - bounds.south)) * info.height -
            0.5
        )
      );
      const x0 = Math.min(Math.floor(x), info.width - 2);
      const y0 = Math.min(Math.floor(y), info.height - 2);
      const fx = x - x0;
      const fy = y - y0;
      const c = info.channels;
      const i = (y0 * info.width + x0) * c;
      const j = i + info.width * c;
      for (let k = 0; k < 3; k += 1) {
        const o = c < 3 ? 0 : k;
        out[k] =
          (data[i + o] * (1 - fx) + data[i + c + o] * fx) * (1 - fy) +
          (data[j + o] * (1 - fx) + data[j + c + o] * fx) * fy;
      }
    };
  }

  return { base, tileIndexAt, readTile, sampler };
}
