import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { bodyDynamics } from '@/config/gravity';
import { flattenBodies } from '@/config/catalog';
import {
  HorizonsEphemerisService,
  withPublishedDynamics,
  type HorizonsBodyManifest,
} from './HorizonsEphemerisService';
import {
  EPHEMERIDES_DIR,
  openedCraftManifest as horizonsManifest,
  horizonsServiceFromDisk,
  type HorizonsManifestEntry,
} from './horizonsTestFixture';
import {
  alignedOffset,
  BYTES_PER_SAMPLE,
  byteRangeForIndices,
  composeWindow,
  covers,
  coveringIndex,
  fileByteLength,
  interpretRangeResponse,
  mergeWindows,
  missingSlice,
  parseContentRange,
  planBodyWindow,
  rangeHeader,
  samplePositionForDate,
  windowContains,
  windowInCompanionGrid,
  WINDOW_MARGIN_SAMPLES,
  type SampleGrid,
  type SampleWindow,
} from './ephemerisWindow';
import { jdTdbFromDate } from './timeScale';

const MS_PER_DAY = 86_400_000;
const SCENE_DATE = new Date('2026-09-23T00:00:00Z');

/**
 * Instant dont le jour julien TDB vaut exactement `jd`. L'inverse naïve (origine Unix) se
 * tromperait de ΔT, environ 69 s, et c'est précisément l'écart que ce fichier doit interdire
 * entre le planificateur et le lecteur : un test qui l'ignore ne mesure pas la bonne chose.
 */
const at = (jd: number): Date => {
  let ms = (jd - 2440587.5) * MS_PER_DAY;
  for (let i = 0; i < 4; i++)
    ms -= (jdTdbFromDate(new Date(ms)) - jd) * MS_PER_DAY;
  return new Date(ms);
};

const gridOf = (name: string): SampleGrid => {
  const entry = horizonsManifest.bodies[name];
  return {
    startJdTdb: entry.startJdTdb,
    stepDays: entry.stepDays,
    sampleCount: entry.sampleCount,
  };
};

const periodOf = (name: string): number | undefined =>
  flattenBodies(CELESTIAL_CONFIG).get(name)?.realData?.orbitPeriodDays;

/** Un corps chargé sur la seule tranche d'octets de sa fenêtre. */
function loadWindow(name: string, window: SampleWindow): unknown {
  const entry = horizonsManifest.bodies[name];
  const file = readFileSync(EPHEMERIDES_DIR + entry.file);
  const slice = file.subarray(window.byteStart, window.byteEnd + 1);
  const samples = new Float64Array(
    slice.buffer.slice(slice.byteOffset, slice.byteOffset + slice.byteLength)
  );
  const manifest: HorizonsManifestEntry = {
    ...entry,
    startJdTdb: entry.startJdTdb + window.firstIndex * entry.stepDays,
    sampleCount: window.lastIndex - window.firstIndex + 1,
  };
  const dynamics = DYNAMICS[name];
  return { manifest, samples, ...(dynamics ? { dynamics } : {}) };
}

/** Les dynamiques comme le chargement réseau les voit : masses, puis ballant PUBLIÉ. */
const DYNAMICS = withPublishedDynamics(
  bodyDynamics(CELESTIAL_CONFIG),
  Object.entries(horizonsManifest.bodies) as [string, HorizonsBodyManifest][]
);

/**
 * Le service, construit sur la seule FENÊTRE d'un corps : c'est ce que fera la phase 17C.
 * La grille est décalée sur le premier échantillon de la fenêtre, exactement comme un fichier
 * qui commencerait là.
 *
 * Le COMPAGNON du ballant est chargé sur le MÊME intervalle d'index, et ce n'est pas un détail
 * d'implémentation du test : `_withoutReflex` retire le ballant état par état et exige une
 * grille identique. Sans le compagnon, Pluton et ses quatre petites lunes gardent leur ballant
 * et se placent ailleurs (piège 7 du plan, trouvé ici par un test rouge).
 */
