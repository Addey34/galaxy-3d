/**
 * FAÇADE D'EXÉCUTION des jeux de hauteurs (lot 9, phase 9D).
 *
 * Même rôle que `config/surfaceTilesets.ts` pour l'imagerie : le registre est de la DONNÉE
 * (`src/registry/products/heightfields/*.json`), ce module est ce que l'application en lit, et
 * il n'est chargé qu'à l'approche d'une surface.
 *
 * La fiche ne porte que l'identité et les droits. Tout ce qui se MESURE — quantum, offset,
 * rayon de référence du modèle, couverture, altitudes extrêmes, répertoire haché — vit dans le
 * manifeste écrit par `pnpm surface:tiles` et chargé ici, une fois, à l'approche. C'est la même
 * séparation que pour les éphémérides : la fiche déclare, le manifeste mesure.
 *
 * Le manifeste est VALIDÉ à la lecture, champ par champ. Ce n'est pas de la méfiance envers nos
 * propres octets : `firebase.json` réécrit toute adresse inconnue vers `/index.html`, donc un
 * fichier absent revient en HTTP 200 avec une page HTML, et un cache de service worker périmé
 * peut rendre une forme d'hier.
 */
import { loadDeadline, withDeadline } from '@/core/loadDeadline';
import type { HeightfieldSetProduct } from '@/registry/schema/product';
import type { AcquiredBasis } from '@/core/imageryProvenance';
import type { HeightCoverageEntry } from '@/core/heightPyramid';
import type { TimeInterval } from '@/core/temporal';
import type { TileMatrixShape } from '@/core/tilePyramid';
import { sameGrid } from '@/core/heightPyramid';
import { decodeCoverageMask } from '@/core/heightCoverageMask';

const asHeightfield = (record: unknown): HeightfieldSetProduct =>
  record as HeightfieldSetProduct;

const FICHES = Object.values(
  import.meta.glob('../registry/products/heightfields/*.json', {
    eager: true,
    import: 'default',
  })
).map(asHeightfield);

/** Ce que le moteur et le bandeau lisent d'un jeu de hauteurs. */
export interface SurfaceHeightSet {
  id: string;
  body: string;
  title: string;
  mission: string;
  instrument: string;
  /** Chemin publié du manifeste, relatif à la racine du site. */
  manifestPath: string;
  /** Intervalle d'acquisition déclaré par l'étiquette de la source. */
  acquired: TimeInterval;
  /** Nature de l'intervalle, si la fiche la déclare (`acquired.basis`). */
  acquiredBasis?: AcquiredBasis;
  /** Crédit à afficher, tiré des `providers[]` STAC de la fiche. */
  credit: string;
}

/** Le manifeste écrit par le cuiseur, tel que l'exécution l'emploie. */
export interface HeightManifest {
  /** Répertoire publié des tuiles, haché par le contenu. */
  directory: string;
  /**
   * Origine qui SERT les tuiles, vide pour le site lui-même (lot 48). Le relief de la Terre pèse
   * des centaines de mégaoctets et vit sur le service de données de la VM, pas sur Firebase dont
   * le quota de stockage a déjà cassé un déploiement : le manifeste reste sur le site (il est
   * petit, et les gardes le lisent dans le dépôt), les tuiles non.
   */
  tileOrigin: string;
  /**
   * La grille de la pyramide, écrite par le cuiseur : celle de l'imagerie du corps, puisqu'une
   * tuile d'imagerie désigne sa tuile de hauteurs par son seul indice (`core/heightPyramid.ts`).
   */
  matrix: TileMatrixShape;
  /** Échantillons par côté d'une tuile (registre grille). */
  samples: number;
  quantumMetres: number;
  offsetMetres: number;
  /** Rayon de la sphère de référence du modèle d'élévation, en kilomètres. */
  datumRadiusKm: number;
  coverage: HeightCoverageEntry[];
  /** Altitudes extrêmes MESURÉES sur les tuiles cuites, en mètres. */
  minElevationMetres: number;
  maxElevationMetres: number;
  /** Niveau du socle global. */
  baseLevel: number;
  /**
   * Facteur qui met l'enveloppe du globe RENDU (sphère ou ellipsoïde, `config/bodyFigure`) sous
   * le relief partout : le plus petit rapport, sur tous les échantillons cuits, entre le rayon
   * mesuré et celui du globe dans la même direction (ligne 45.3). Calculé par le cuiseur.
   */
  figureFloorRatio: number;
  /** La figure que le cuiseur a supposée, confrontée à l'application par un test. */
  figure: {
    source: string;
    renderRadiusKm: number;
    radiiKm: readonly [number, number, number] | null;
  };
  /** Ellipsoïde de référence propre au produit (Encelade : triaxial), `null` quand il n'en déclare pas. */
  elevationReference?: {
    kind: string;
    radiiKm: readonly [number, number, number];
    /** Altitudes rattachées à aucun niveau global : chaque aire est posée sur sa propre médiane (Europe). */
    relative?: boolean;
  } | null;
  /** Ondulation du géoïde que le cuiseur a ajoutée aux hauteurs (la Terre), `null` ailleurs. */
  geoid?: { minimumMetres: number; maximumMetres: number } | null;
}

