import { readFileSync } from 'node:fs';
import { vi } from 'vitest';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { bodyDynamics } from '@/config/gravity';
import {
  HorizonsEphemerisService,
  withPublishedDynamics,
  type HorizonsBodyManifest,
} from './HorizonsEphemerisService';

/**
 * Charge le service Horizons sur les binaires RÉELLEMENT COMMITTÉS, pour les tests.
 *
 * Pourquoi ce fixture existe. `HorizonsEphemerisService.load()` passe par `fetch` et
 * `window.location`, absents sous Vitest en environnement `node`. Un test qui veut exercer le
 * chemin de PRODUCTION — celui que voit l'utilisateur — doit donc reconstruire la même
 * structure interne depuis le disque. Trois fichiers de test le faisaient chacun de leur côté,
 * et chacun pouvait diverger de la vraie configuration sans que rien ne le signale : oublier
 * d'injecter la table `bodyDynamics`, par exemple, désactive silencieusement l'interpolation
 * dynamique et fait mesurer au test un comportement que personne n'exécute jamais.
 *
 * D'où un seul point de vérité, aligné sur ce que fait `SolarSystemApp` au démarrage.
 *
 * Ce n'est PAS un mock : les données sont les vrais fichiers du dépôt. Un test bâti dessus
 * échouera légitimement si un futur `pnpm ephemeris:generate` change le pas, la couverture ou
 * le centre d'un corps — c'est le but, ces fichiers font partie du produit.
 */

export const EPHEMERIDES_DIR = 'public/assets/ephemerides/';

export interface HorizonsManifestEntry {
  file: string;
  center?: string;
  /** Le corps dont ce fichier est un tronçon (survol, phase en orbite). */
  segmentOf?: string;
  stepDays: number;
  startJdTdb: number;
  sampleCount: number;
}

/** Le manifeste committé, tel quel. */
export const horizonsManifest = JSON.parse(
  readFileSync(EPHEMERIDES_DIR + 'manifest.json', 'utf-8')
) as { bodies: Record<string, HorizonsManifestEntry> };

/** Celui que l'application charge au démarrage : le même, sans les mondes tardifs (`src/build/lateWorlds.ts`). */
export const startupManifest = JSON.parse(
  readFileSync(EPHEMERIDES_DIR + 'startup/manifest.json', 'utf-8')
) as { bodies: Record<string, HorizonsManifestEntry> };

/** Les vingt-cinq sondes de Galaxy au 2026-12-24 : une liste FIGÉE, pour que ces mesures ne bougent pas à chaque sonde de plus. */
const OPENED_CRAFT: ReadonlySet<string> = new Set([
  'voyager1',
  'voyager2',
  'parker-solar-probe',
  'jwst',
  'new-horizons',
  'cassini',
  'juno',
  'rosetta',
  'bepicolombo',
  'osiris-rex',
  'hayabusa2',
  'solar-orbiter',
  'juice',
  'hera',
  'mars-express',
  'exomars-tgo',
  'galileo',
  'near-shoemaker',
  'stardust',
  'messenger',
  'dawn',
  'lucy',
  'dart',
  'psyche-spacecraft',
  'europa-clipper',
]);

/**
 * La scène de quelqu'un qui a ouvert ces sondes, tardives depuis le 2026-12-29 : c'est elle qui met à l'épreuve les couvertures bornées,
 * les segments et la demande au pic. Le démarrage, lui, n'en demande aucune (`startupManifest`).
 */
export const openedCraftManifest = {
  ...horizonsManifest,
  bodies: Object.fromEntries(
    Object.entries(horizonsManifest.bodies).filter(
      ([name, { segmentOf }]) =>
        name in startupManifest.bodies || OPENED_CRAFT.has(segmentOf ?? name)
    )
  ),
};

/**
 * Instancie le service sur les fichiers du dépôt, avec la MÊME table de dynamique que la
 * couche de composition — sans elle, le service retomberait sur l'interpolation cubique seule
 * et le test n'exercerait pas le chemin réel.
 */
export function horizonsServiceFromDisk(): HorizonsEphemerisService {
  // Le ballant PUBLIÉ au manifeste (Patrocle) s'ajoute comme au chargement réseau.
  const dynamics = withPublishedDynamics(
    bodyDynamics(CELESTIAL_CONFIG),
    Object.entries(horizonsManifest.bodies) as [string, HorizonsBodyManifest][]
  );
  const loaded = new Map<string, unknown>();

  for (const [name, entry] of Object.entries(horizonsManifest.bodies)) {
    const file = readFileSync(EPHEMERIDES_DIR + entry.file);
    loaded.set(name, {
      manifest: entry,
      samples: new Float64Array(
        file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
      ),
      ...(dynamics[name] !== undefined ? { dynamics: dynamics[name] } : {}),
    });
  }

  // Le constructeur est `private` côté TypeScript seulement : au runtime c'est un
  // constructeur ordinaire, et c'est la seule voie pour construire le service hors du
  // navigateur. Le cast est délibéré et confiné ici.
  type Ctor = new (bodies: Map<string, unknown>) => HorizonsEphemerisService;
  return new (HorizonsEphemerisService as unknown as Ctor)(loaded);
}