function windowedService(
  name: string,
  window: SampleWindow
): HorizonsEphemerisService {
  const loaded = new Map<string, unknown>([[name, loadWindow(name, window)]]);
  const companion = DYNAMICS[name]?.reflex?.companion;
  if (companion && horizonsManifest.bodies[companion]) {
    // Le même intervalle de TEMPS, traduit dans la grille du compagnon : identique pour Pluton
    // et Charon, décalé de 9 132 échantillons pour Patrocle et Menoetius (2026-10-05).
    const offset = alignedOffset(gridOf(name), gridOf(companion));
    const companionWindow =
      offset === null
        ? null
        : windowInCompanionGrid(window, offset, gridOf(companion));
    if (companionWindow)
      loaded.set(companion, loadWindow(companion, companionWindow));
  }
  // Les SEGMENTS de ce corps (ligne 45.10 : Juno autour de Jupiter couvre la date de la scène)
  // et leur planète, sur la MÊME date : le service complet les compose, la fenêtre aussi.
  for (const [segment, entry] of Object.entries(horizonsManifest.bodies)) {
    if ((entry as { segmentOf?: string }).segmentOf !== name) continue;
    const segmentWindow = planBodyWindow(gridOf(segment), { date: SCENE_DATE });
    // La Lune n'a pas de fichier : c'est celui de la Terre qui la porte (`core/moonCentre.ts`).
    const center = entry.center === 'moon' ? 'earth' : entry.center!;
    const centerWindow = planBodyWindow(gridOf(center), { date: SCENE_DATE });
    if (!segmentWindow || !centerWindow) continue;
    loaded.set(segment, loadWindow(segment, segmentWindow));
    loaded.set(center, loadWindow(center, centerWindow));
  }
  type Ctor = new (bodies: Map<string, unknown>) => HorizonsEphemerisService;
  return new (HorizonsEphemerisService as unknown as Ctor)(loaded);
}

describe('adressage d’une fenêtre d’éphéméride', () => {
  it('traduit une suite d’index en plage d’octets, bornes incluses comme Range les veut', () => {
    expect(byteRangeForIndices(0, 0)).toEqual({
      byteStart: 0,
      byteEnd: 47,
      byteLength: 48,
    });
    expect(byteRangeForIndices(10, 11)).toEqual({
      byteStart: 480,
      byteEnd: 575,
      byteLength: 96,
    });
    expect(BYTES_PER_SAMPLE).toBe(48);
  });

  it('la plage désigne bien ces octets-là DANS le fichier livré', () => {
    // Confrontation aux octets réels : l'arithmétique d'index ne prouve rien toute seule.
    const entry = horizonsManifest.bodies.mercury;
    const file = readFileSync(EPHEMERIDES_DIR + entry.file);
    const full = new Float64Array(
      file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
    );
    const { byteStart, byteEnd } = byteRangeForIndices(100, 103);
    const slice = file.subarray(byteStart, byteEnd + 1);
    const windowed = new Float64Array(
      slice.buffer.slice(slice.byteOffset, slice.byteOffset + slice.byteLength)
    );
    expect(windowed.length).toBe(4 * 6);
    expect([...windowed]).toEqual([...full.subarray(100 * 6, 104 * 6)]);
  });

  it('déclare la taille du fichier que le manifeste décrit', () => {
    for (const [name, entry] of Object.entries(horizonsManifest.bodies)) {
      const bytes = fileByteLength(gridOf(name));
      expect(bytes).toBe(entry.sampleCount * 48);
      expect(readFileSync(EPHEMERIDES_DIR + entry.file).byteLength).toBe(bytes);
    }
  });

  it('écrit un en-tête Range à UN seul intervalle', () => {
    const grid = gridOf('mercury');
    const window = planBodyWindow(grid, { date: SCENE_DATE })!;
    expect(rangeHeader(window)).toBe(
      `bytes=${window.byteStart}-${window.byteEnd}`
    );
    expect(rangeHeader(window)).not.toContain(',');
  });
});