function toSet(fiche: HeightfieldSetProduct): SurfaceHeightSet {
  const [from, to] = fiche.acquired.interval[0]!;
  return {
    id: fiche.id,
    body: fiche.body,
    title: fiche.title,
    mission: fiche.mission,
    instrument: fiche.instrument,
    manifestPath: fiche.manifest,
    acquired: { from: Date.parse(from!), to: Date.parse(to!) },
    ...(fiche.acquired.basis ? { acquiredBasis: fiche.acquired.basis } : {}),
    credit: fiche.providers.map((provider) => provider.name).join(' · '),
  };
}

/**
 * Les jeux de hauteurs déclarés, par nom de corps du catalogue. Un corps servi sur deux grilles
 * d'imagerie en a un par grille (la Terre, lot 48 : GIBS et EOX), parce qu'une tuile d'imagerie ne
 * désigne sa tuile de hauteurs que par son indice. Le jeu employé se choisit par la grille du
 * MANIFESTE (`heightsForGrid`), jamais par l'ordre des fiches.
 */
export const SURFACE_HEIGHT_SETS: ReadonlyMap<
  string,
  readonly SurfaceHeightSet[]
> = (() => {
  const byBody = new Map<string, SurfaceHeightSet[]>();
  for (const fiche of FICHES) {
    const list = byBody.get(fiche.body) ?? [];
    list.push(toSet(fiche));
    byBody.set(fiche.body, list);
  }
  return byBody;
})();

/** Un jeu de hauteurs et son manifeste lu, prêts pour le moteur. */
export interface LoadedHeights {
  set: SurfaceHeightSet;
  manifest: HeightManifest;
}

/**
 * Lit les manifestes de TOUS les jeux d'un corps. Un manifeste illisible est écarté et dit : ses
 * carreaux restent plats, ce qui est une dégradation honnête, jamais une attente.
 */
export async function loadBodyHeights(
  body: string,
  warn: (message: string) => void,
  // Sous échéance : le moteur n'attache rien avant cette lecture, un manifeste muet retenait toute l'imagerie.
  fetchJson: (path: string) => Promise<unknown> = (path) =>
    withDeadline(
      new AbortController().signal,
      loadDeadline(0),
      async (signal, onHeaders) => {
        const response = await fetch(path, { credentials: 'omit', signal });
        onHeaders();
        if (!response.ok) throw new Error(`manifeste ${response.status}`);
        return response.json() as Promise<unknown>;
      }
    )
): Promise<LoadedHeights[]> {
  const loaded = await Promise.all(
    (SURFACE_HEIGHT_SETS.get(body) ?? []).map(async (set) => {
      try {
        return {
          set,
          manifest: parseHeightManifest(
            await fetchJson(`/${set.manifestPath}`)
          ),
        };
      } catch (error) {
        warn(`[Surface] relief ${set.id} indisponible : ${String(error)}`);
        return null;
      }
    })
  );
  return loaded.filter((entry): entry is LoadedHeights => entry !== null);
}

/** Le relief cuit sur la grille de cette imagerie, ou `null` : aucun relief d'une autre grille. */
export function heightsForGrid(
  loaded: readonly LoadedHeights[],
  matrix: TileMatrixShape
): LoadedHeights | null {
  return (
    loaded.find((entry) => sameGrid(entry.manifest.matrix, matrix)) ?? null
  );
}

/** Adresse publiée d'une tuile de hauteurs. */
export function heightTilePath(
  manifest: HeightManifest,
  index: { level: number; row: number; column: number }
): string {
  return `${manifest.tileOrigin}/${manifest.directory}/${index.level}/${index.row}/${index.column}.hgt`;
}

interface RawManifest {
  directory?: unknown;
  tileOrigin?: unknown;
  matrix?: {
    columnsAtLevelZero?: unknown;
    rowsAtLevelZero?: unknown;
    tileSizePx?: unknown;
    referenceLevel?: unknown;
  };
  format?: { samples?: unknown };
  quantumMetres?: unknown;
  offsetMetres?: unknown;
  datumRadiusKm?: unknown;
  baseLevel?: unknown;
  coverage?: unknown;
  elevationMetres?: { minimum?: unknown; maximum?: unknown };
  figureFloorRatio?: unknown;
  figure?: { source?: unknown; renderRadiusKm?: unknown; radiiKm?: unknown };
  elevationReference?: {
    kind?: unknown;
    radiiKm?: unknown;
    relative?: unknown;
  };
  geoid?: { minimumMetres?: unknown; maximumMetres?: unknown };
}