/**
 * UN HÔTE QUI SERT LES VRAIS OCTETS, et honore `Range` comme Firebase le fait (mesuré le
 * 2026-09-23 : 206, `Content-Range`, borne haute ramenée à la fin du fichier).
 *
 * Il vit ici, avec le reste du fixture, parce que DEUX suites l'exercent depuis le lot 17E —
 * les fenêtres (17C) et le magasin de l'appareil (17E) — et qu'une seconde copie pourrait
 * diverger de la première sans que rien ne le dise.
 */
/** Ce qu'une requête a demandé et reçu : c'est là-dessus que portent la moitié des gardes. */
export interface Served {
  body: string;
  range: string | null;
  bytes: number;
  status: number;
}

export interface ServerOptions {
  /** Corps dont la requête échoue : statut HTTP, ou 0 pour un rejet de transport. */
  fail?: Readonly<Record<string, number>>;
  /** L'hôte IGNORE la plage et rend 200 avec tout le fichier (décision D7, mesuré). */
  ignoreRanges?: boolean;
  /**
   * L'hôte rend un `Content-Range` dont le total n'est pas celui du fichier : c'est le cas du
   * flux COMPRESSÉ (piège 1 du plan, 417 899 au lieu de 440 496 sur Mercure).
   */
  lieAboutTotal?: boolean;
}

const fileCache = new Map<string, Buffer>();

function fileOf(name: string): Buffer {
  const entry = horizonsManifest.bodies[name];
  let file = fileCache.get(name);
  if (!file) {
    file = readFileSync(EPHEMERIDES_DIR + entry.file);
    fileCache.set(name, file);
  }
  return file;
}

function bodyOfUrl(url: string): string {
  const file = url.split('/').pop() ?? '';
  const found = Object.entries(horizonsManifest.bodies).find(
    ([, entry]) => entry.file === file
  );
  if (!found) throw new Error(`fichier inconnu du manifeste : ${file}`);
  return found[0];
}

/** Un hôte qui sert les VRAIS octets, et honore `Range` comme Firebase le fait (mesuré). */
export function serveRealEphemerides(
  log: Served[],
  options: ServerOptions = {}
): typeof fetch {
  const server = async (
    input: unknown,
    init?: RequestInit
  ): Promise<unknown> => {
    const url = String(input);
    if (url.endsWith('manifest.json'))
      return { ok: true, json: async () => openedCraftManifest };

    const body = bodyOfUrl(url);
    const status = options.fail?.[body];
    if (status === 0) throw new TypeError('Failed to fetch');
    if (status !== undefined) {
      log.push({ body, range: null, bytes: 0, status });
      return { ok: false, status };
    }

    const file = fileOf(body);
    const header = (init?.headers as Record<string, string> | undefined)?.[
      'Range'
    ];
    if (!header || options.ignoreRanges) {
      log.push({
        body,
        range: header ?? null,
        bytes: file.byteLength,
        status: 200,
      });
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        arrayBuffer: async () => slice(file, 0, file.byteLength - 1),
      };
    }

    const match = /^bytes=(\d+)-(\d+)$/.exec(header);
    if (!match) throw new Error(`plage illisible : ${header}`);
    const start = Number(match[1]);
    const end = Math.min(Number(match[2]), file.byteLength - 1);
    const total = options.lieAboutTotal ? file.byteLength - 1 : file.byteLength;
    log.push({ body, range: header, bytes: end - start + 1, status: 206 });
    return {
      ok: true,
      status: 206,
      headers: {
        get: (name: string) =>
          name.toLowerCase() === 'content-range'
            ? `bytes ${start}-${end}/${total}`
            : null,
      },
      arrayBuffer: async () => slice(file, start, end),
    };
  };
  return server as unknown as typeof fetch;
}

function slice(file: Buffer, start: number, end: number): ArrayBuffer {
  const view = file.subarray(start, end + 1);
  return view.buffer.slice(
    view.byteOffset,
    view.byteOffset + view.byteLength
  ) as ArrayBuffer;
}

export function stubBrowser(fetchImpl: typeof fetch): void {
  vi.stubGlobal('window', {
    location: { href: 'https://example.test/', origin: 'https://example.test' },
  });
  vi.stubGlobal('fetch', fetchImpl);
}

/** L'excentricité des planètes géantes (éléments moyens J2000 de JPL), pour l'équation annuelle ci-dessous. */
const PLANET_ECCENTRICITY: Record<string, number> = {
  jupiter: 0.0484,
  saturn: 0.0539,
  uranus: 0.0473,
  neptune: 0.0086,
};

/**
 * CE QUE LE SOLEIL FAIT BALANCER UNE LUNE autour de son ellipse, en radians (2026-12-29, les 101 lunes lointaines).
 *
 * Les trois termes classiques de la théorie de la Lune, m étant le rapport de sa période à celle de sa planète : l'évection
 * (15/4 m e), la variation (11/8 m²) et l'équation annuelle (3 m e′). Négligeable pour une lune proche (Titan : m = 0,0015),
 * jusqu'à 0,48 rad pour Neso. Mesuré sur les 104 lunes de plus de cent jours, l'écart à l'ellipse reste sous DEUX fois cette
 * amplitude, une fois l'avance en temps multipliée par la vitesse angulaire du moment (près du péricentre elle se lit en grand).
 */
export function solarSwing(
  parent: string,
  periodDays: number,
  parentPeriodDays: number,
  eccentricity: number
): number {
  const m = periodDays / parentPeriodDays;
  return (
    (15 / 4) * m * eccentricity +
    (11 / 8) * m * m +
    3 * m * (PLANET_ECCENTRICITY[parent] ?? 0)
  );
}