describe('quel échantillon encadre la date', () => {
  it('suit la MÊME règle que le lecteur : le dernier échantillon n’encadre rien', () => {
    const grid: SampleGrid = { startJdTdb: 1000, stepDays: 4, sampleCount: 10 };
    expect(coveringIndex(grid, at(999))).toBeNull();
    expect(coveringIndex(grid, at(1000))).toBe(0);
    expect(coveringIndex(grid, at(1003.9))).toBe(0);
    // Un epsilon après la frontière : exactement dessus, le flottant peut tomber d'un côté
    // comme de l'autre, et ce test ne porte pas sur l'arrondi. 1e-6 jour vaut 86 ms, donc
    // représentable par `Date` — 1e-9 jour (86 microsecondes) ne l'était pas et s'arrondissait.
    expect(coveringIndex(grid, at(1004 + 1e-6))).toBe(1);
    // Dernier échantillon = index 9 : il n'a pas de suivant, donc il n'encadre rien.
    expect(coveringIndex(grid, at(1000 + 8 * 4))).toBe(8);
    expect(coveringIndex(grid, at(1000 + 9 * 4))).toBeNull();
    // La tolérance est celle de `Date` : une milliseconde vaut 2,9e-9 pas sur un pas de
    // 4 jours, donc l'inverse de l'échelle de temps ne peut pas faire mieux.
    expect(samplePositionForDate(grid, at(1002))).toBeCloseTo(0.5, 8);
  });

  it('convertit la date par l’échelle de temps du projet, pas depuis l’heure UTC', () => {
    // Défaut trouvé en relisant ce module : la grille est en jours juliens TDB, et une
    // conversion naïve se trompe de ΔT (environ 69 s). PILE sur une frontière d'échantillon,
    // cet écart change l'index, donc le planificateur demanderait un autre échantillon que
    // celui que le lecteur emploie.
    const grid = gridOf('mercury');
    // Un epsilon après la frontière (1e-6 jour, 0,086 s) : très en dessous de ΔT, donc la
    // conversion naïve reste du mauvais côté, mais loin de l'ambiguïté du flottant.
    const boundary = grid.startJdTdb + 1000 * grid.stepDays + 1e-6;
    const date = at(boundary);
    expect(samplePositionForDate(grid, date)).toBeCloseTo(1000, 6);
    expect(coveringIndex(grid, date)).toBe(1000);
    // Le même instant lu par une conversion naïve tombe AVANT la frontière.
    const naive =
      (date.getTime() / MS_PER_DAY + 2440587.5 - grid.startJdTdb) /
      grid.stepDays;
    expect(Math.floor(naive)).toBe(999);
  });

  it('accorde « le service répond » et « le planificateur demande », corps par corps', () => {
    // Si ces deux règles divergeaient, on demanderait des octets pour rien, ou on n'en
    // demanderait pas alors que le corps est plaçable.
    const service = horizonsServiceFromDisk();
    for (const name of Object.keys(horizonsManifest.bodies)) {
      const answers = service.getHeliocentricAU(name, SCENE_DATE) !== null;
      expect(covers(gridOf(name), SCENE_DATE), name).toBe(answers);
    }
  });
});