/**
 * Lit et vérifie un manifeste. Tout champ absent ou aberrant fait ÉCHOUER la lecture : sans
 * hauteurs l'application garde ses carreaux plats, ce qui est une dégradation honnête, alors
 * qu'un manifeste à moitié lu placerait du relief faux.
 */
export function parseHeightManifest(raw: unknown): HeightManifest {
  const data = (raw ?? {}) as RawManifest;
  const number = (value: unknown, name: string, minimum: number): number => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum)
      throw new Error(
        `manifeste de hauteurs : ${name} invalide (${String(value)})`
      );
    return value;
  };
  const directory = data.directory;
  if (typeof directory !== 'string' || !directory.startsWith('assets/'))
    throw new Error(
      `manifeste de hauteurs : répertoire invalide (${String(directory)})`
    );
  if (!Array.isArray(data.coverage) || data.coverage.length === 0)
    throw new Error('manifeste de hauteurs : couverture vide');
  // Une origine absente est le site lui-même ; une origine présente est une adresse https NUE,
  // sans chemin : le répertoire s'écrit à sa suite, exactement comme sur le site.
  const tileOrigin = data.tileOrigin ?? '';
  if (
    typeof tileOrigin !== 'string' ||
    (tileOrigin !== '' && !/^https:\/\/[a-z0-9.-]+$/.test(tileOrigin))
  )
    throw new Error(
      `manifeste de hauteurs : origine des tuiles invalide (${String(tileOrigin)})`
    );
  const integer = (value: unknown, name: string, minimum: number): number => {
    const found = number(value, name, minimum);
    if (!Number.isInteger(found))
      throw new Error(`manifeste de hauteurs : ${name} non entier (${found})`);
    return found;
  };
  const matrix: TileMatrixShape = {
    columnsAtLevelZero: integer(
      data.matrix?.columnsAtLevelZero,
      'colonnes de la grille',
      1
    ),
    rowsAtLevelZero: integer(
      data.matrix?.rowsAtLevelZero,
      'lignes de la grille',
      1
    ),
    tileSizePx: integer(data.matrix?.tileSizePx, 'taille de tuile', 1),
    referenceLevel: integer(
      data.matrix?.referenceLevel,
      'niveau de référence de la grille',
      0
    ),
  };

  const coverage: HeightCoverageEntry[] = data.coverage.map((entry, rank) => {
    const record = entry as {
      level?: unknown;
      levels?: unknown;
      global?: unknown;
      bounds?: unknown;
      sourcePixelsPerDegree?: unknown;
      filled?: { fraction?: unknown };
      measurement?: {
        measuredFraction?: unknown;
        edgeFraction?: unknown;
        noneFraction?: unknown;
        transitionKm?: unknown;
        mask?: unknown;
      };
    };
    const levels = Array.isArray(record.levels)
      ? (record.levels as unknown[]).map((level) =>
          number(level, `couverture ${rank} : niveau`, 0)
        )
      : [number(record.level, `couverture ${rank} : niveau`, 0)];
    // Finesse de la SOURCE, déclarée par le cuiseur : la mesure native que la grille servie peut sur-échantillonner.
    const native =
      typeof record.sourcePixelsPerDegree === 'number' &&
      record.sourcePixelsPerDegree > 0
        ? { sourcePixelsPerDegree: record.sourcePixelsPerDegree }
        : {};
    const fraction = record.filled?.fraction;
    const filled =
      typeof fraction === 'number' && fraction > 0 && fraction < 1
        ? { filledFraction: fraction }
        : {};
    // Une couverture partielle (Pluton, Charon) : parts et masque, ou la lecture échoue.
    const measured = record.measurement;
    const measurement = measured
      ? {
          measurement: {
            measuredFraction: fractionOf(
              measured.measuredFraction,
              `couverture ${rank} : part mesurée`
            ),
            edgeFraction: fractionOf(
              measured.edgeFraction,
              `couverture ${rank} : part de transition`
            ),
            noneFraction: fractionOf(
              measured.noneFraction,
              `couverture ${rank} : part sans mesure`
            ),
            transitionKm: number(
              measured.transitionKm,
              `couverture ${rank} : largeur de transition`,
              0
            ),
            mask: decodeCoverageMask(measured.mask),
          },
        }
      : {};
    if (record.global === true)
      return { levels, ...native, ...filled, ...measurement };
    const bounds = record.bounds as
      | { west?: unknown; east?: unknown; south?: unknown; north?: unknown }
      | undefined;
    if (!bounds)
      throw new Error(
        `manifeste de hauteurs : couverture ${rank} sans emprise et non globale`
      );
    const area = (
      entry as {
        area?: {
          name?: unknown;
          centre?: { latitudeDeg?: unknown; longitudeDeg?: unknown };
          diameterKm?: unknown;
        };
      }
    ).area;
    const name = area?.name;
    const disk =
      typeof area?.centre?.latitudeDeg === 'number' &&
      typeof area.centre.longitudeDeg === 'number' &&
      typeof area.diameterKm === 'number' &&
      area.diameterKm > 0
        ? {
            areaDisk: {
              latitudeDeg: area.centre.latitudeDeg,
              longitudeDeg: area.centre.longitudeDeg,
              radiusKm: area.diameterKm / 2,
            },
          }
        : {};
    return {
      levels,
      ...native,
      ...(typeof name === 'string' ? { areaName: name, ...disk } : {}),
      bounds: {
        west: number(bounds.west, `couverture ${rank} : ouest`, -180),
        east: number(bounds.east, `couverture ${rank} : est`, -180),
        south: number(bounds.south, `couverture ${rank} : sud`, -90),
        north: number(bounds.north, `couverture ${rank} : nord`, -90),
      },
    };
  });

  // Les trois parts de la couverture d'un relief partiel font un : un manifeste qui ne les ferme pas ment.
  for (const entry of coverage) {
    const m = entry.measurement;
    if (
      m &&
      Math.abs(m.measuredFraction + m.edgeFraction + m.noneFraction - 1) > 2e-3
    )
      throw new Error(
        'manifeste de hauteurs : les parts de couverture ne font pas un'
      );
  }
  const samples = number(data.format?.samples, 'échantillons', 2);
  const elevation = data.elevationMetres ?? {};
  return {
    directory,
    tileOrigin,
    matrix,
    samples,
    quantumMetres: number(data.quantumMetres, 'quantum', Number.MIN_VALUE),
    offsetMetres:
      typeof data.offsetMetres === 'number' &&
      Number.isFinite(data.offsetMetres)
        ? data.offsetMetres
        : 0,
    datumRadiusKm: number(data.datumRadiusKm, 'rayon de référence', 1),
    coverage,
    minElevationMetres: number(elevation.minimum, 'altitude minimale', -1e6),
    maxElevationMetres: number(elevation.maximum, 'altitude maximale', -1e6),
    baseLevel: number(data.baseLevel, 'niveau du socle', 0),
    figureFloorRatio: floorRatio(data.figureFloorRatio),
    figure: {
      source: String(data.figure?.source ?? ''),
      renderRadiusKm: number(
        data.figure?.renderRadiusKm,
        'rayon du globe rendu',
        Number.MIN_VALUE
      ),
      radiiKm: Array.isArray(data.figure?.radiiKm)
        ? ((data.figure.radiiKm as unknown[]).map((r) =>
            number(r, 'demi-axe', Number.MIN_VALUE)
          ) as unknown as [number, number, number])
        : null,
    },
    elevationReference:
      Array.isArray(data.elevationReference?.radiiKm) &&
      data.elevationReference.radiiKm.length === 3
        ? {
            kind: String(data.elevationReference.kind ?? ''),
            radiiKm: (data.elevationReference.radiiKm as unknown[]).map((r) =>
              number(r, 'demi-axe de référence', Number.MIN_VALUE)
            ) as unknown as [number, number, number],
            ...(data.elevationReference.relative === true
              ? { relative: true }
              : {}),
          }
        : null,
    geoid:
      typeof data.geoid?.minimumMetres === 'number' &&
      typeof data.geoid.maximumMetres === 'number'
        ? {
            minimumMetres: data.geoid.minimumMetres,
            maximumMetres: data.geoid.maximumMetres,
          }
        : null,
  };
}

/** Une part (0 à 1), pour la couverture d'un relief partiel. */
function fractionOf(value: unknown, name: string): number {
  if (typeof value !== 'number' || !(value >= 0 && value <= 1))
    throw new Error(
      `manifeste de hauteurs : ${name} invalide (${String(value)})`
    );
  return value;
}

/** Le plancher doit être un facteur dans ]0, 1] : au-delà, l'enveloppe passerait AU-DESSUS du relief. */
function floorRatio(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value <= 0 ||
    value > 1
  )
    throw new Error(
      `manifeste de hauteurs : plancher de l'enveloppe invalide (${String(value)})`
    );
  return value;
}