describe('le plan d’un corps', () => {
  it('ne demande RIEN quand la couverture ne contient pas la date', () => {
    // Cassini s'arrête en 2017 : au 2026-09-23 elle n'a aucun octet à demander.
    expect(planBodyWindow(gridOf('cassini'), { date: SCENE_DATE })).toBeNull();
    // Et jamais une longueur négative, qui est le défaut commis en écrivant le plan.
    for (const name of Object.keys(horizonsManifest.bodies)) {
      const w = planBodyWindow(gridOf(name), { date: SCENE_DATE });
      if (w) expect(w.byteLength).toBeGreaterThan(0);
    }
  });

  it('inclut TOUJOURS l’échantillon suivant, que le lecteur exige', () => {
    const grid = gridOf('mercury');
    const index = coveringIndex(grid, SCENE_DATE)!;
    // Même sans aucune marge : le « + 1 » n'est pas une marge, il est obligatoire.
    const bare = planBodyWindow(grid, { date: SCENE_DATE }, 0)!;
    expect(bare.firstIndex).toBe(index);
    expect(bare.lastIndex).toBe(index + 1);
    expect(bare.byteLength).toBe(96);
  });

  it('ajoute la marge déclarée de chaque côté', () => {
    const grid = gridOf('mercury');
    const index = coveringIndex(grid, SCENE_DATE)!;
    const w = planBodyWindow(grid, { date: SCENE_DATE })!;
    expect(WINDOW_MARGIN_SAMPLES).toBe(2);
    expect(w.firstIndex).toBe(index - 2);
    expect(w.lastIndex).toBe(index + 3);
  });

  it('borne la fenêtre au fichier, sans jamais sortir', () => {
    const grid: SampleGrid = { startJdTdb: 1000, stepDays: 4, sampleCount: 10 };
    const first = planBodyWindow(grid, { date: at(1000) })!;
    expect(first.firstIndex).toBe(0);
    const last = planBodyWindow(grid, { date: at(1000 + 8 * 4) })!;
    expect(last.lastIndex).toBe(9);
  });

  it('élargit à la période ENTIÈRE quand la ligne d’orbite est tracée', () => {
    const grid = gridOf('uranus');
    const period = periodOf('uranus')!;
    const position = planBodyWindow(grid, { date: SCENE_DATE })!;
    const line = planBodyWindow(grid, {
      date: SCENE_DATE,
      orbitPeriodDays: period,
    })!;
    expect(line.byteLength).toBeGreaterThan(position.byteLength);
    // La ligne sonde les deux extrémités : la fenêtre doit couvrir les deux, sinon
    // `needsElementsOnly` bascule TOUTE la courbe sur les éléments, sans erreur.
    for (const sign of [-1, 1]) {
      const end = new Date(
        SCENE_DATE.getTime() + (sign * period * MS_PER_DAY) / 2
      );
      const index = coveringIndex(grid, end)!;
      expect(index).toBeGreaterThanOrEqual(line.firstIndex);
      expect(index + 1).toBeLessThanOrEqual(line.lastIndex);
    }
  });

  it('couvre la période ENTIÈRE des huit planètes, les seules dont l’orbite est tracée', () => {
    // Elles n'ont AUCUN élément képlérien (vérifié : aucune fiche d'entité n'en déclare), donc
    // `needsElementsOnly` sort immédiatement et la ligne est échantillonnée par `resolve`, qui
    // retombe sur astronomy-engine point par point. Une fenêtre trop courte n'y bascule donc
    // pas toute la courbe sur une conique : elle ÉPISSE deux sources le long du tracé, en
    // silence. Uranus en donne l'ordre de grandeur : 111 196 km entre les deux avant son
    // binaire (lot 12).
    const bodies = flattenBodies(CELESTIAL_CONFIG);
    let widened = 0;
    for (const [name, cfg] of bodies) {
      if (cfg.kind !== 'planet' || !horizonsManifest.bodies[name]) continue;
      expect(cfg.orbitalElements, `${name} a des éléments`).toBeUndefined();
      const grid = gridOf(name);
      const period = cfg.realData?.orbitPeriodDays;
      expect(period, name).toBeDefined();
      const window = planBodyWindow(grid, {
        date: SCENE_DATE,
        orbitPeriodDays: period,
      })!;
      const lo = coveringIndex(
        grid,
        new Date(SCENE_DATE.getTime() - (period! * MS_PER_DAY) / 2)
      );
      const hi = coveringIndex(
        grid,
        new Date(SCENE_DATE.getTime() + (period! * MS_PER_DAY) / 2)
      );
      if (lo === null || hi === null) continue; // Neptune : hors couverture, cf. test suivant.
      widened++;
      expect(window.firstIndex, name).toBeLessThanOrEqual(lo);
      expect(window.lastIndex, name).toBeGreaterThanOrEqual(hi + 1);
    }
    // Sept des huit : Neptune est la seule dont la demi-période sort de la couverture.
    expect(widened).toBe(7);
  });

  it('n’élargit PAS quand la période ne tient pas dans la couverture', () => {
    // Neptune : sa demi-période atteint 2108, au-delà du fichier. La ligne repart donc de
    // toute façon de sa conique, et demander ces octets serait les payer pour rien.
    const grid = gridOf('neptune');
    const period = periodOf('neptune')!;
    const position = planBodyWindow(grid, { date: SCENE_DATE })!;
    const line = planBodyWindow(grid, {
      date: SCENE_DATE,
      orbitPeriodDays: period,
    })!;
    expect(line).toEqual(position);
  });

  it('réunit et compare deux fenêtres de la même grille', () => {
    const grid = gridOf('mercury');
    const a = planBodyWindow(grid, { date: SCENE_DATE })!;
    const b = planBodyWindow(grid, {
      date: new Date(SCENE_DATE.getTime() + 40 * MS_PER_DAY),
    })!;
    const merged = mergeWindows(a, b);
    expect(windowContains(merged, a)).toBe(true);
    expect(windowContains(merged, b)).toBe(true);
    expect(windowContains(a, b)).toBe(false);
    expect(merged.byteLength).toBe(
      (merged.lastIndex - merged.firstIndex + 1) * 48
    );
  });
});

describe('l’avance de lecture élargit la fenêtre (lot 17C)', () => {
  it('va chercher les octets DEVANT l’horloge, et derrière quand elle recule', () => {
    const grid = gridOf('mercury');
    const here = planBodyWindow(grid, { date: SCENE_DATE })!;
    const ahead = planBodyWindow(grid, { date: SCENE_DATE, leadDays: 60 })!;
    const behind = planBodyWindow(grid, { date: SCENE_DATE, leadDays: -60 })!;

    expect(ahead.firstIndex).toBe(here.firstIndex);
    expect(ahead.lastIndex).toBeGreaterThan(here.lastIndex);
    expect(behind.lastIndex).toBe(here.lastIndex);
    expect(behind.firstIndex).toBeLessThan(here.firstIndex);
    // L'élargissement vaut l'avance divisée par le pas du fichier, lu au manifeste et non
    // tapé ici : un pas qui changerait à la prochaine génération ne doit pas rendre cette
    // garde fausse sans que personne ne le voie.
    const steps = 60 / grid.stepDays;
    expect(ahead.lastIndex - here.lastIndex).toBeGreaterThanOrEqual(
      Math.floor(steps) - 1
    );
    expect(ahead.lastIndex - here.lastIndex).toBeLessThanOrEqual(
      Math.ceil(steps) + 1
    );
  });

  it('s’arrête au bout du fichier au lieu de refuser d’élargir', () => {
    // Contrairement à la période d'orbite, qui est tout ou rien : au bout de la couverture le
    // corps cesse de répondre de toute façon, et garder deux échantillons juste là où
    // l'horloge va le plus vite serait le pire endroit pour le faire.
    const grid = gridOf('mercury');
    const huge = planBodyWindow(grid, { date: SCENE_DATE, leadDays: 400_000 })!;
    expect(huge.lastIndex).toBe(grid.sampleCount - 1);
    expect(huge.byteEnd).toBe(fileByteLength(grid) - 1);
  });

  it('va chercher un corps dont la couverture COMMENCE dans l’avance', () => {
    // SUPERSEDED le 2026-10-08 (ligne 45.5) : « c'est la date affichée qui décide, pas
    // l'avance ». Une avance de dix ans en arrière ENTRE dans la couverture de Cassini, close
    // en 2017 : l'horloge y sera dans quelques secondes, et ses octets doivent être là.
    const grid = gridOf('cassini');
    const w = planBodyWindow(grid, { date: SCENE_DATE, leadDays: -3650 })!;
    expect(w).not.toBeNull();
    // Du bout de l'avance jusqu'au DERNIER échantillon utile, rien au-delà du fichier.
    expect(w.lastIndex).toBe(grid.sampleCount - 1);
    const at = new Date(SCENE_DATE.getTime() - 3650 * 86_400_000);
    const reached = coveringIndex(grid, at)!;
    expect(w.firstIndex).toBe(reached - WINDOW_MARGIN_SAMPLES);
  });

  it('ne demande RIEN quand l’avance n’atteint pas la couverture', () => {
    // Cassini est close depuis 2017 : une avance d'un an en arrière n'y entre pas, une avance
    // vers le futur non plus.
    const grid = gridOf('cassini');
    expect(
      planBodyWindow(grid, { date: SCENE_DATE, leadDays: -365 })
    ).toBeNull();
    expect(
      planBodyWindow(grid, { date: SCENE_DATE, leadDays: 3650 })
    ).toBeNull();
    expect(planBodyWindow(grid, { date: SCENE_DATE })).toBeNull();
  });

  it('se combine avec la période d’orbite au lieu de la remplacer', () => {
    const grid = gridOf('earth');
    const period = periodOf('earth')!;
    const line = planBodyWindow(grid, {
      date: SCENE_DATE,
      orbitPeriodDays: period,
    })!;
    const both = planBodyWindow(grid, {
      date: SCENE_DATE,
      orbitPeriodDays: period,
      leadDays: 4_000,
    })!;
    expect(both.firstIndex).toBe(line.firstIndex);
    expect(both.lastIndex).toBeGreaterThan(line.lastIndex);
  });
});

describe('une fenêtre place le corps EXACTEMENT comme le fichier entier', () => {
  // C'est la garde centrale de la phase : si elle tombe, le lot déplace des corps.
  const full = horizonsServiceFromDisk();

  it('rend la position au bit près, pour chaque corps couvert', () => {
    let checked = 0;
    for (const name of Object.keys(horizonsManifest.bodies)) {
      const grid = gridOf(name);
      const window = planBodyWindow(grid, { date: SCENE_DATE });
      if (!window) continue;
      const expected = full.getHeliocentricAU(name, SCENE_DATE);
      if (!expected) continue;
      const actual = windowedService(name, window).getHeliocentricAU(
        name,
        SCENE_DATE
      );
      expect(actual, name).not.toBeNull();
      expect(actual!.x, name).toBe(expected.x);
      expect(actual!.y, name).toBe(expected.y);
      expect(actual!.z, name).toBe(expected.z);
      checked++;
    }
    // Le compte protège contre un test qui passerait en ne vérifiant rien.
    expect(checked).toBeGreaterThanOrEqual(50);
  });

  it('rend la même chose sur TOUTE la fenêtre, pas seulement à la date planifiée', () => {
    const name = 'mars';
    const grid = gridOf(name);
    const window = planBodyWindow(grid, { date: SCENE_DATE })!;
    const service = windowedService(name, window);
    // Un pas de Mars vaut 8 jours, la marge en couvre deux de chaque côté.
    for (let offsetDays = -8; offsetDays <= 8; offsetDays += 1) {
      const date = new Date(SCENE_DATE.getTime() + offsetDays * MS_PER_DAY);
      const expected = full.getHeliocentricAU(name, date);
      const actual = service.getHeliocentricAU(name, date);
      expect(actual, String(offsetDays)).not.toBeNull();
      expect(actual!.x, String(offsetDays)).toBe(expected!.x);
    }
  });

  it('rend null hors de la fenêtre, au lieu d’inventer', () => {
    const name = 'mars';
    const grid = gridOf(name);
    const window = planBodyWindow(grid, { date: SCENE_DATE })!;
    const service = windowedService(name, window);
    const farAway = new Date(SCENE_DATE.getTime() + 400 * MS_PER_DAY);
    expect(full.getHeliocentricAU(name, farAway)).not.toBeNull();
    expect(service.getHeliocentricAU(name, farAway)).toBeNull();
  });
});

describe('ce qu’il faut croire d’une réponse', () => {
  const grid = gridOf('mercury');
  const total = fileByteLength(grid);
  const window = planBodyWindow(grid, { date: SCENE_DATE })!;
  const ok = `bytes ${window.byteStart}-${window.byteEnd}/${total}`;

  it('accepte un 206 dont la plage ET le total correspondent', () => {
    expect(
      interpretRangeResponse(206, ok, window.byteLength, window, grid)
    ).toEqual({ kind: 'window', window });
  });

  it('GARDE le fichier entier quand le serveur a ignoré la plage', () => {
    // Mesuré en production : une demande multi-plages rend 200 avec tout le fichier.
    expect(interpretRangeResponse(200, null, total, window, grid)).toEqual({
      kind: 'full',
    });
  });

  it('refuse un 206 dont le total est celui du flux COMPRESSÉ', () => {
    // Mesuré : `Accept-Encoding: br` rend 206 + `Content-Range: …/417899` pour Mercure,
    // avec des octets pris dans le flux brotli. Sans cette garde, ils passeraient.
    const brotli = `bytes ${window.byteStart}-${window.byteEnd}/417899`;
    const outcome = interpretRangeResponse(
      206,
      brotli,
      window.byteLength,
      window,
      grid
    );
    expect(outcome.kind).toBe('invalid');
    expect(outcome.kind === 'invalid' && outcome.reason).toContain('417899');
  });

  it('refuse une réponse qui ne fait pas la taille annoncée', () => {
    expect(
      interpretRangeResponse(206, ok, window.byteLength - 1, window, grid).kind
    ).toBe('invalid');
    expect(
      interpretRangeResponse(200, null, total - 1, window, grid).kind
    ).toBe('invalid');
  });

  it('refuse un 206 qui répond une AUTRE plage que celle demandée', () => {
    const shifted = `bytes ${window.byteStart + 48}-${window.byteEnd + 48}/${total}`;
    expect(
      interpretRangeResponse(206, shifted, window.byteLength, window, grid).kind
    ).toBe('invalid');
  });

  it('refuse un 206 sans Content-Range lisible, et tout autre statut', () => {
    expect(
      interpretRangeResponse(206, null, window.byteLength, window, grid).kind
    ).toBe('invalid');
    expect(interpretRangeResponse(404, null, 0, window, grid).kind).toBe(
      'invalid'
    );
  });

  it('lit un Content-Range, et refuse ce qui n’en est pas un', () => {
    expect(parseContentRange('bytes 1000-1095/440496')).toEqual({
      start: 1000,
      end: 1095,
      total: 440496,
    });
    expect(parseContentRange('items 0-1/2')).toBeNull();
    expect(parseContentRange(null)).toBeNull();
  });
});

describe('ce que la première vue coûte réellement', () => {
  it('tient dans une poignée de kilo-octets, et le chiffre est celui du plan', () => {
    // Règle de `ui/defaultDisplay` : tout corps est dessiné, seules les orbites des PLANÈTES
    // sont tracées. Le nombre qui sort d'ici est celui que le handoff publie.
    const bodies = flattenBodies(CELESTIAL_CONFIG);
    let bytes = 0;
    let requests = 0;
    for (const name of Object.keys(horizonsManifest.bodies)) {
      const cfg = bodies.get(name);
      const window = planBodyWindow(gridOf(name), {
        date: SCENE_DATE,
        ...(cfg?.kind === 'planet'
          ? { orbitPeriodDays: cfg.realData?.orbitPeriodDays }
          : {}),
      });
      if (!window) continue;
      requests++;
      bytes += window.byteLength;
    }
    const shipped = Object.values(horizonsManifest.bodies).reduce(
      (sum, entry) => sum + entry.sampleCount * 48,
      0
    );
    // 38 445 024 au lot 17 ; 50 834 160 avec les 23 cibles de missions (2026-10-04), puis
    // 51 193 104 avec leurs deux satellites, bornés à 2000-2030 et 2000-2050 ; 51 853 824 quand
    // Patrocle passe au pas de 4 jours de Menoetius pour que son ballant se retire (2026-10-05) ;
    // 54 904 128 quand Didymos et Dimorphos passent au pas d'un jour, le même jour, pour que
    // Dimorphos composé tienne sous son diamètre (cf. `compositeReference.test.ts`) ;
    // 54 921 264 avec le segment de BepiColombo autour de Mercure (2026-10-06, 357 ancres de
    // 12 h, cf. `segmentReference.test.ts`) ; 55 973 520 avec les trois objets interstellaires
    // (2026-10-08 : 1I au pas d'un jour, 2I et 3I au pas de 4 jours, sur ±20 ans) ; 56 343 648
    // avec les trois sondes de l'ESA (2026-10-09 : Solar Orbiter, JUICE et Hera au pas d'un jour) ;
    // 56 410 368 avec les 65 segments de survol (2026-10-11, 66 720 octets, ligne 45.10) ;
    // 57 754 512 avec Juno et Cassini en orbite (même jour, pas 2 : 426 240 et 925 584 octets,
    // les survols replanifiés avec le terme J2, Juno ramené à la couverture d'Horizons) ;
    // 58 364 208 avec les phases autour des petits corps (même jour, ligne 45.10 : Rosetta, OSIRIS-
    // REx, New Horizons à Pluton et Hera à Didymos, 12 phases et 41 détails, 609 696 octets) ;
    // 64 454 400 avec Mars Express et ExoMars TGO (même jour, ligne 45.11 : deux fichiers au pas
    // d'un jour, leurs départs de la Terre, leurs phases autour de Mars au pas de 6 et 3 h et six
    // détails, 6 090 192 octets) ; 63 992 208 quand la fin de Cassini entre dans la scène (lot 49,
    // 2026-10-15 : grille calée sur 10:46 TDB le 2017-09-15, et son segment autour de Saturne tient
    // alors au pas de 12 h au lieu de 6 h, 462 192 octets de moins en tout) ;
    // 63 930 816 quand Dimorphos est ramené à la fenêtre qu'Horizons sert (2026-11-03 : fin au
    // 2027-06-29 au lieu du 2030-12-29, 61 392 octets de moins) ; 64 811 808 avec Torifune (2026-12-23, pas de 4 jours, 880 992 octets) ;
    // 64 823 088 quand Hera va jusqu'au 2027-01-12 auprès de Didymos et Hayabusa2 jusqu'au 2027-03-04 (même jour) ;
    // 65 768 208 avec Lucy, DART, Psyche et Europa Clipper (2026-12-24 : quatre fichiers au pas d'un jour, dix
    // segments, et Europa Clipper autour de Jupiter au pas de 4 h, 945 120 octets en tout, dont 460 032 pour elle).
    // 69 761 568 avec Dawn (même jour : un fichier au pas d'un jour, Vesta et Cérès au pas de 30 min, 3 993 360 octets).
    // 71 526 576 avec Galileo, NEAR Shoemaker, Stardust et MESSENGER (même jour : quatre fichiers au pas d'un jour et
    // quarante-sept segments, dont NEAR un an autour d'Éros au pas d'une heure, 1 765 008 octets).
    // 71 529 504 avec le passage d'Apophis près de la Terre (2026-12-25, 2 928 o).
    // 71 530 080 avec quatre passages près de la Lune (2026-12-30 : JUICE deux fois, Lucy, Stardust, 576 octets).
    expect(shipped).toBe(71_530_080);
    // 62 au lot 17, plus les 23 cibles de missions du 2026-10-04 et leurs deux satellites : une
    // requête par corps ; 90 avec les trois objets interstellaires (2026-10-08), couverts à
    // cette date ; 93 avec les trois sondes de l'ESA (2026-10-09), couvertes elles aussi.
    // 94 avec le segment de Juno autour de Jupiter (2026-10-11), qui couvre cette date. 98 avec
    // Mars Express et ExoMars TGO (même jour) : chacun son fichier et sa phase autour de Mars. 99 avec
    // Torifune (2026-12-23). 102 avec Lucy, Psyche et Europa Clipper (2026-12-24) ; DART s'arrête à son impact.
    expect(requests).toBe(102);
    // Moins de 2 % de ce qui est livré aujourd'hui : c'est tout l'objet du lot.
    expect(bytes).toBeLessThan(shipped * 0.02);
    expect(bytes).toBeGreaterThan(500_000);
  });
});

/**
 * UN INTERVALLE FIXE (2026-10-08) : la trajectoire d'un objet interstellaire se trace depuis son
 * fichier sur toute sa fenêtre, quelle que soit la date affichée.
 */
describe('un intervalle fixe à tenir', () => {
  const grid: SampleGrid = { startJdTdb: 1000, stepDays: 1, sampleCount: 100 };

  it('élargit la fenêtre à tout l’intervalle, loin de la date', () => {
    const window = planBodyWindow(
      grid,
      { date: at(1010.5), span: { from: at(1040), to: at(1080) } },
      0
    )!;
    expect(window.firstIndex).toBe(10);
    expect(window.lastIndex).toBeGreaterThanOrEqual(80);
  });

  it('borne à la couverture un intervalle qui la dépasse, au lieu de l’ignorer', () => {
    const window = planBodyWindow(
      grid,
      { date: at(1050.5), span: { from: at(900), to: at(2000) } },
      0
    )!;
    expect(window.firstIndex).toBe(0);
    expect(window.lastIndex).toBe(99);
  });
});

describe('ne redemander que la tranche manquante (ligne 45.5)', () => {
  const w = (first: number, last: number): SampleWindow => ({
    firstIndex: first,
    lastIndex: last,
    ...byteRangeForIndices(first, last),
  });

  it('demande la QUEUE quand l’avance glisse vers le futur', () => {
    expect(missingSlice(w(10, 40), w(12, 55))).toEqual(w(41, 55));
    // Contact exact : la fenêtre voulue commence juste après la tenue.
    expect(missingSlice(w(10, 40), w(41, 50))).toEqual(w(41, 50));
  });

  it('demande la TÊTE quand l’horloge recule', () => {
    expect(missingSlice(w(10, 40), w(3, 38))).toEqual(w(3, 9));
    expect(missingSlice(w(10, 40), w(2, 9))).toEqual(w(2, 9));
  });

  it('redemande la voulue ENTIÈRE quand une seule plage ne suffit pas', () => {
    expect(missingSlice(null, w(10, 40))).toBeNull();
    // Manque des deux côtés : une plage ne peut pas sauter le milieu.
    expect(missingSlice(w(10, 40), w(5, 45))).toBeNull();
    // Aucun contact : rien à recoller.
    expect(missingSlice(w(10, 40), w(42, 60))).toBeNull();
    expect(missingSlice(w(10, 40), w(0, 8))).toBeNull();
  });

  it('recompose la fenêtre voulue AU BIT PRÈS, depuis le fichier livré', () => {
    const name = 'mercury';
    const entry = horizonsManifest.bodies[name];
    const file = readFileSync(EPHEMERIDES_DIR + entry.file);
    const whole = new Float64Array(
      file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
    );
    const take = (first: number, last: number) => ({
      firstIndex: first,
      samples: whole.slice(first * 6, (last + 1) * 6),
    });
    const wanted = w(1_000, 1_080);
    const held = take(990, 1_050);
    const slice = missingSlice(w(990, 1_050), wanted)!;
    expect(slice).toEqual(w(1_051, 1_080));
    const out = composeWindow(
      held,
      take(slice.firstIndex, slice.lastIndex),
      wanted
    );
    expect(Array.from(out)).toEqual(
      Array.from(whole.slice(1_000 * 6, 1_081 * 6))
    );
  });

  it('refuse de laisser un TROU, qui se lirait comme une position', () => {
    const zeros = (first: number, last: number) => ({
      firstIndex: first,
      samples: new Float64Array((last - first + 1) * 6),
    });
    expect(() => composeWindow(zeros(0, 10), zeros(13, 20), w(0, 20))).toThrow(
      /gap/
    );
  });
});
