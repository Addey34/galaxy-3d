import { afterEach, describe, expect, it, vi } from 'vitest';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { bodyDynamics } from '@/config/gravity';
import { flattenBodies } from '@/config/catalog';
import { HorizonsEphemerisService } from './HorizonsEphemerisService';
import type { SceneWindowRequest } from './HorizonsEphemerisService';
import {
  horizonsManifest,
  horizonsServiceFromDisk,
  serveRealEphemerides,
  stubBrowser,
  type Served,
  type ServerOptions,
} from './horizonsTestFixture';
import { noticeText } from '@/ui/ephemerisNotice';

/**
 * LE SERVICE NE CHARGE PLUS DES FICHIERS, IL CHARGE DES FENÊTRES (lot 17, phase 17C).
 *
 * Ce fichier exerce le chemin de PRODUCTION — `HorizonsEphemerisService.load`, son `fetch`,
 * son en-tête `Range`, son interprétation de la réponse — contre les BINAIRES RÉELLEMENT
 * LIVRÉS. Les octets servis sont ceux du dépôt, découpés par le serveur simulé exactement
 * comme un hôte le ferait : un test qui fabriquerait ses propres échantillons ne dirait rien
 * du seul risque qui compte, celui de lire un autre instant que le fichier entier.
 *
 * Le fait qui fonde le lot, et que ce fichier mesure : positionner un corps coûte 96 octets,
 * pas un fichier de 880 Ko.
 */

const MANIFEST_URL = 'https://example.test/assets/ephemerides/manifest.json';
const SCENE_DATE = new Date('2026-09-23T00:00:00Z');

const PERIODS: Record<string, number> = {};
for (const [name, cfg] of flattenBodies(CELESTIAL_CONFIG)) {
  const period = cfg.realData?.orbitPeriodDays;
  if (period !== undefined && period > 0) PERIODS[name] = period;
}

/** La demande que fait `SolarSystemApp` : la date affichée, et les lignes d'orbite tracées. */
const sceneRequest = (
  date: Date,
  lines = true,
  leadDays = 0
): SceneWindowRequest => ({
  date,
  leadDays,
  ...(lines ? { orbitPeriodDays: PERIODS } : {}),
});

async function loadWindowed(
  log: Served[],
  options: ServerOptions = {},
  request: SceneWindowRequest = sceneRequest(SCENE_DATE)
): Promise<HorizonsEphemerisService> {
  stubBrowser(serveRealEphemerides(log, options));
  return HorizonsEphemerisService.load(
    MANIFEST_URL,
    bodyDynamics(CELESTIAL_CONFIG),
    { scene: request, retryDelaysMs: [] }
  );
}

/** Les corps qui mettent à l'épreuve chaque chemin du lecteur, pas un échantillon au hasard. */
const WITNESSES = [
  'mercury', // planète : sa ligne d'orbite tient dans la couverture
  'uranus', // la plus large fenêtre de ligne mesurée (41,8 % de son fichier)
  'enceladus', // facteur d'échelle du temps de propagation publié au manifeste (17B)
  'mimas', // le pire cas de ce facteur : 202,4 m sans publication
  'pluto', // ballant du barycentre : exige Charon sur le MÊME intervalle d'index
  'nix', // même famille, relatif au centre de Pluton
  'bennu', // petit corps, pas de 4 jours
  'voyager1', // sonde : couverture bornée, aucun repli
] as const;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('le service charge des fenêtres (lot 17C)', () => {
  it('place chaque corps EXACTEMENT comme le ferait le fichier entier', async () => {
    const log: Served[] = [];
    const windowed = await loadWindowed(log);
    const whole = horizonsServiceFromDisk();

    // Bit pour bit, pas « à peu près » : une fenêtre qui décalerait l'index d'un cran rendrait
    // une position plausible et fausse, et c'est le seul défaut que ce lot peut produire.
    for (const name of WITNESSES) {
      for (const offsetDays of [-2, 0, 0.37, 3]) {
        const date = new Date(SCENE_DATE.getTime() + offsetDays * 86_400_000);
        const fromWindow = windowed.getHeliocentricAU(name, date);
        const fromFile = whole.getHeliocentricAU(name, date);
        expect(fromWindow, `${name} ${offsetDays}`).not.toBeNull();
        expect(fromWindow!.x, `${name} x`).toBe(fromFile!.x);
        expect(fromWindow!.y, `${name} y`).toBe(fromFile!.y);
        expect(fromWindow!.z, `${name} z`).toBe(fromFile!.z);
      }
    }
  });

  it('ne demande qu’une plage par corps, et moins de 2 % des octets livrés', async () => {
    const log: Served[] = [];
    const service = await loadWindowed(log);

    const shipped = Object.values(horizonsManifest.bodies).reduce(
      (sum, entry) => sum + entry.sampleCount * 48,
      0
    );
    const served = log.reduce((sum, call) => sum + call.bytes, 0);

    expect(log.every((call) => call.status === 206)).toBe(true);
    expect(log.every((call) => /^bytes=\d+-\d+$/.test(call.range ?? ''))).toBe(
      true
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
    // 71 529 504 avec le passage d'Apophis près de la Terre (2026-12-25 : dix jours au pas de 4 h, 2 928 octets).
    expect(shipped).toBe(71_529_504);
    // MESURÉ ici avec TOUTES les lignes d'orbite allumées, le pire cas qu'un visiteur obtient en
    // allumant la colonne entière : Halley en demande 333 Ko à elle seule (76 ans de révolution,
    // pas de 4 jours), Uranus 368 Ko. Le démarrage, lui, ne demande depuis le 2026-10-04 que les
    // lignes TRACÉES (`core/orbitLineDefaults.ts`) ; c'est `startupBudget.test.ts` qui le mesure.
    expect(served).toBeLessThan(shipped * 0.03);
    expect(served).toBeGreaterThan(900_000);
    expect(service.report.missing).toEqual([]);
    // Le compte annoncé est celui des corps RÉELLEMENT demandés, pas celui du manifeste : les
    // deux missions closes n'ont rien à recevoir à cette date (cf. `declared`).
    expect(service.report.declared).toBe(log.length);
    expect(service.report.declared).toBeLessThan(
      Object.keys(horizonsManifest.bodies).length
    );
  });

  it('ne demande AUCUN octet d’un corps que la date ne concerne pas', async () => {
    const log: Served[] = [];
    // 1969 : onze corps sur 64 sont hors de leur couverture (sondes non lancées, surtout).
    const service = await loadWindowed(
      log,
      {},
      sceneRequest(new Date('1969-07-20T20:17:00Z'))
    );
    const asked = new Set(log.map((call) => call.body));

    expect(asked.has('voyager1')).toBe(false);
    expect(asked.has('jwst')).toBe(false);
    expect(asked.has('earth')).toBe(true);
    expect(log.length).toBeLessThan(
      Object.keys(horizonsManifest.bodies).length
    );
    // Un corps sans octets n'est pas un corps MANQUANT : il ne répondrait pas davantage avec
    // son fichier entier, et le bandeau doit donc rester muet.
    expect(service.report.missing).toEqual([]);
    expect(
      service.getHeliocentricAU('voyager1', new Date('1969-07-20'))
    ).toBeNull();
  });

  it('donne au compagnon du ballant AU MOINS la fenêtre de TOUTE sa famille', async () => {
    const log: Served[] = [];
    await loadWindowed(log);
    const rangeOf = (body: string): [number, number] => {
      const call = log.find((entry) => entry.body === body);
      const match = /^bytes=(\d+)-(\d+)$/.exec(call?.range ?? '');
      return [Number(match![1]), Number(match![2])];
    };
    const [charonStart, charonEnd] = rangeOf('charon');

    // Comparer Charon à Pluton seul ne prouverait RIEN : leurs deux fenêtres sont les mêmes,
    // la période de Pluton (248 ans) sortant de la couverture. Ce sont les petites lunes qui
    // demandent large, leur ligne d'orbite tenant, elle, dans le fichier — et Charon doit
    // porter la RÉUNION, sinon `_withoutReflex` les soustrait sur l'intersection et leur
    // ligne repart en silence de leurs éléments képlériens (piège 7 du plan).
    let widestStart = Infinity;
    let widestEnd = -Infinity;
    for (const moon of ['pluto', 'styx', 'nix', 'kerberos', 'hydra']) {
      const [start, end] = rangeOf(moon);
      widestStart = Math.min(widestStart, start);
      widestEnd = Math.max(widestEnd, end);
    }
    expect(charonStart).toBeLessThanOrEqual(widestStart);
    expect(charonEnd).toBeGreaterThanOrEqual(widestEnd);
    // Et la réunion élargit VRAIMENT : sinon la garde ci-dessus serait tautologique.
    expect(charonEnd - charonStart).toBeGreaterThan(
      rangeOf('pluto')[1] - rangeOf('pluto')[0]
    );
  });

  it('garde le fichier entier quand l’hôte ignore la plage, et cesse d’en demander', async () => {
    const log: Served[] = [];
    const service = await loadWindowed(log, { ignoreRanges: true });
    const whole = horizonsServiceFromDisk();

    expect(service.report.missing).toEqual([]);
    expect(service.getHeliocentricAU('mercury', SCENE_DATE)!.x).toBe(
      whole.getHeliocentricAU('mercury', SCENE_DATE)!.x
    );
    // Décision D7 : l'application marche sur un hôte sans plages, au prix d'aujourd'hui.
    // Une date déjà tenue ne redemande rien, puisque les fichiers sont entiers.
    expect(service.hasCoverageFor(sceneRequest(new Date('2080-01-01')))).toBe(
      true
    );
    expect(
      service.getHeliocentricAU('mercury', new Date('2080-01-01'))
    ).not.toBeNull();
    // Et un corps que la date ne concernait pas n'a toujours RIEN coûté : la couverture se
    // lit au manifeste, même quand l'hôte refuse les plages.
    expect(log.some((call) => call.body === 'cassini')).toBe(false);

    // Le service a RETENU le refus : il ne redemande plus une plage à cet hôte, même pour
    // une date neuve. Sans cela il en redemanderait une par corps et par saut, pour se faire
    // rendre le fichier entier à chaque fois.
    const before = log.length;
    await service.ensureCoverage(sceneRequest(new Date('2017-06-01')));
    expect(log.length).toBeGreaterThan(before);
    expect(log.slice(before).every((call) => call.range === null)).toBe(true);
  });

  it('refuse une plage prise dans un flux compressé, puis reprend le fichier entier', async () => {
    const log: Served[] = [];
    stubBrowser(serveRealEphemerides(log, { lieAboutTotal: true }));
    const service = await HorizonsEphemerisService.load(
      MANIFEST_URL,
      bodyDynamics(CELESTIAL_CONFIG),
      { scene: sceneRequest(SCENE_DATE), retryDelaysMs: [0] }
    );
    const whole = horizonsServiceFromDisk();

    // Le premier passage rejette tout (le total annoncé n'est pas celui du fichier), le
    // second demande les fichiers entiers : aucun corps n'est perdu.
    expect(service.report.missing).toEqual([]);
    expect(log.some((call) => call.range === null)).toBe(true);
    expect(service.getHeliocentricAU('mercury', SCENE_DATE)!.x).toBe(
      whole.getHeliocentricAU('mercury', SCENE_DATE)!.x
    );
  });
});

describe('une fenêtre qui manque, et ce qu’on en dit (lot 17C)', () => {
  it('sait qu’une date n’est pas couverte, puis la sert après ensureCoverage', async () => {
    const log: Served[] = [];
    const service = await loadWindowed(log);
    const whole = horizonsServiceFromDisk();
    const far = new Date('2080-03-01T00:00:00Z');
    const request = sceneRequest(far, false);

    expect(service.hasCoverageFor(request)).toBe(false);
    expect(service.getHeliocentricAU('mercury', far)).toBeNull();

    await service.ensureCoverage(request);

    expect(service.hasCoverageFor(request)).toBe(true);
    for (const name of WITNESSES) {
      const fromWindow = service.getHeliocentricAU(name, far);
      const fromFile = whole.getHeliocentricAU(name, far);
      if (fromFile === null) continue; // hors couverture du fichier : rien à comparer
      expect(fromWindow, name).not.toBeNull();
      expect(fromWindow!.x, name).toBe(fromFile.x);
      expect(fromWindow!.z, name).toBe(fromFile.z);
    }
  });

  it('ne redemande rien quand la fenêtre tenue contient déjà la demande', async () => {
    const log: Served[] = [];
    const service = await loadWindowed(log);
    const before = log.length;

    await service.ensureCoverage(sceneRequest(SCENE_DATE, false));
    expect(log.length).toBe(before);

    // Un pas d'horloge d'une heure reste dans la marge : toujours aucune requête.
    await service.ensureCoverage(
      sceneRequest(new Date(SCENE_DATE.getTime() + 3_600_000), false)
    );
    expect(log.length).toBe(before);
  });

  it('nomme la fenêtre qui a échoué EN COURS DE SESSION, et le bandeau la compte', async () => {
    const log: Served[] = [];
    const service = await loadWindowed(log);
    expect(service.report.missing).toEqual([]);

    // Le lien tombe pour un seul corps, à un saut de date : le démarrage, lui, était complet.
    stubBrowser(serveRealEphemerides(log, { fail: { mercury: 0 } }));
    const far = new Date('2080-03-01T00:00:00Z');
    const report = await service.ensureCoverage(sceneRequest(far, false));

    expect(report.missing.map((failure) => failure.body)).toEqual(['mercury']);
    expect(report.loaded).not.toContain('mercury');
    expect(report.retryable).toBe(true);
    // Un seul corps manque, donc le bandeau annonce « tous sauf un » — le compte étant celui
    // de ce que la scène demande à CETTE date, pas celui du manifeste.
    expect(report.loaded.length).toBe(report.declared - 1);
    expect(noticeText(report)[0]).toContain(String(report.declared));
    // Et la scène peut avancer : on a demandé, on a dit, on ne fige pas l'horloge pour
    // toujours (cf. `hasCoverageFor`).
    expect(service.hasCoverageFor(sceneRequest(far, false))).toBe(true);
  });

  it('ne compte ni comme reçu ni comme manquant un corps que la date ne concerne pas', async () => {
    const log: Served[] = [];
    // Tout le lien tombe : le seul compte honnête est « 0 sur ce que la scène demande ».
    const fail = Object.fromEntries(
      Object.keys(horizonsManifest.bodies).map((name) => [name, 0])
    );
    const service = await loadWindowed(log, { fail });
    const report = service.report;
    const inManifest = Object.keys(horizonsManifest.bodies).length;

    // L'identité qui porte tout le bandeau : reçus + manquants = ce que la scène demande.
    expect(report.loaded).toEqual([]);
    expect(report.declared).toBe(report.loaded.length + report.missing.length);
    // Et ce compte est INFÉRIEUR au manifeste : Cassini et Rosetta, missions closes en 2017 et
    // 2016, n'ont aucun fichier à recevoir au 2026-09-23. Les compter parmi les reçus ferait
    // annoncer « 2 sur 64 » alors que pas un octet n'est arrivé.
    expect(report.declared).toBeLessThan(inManifest);
    for (const closed of ['cassini', 'rosetta']) {
      expect(report.loaded).not.toContain(closed);
      expect(report.missing.map((failure) => failure.body)).not.toContain(
        closed
      );
    }
    expect(noticeText(report)[0]).toContain(String(report.declared));
  });

  it('demande D’AVANCE un corps dont la couverture commence dans l’avance (ligne 45.5)', async () => {
    // Le segment de BepiColombo autour de Mercure commence le 2026-10-13, vingt jours après
    // la date de la scène. À un an par seconde l'avance de quatre secondes y entre largement :
    // ses octets doivent être demandés avec les autres, sinon la date qui y arrive les attend
    // (mesuré sous frein CPU le 2026-10-08 : une passe complète de plus, puis la position de
    // repli quand l'horloge cesse d'attendre).
    const SEGMENT = 'bepicolombo-mercury';
    const log: Served[] = [];
    const service = await loadWindowed(
      log,
      {},
      sceneRequest(SCENE_DATE, false)
    );
    expect(log.some((call) => call.body === SEGMENT)).toBe(false);

    const ahead = sceneRequest(SCENE_DATE, false, 365);
    expect(service.hasCoverageFor(ahead)).toBe(false);
    const report = await service.ensureCoverage(ahead);
    expect(log.some((call) => call.body === SEGMENT)).toBe(true);
    expect(service.hasCoverageFor(ahead)).toBe(true);
    // Rien à montrer À CETTE DATE : ni reçu, ni manquant, et le bandeau ne le compte pas.
    expect(service.getHeliocentricAU(SEGMENT, SCENE_DATE)).toBeNull();
    expect(report.loaded).not.toContain(SEGMENT);
    expect(report.missing.map((failure) => failure.body)).not.toContain(
      SEGMENT
    );

    // La date entre dans le segment : rien à redemander, et la position est celle du fichier
    // entier, au bit près.
    const before = log.length;
    const inside = new Date('2026-12-01T00:00:00Z');
    expect(service.hasCoverageFor(sceneRequest(inside, false))).toBe(true);
    expect(log.length).toBe(before);
    const whole = horizonsServiceFromDisk();
    const fromWindow = service.getHeliocentricAU(SEGMENT, inside);
    const fromFile = whole.getHeliocentricAU(SEGMENT, inside);
    expect(fromWindow).not.toBeNull();
    expect(fromWindow!.x).toBe(fromFile!.x);
    expect(fromWindow!.z).toBe(fromFile!.z);
  });

  it('quand l’avance glisse, ne redemande que les échantillons NEUFS (ligne 45.5)', async () => {
    // Mesuré le 2026-10-08 : à chaque glissement, les 64 corps redemandaient leur fenêtre
    // ENTIÈRE. Chaque plage doit désormais commencer là où la fenêtre tenue s'arrête.
    const log: Served[] = [];
    const service = await loadWindowed(
      log,
      {},
      sceneRequest(SCENE_DATE, false)
    );
    const first = new Map(log.map((call) => [call.body, call.range]));
    const step = sceneRequest(SCENE_DATE, false, 60);
    const before = log.length;
    await service.ensureCoverage(step);
    const slid = log.slice(before);
    expect(slid.length).toBeGreaterThan(0);

    const end = (range: string | null | undefined): number =>
      Number(/-(\d+)$/.exec(range ?? '')![1]);
    const start = (range: string | null | undefined): number =>
      Number(/=(\d+)-/.exec(range ?? '')![1]);
    for (const call of slid) {
      const held = first.get(call.body);
      if (held === undefined) continue;
      expect(start(call.range), call.body).toBe(end(held) + 1);
    }

    // Et la fenêtre recomposée place chaque corps au bit près, sur toute l'avance.
    const whole = horizonsServiceFromDisk();
    for (const name of WITNESSES) {
      for (const offsetDays of [0, 17.3, 58]) {
        const date = new Date(SCENE_DATE.getTime() + offsetDays * 86_400_000);
        const fromFile = whole.getHeliocentricAU(name, date);
        if (fromFile === null) continue;
        const fromWindow = service.getHeliocentricAU(name, date);
        expect(fromWindow, `${name} ${offsetDays}`).not.toBeNull();
        expect(fromWindow!.x, `${name} x`).toBe(fromFile.x);
        expect(fromWindow!.y, `${name} y`).toBe(fromFile.y);
        expect(fromWindow!.z, `${name} z`).toBe(fromFile.z);
      }
    }
  });

  it('charge le fichier ENTIER d’un corps dont le facteur n’est pas publié', async () => {
    const log: Served[] = [];
    // Manifeste d'avant la phase 17B : le facteur d'échelle du temps de propagation se
    // calculait alors sur le fichier entier, donc une fenêtre donnerait un AUTRE facteur,
    // donc une autre position (jusqu'à 202,4 m sur Mimas, mesuré).
    const legacy = {
      ...horizonsManifest,
      bodies: Object.fromEntries(
        Object.entries(horizonsManifest.bodies).map(([name, entry]) => {
          const { meanMotionScale: _dropped, ...rest } =
            entry as unknown as Record<string, unknown>;
          return [name, rest];
        })
      ),
    };
    const real = serveRealEphemerides(log);
    stubBrowser((async (input: unknown, init?: RequestInit) => {
      if (String(input).endsWith('manifest.json'))
        return { ok: true, json: async () => legacy };
      return (
        real as unknown as (i: unknown, x?: RequestInit) => Promise<unknown>
      )(input, init);
    }) as unknown as typeof fetch);

    const service = await HorizonsEphemerisService.load(
      MANIFEST_URL,
      bodyDynamics(CELESTIAL_CONFIG),
      { scene: sceneRequest(SCENE_DATE), retryDelaysMs: [] }
    );

    const mimas = log.find((call) => call.body === 'mimas');
    expect(mimas?.range).toBeNull();
    expect(mimas?.bytes).toBe(horizonsManifest.bodies.mimas.sampleCount * 48);
    // Les autres, eux, restent fenêtrés : la règle vise les sept corps qui déclarent ce
    // facteur, pas tout le catalogue.
    expect(log.find((call) => call.body === 'mercury')?.range).not.toBeNull();
    expect(service.getHeliocentricAU('mimas', SCENE_DATE)).not.toBeNull();
  });
});

describe('un corps que la scène ne montre pas ne demande rien (ligne 45.4)', () => {
  const DORMANT = new Set(['oumuamua', 'borisov', 'atlas']);
  const far = new Date('2030-03-01T00:00:00Z');

  it('ni octets, ni attente, ni budget, ni bandeau ; ce qu’il tient reste lisible', async () => {
    const log: Served[] = [];
    const service = await loadWindowed(log);
    // Témoin : au démarrage les trois objets sont couverts et chargés comme les autres.
    for (const name of DORMANT) {
      expect(service.getHeliocentricAU(name, SCENE_DATE), name).not.toBeNull();
      expect(service.report.loaded, name).toContain(name);
    }
    const awake = service.budgetGrids(far).length;

    service.setDormant(DORMANT);
    expect(service.budgetGrids(far).length).toBe(awake - DORMANT.size);
    // Ce qu'il tient déjà reste tenu.
    for (const name of DORMANT)
      expect(service.getHeliocentricAU(name, SCENE_DATE), name).not.toBeNull();

    const before = log.length;
    const report = await service.ensureCoverage(sceneRequest(far, false));
    const asked = new Set(log.slice(before).map((call) => call.body));
    for (const name of DORMANT) {
      expect(asked.has(name), name).toBe(false);
      expect(report.loaded, name).not.toContain(name);
    }
    expect(asked.has('earth')).toBe(true);
    expect(report.missing).toEqual([]);
    expect(report.declared).toBe(report.loaded.length);
    // L'horloge n'attend pas des octets qu'on ne demande pas.
    expect(service.hasCoverageFor(sceneRequest(far, false))).toBe(true);

    // Montré de nouveau, il redevient attendu, puis servi.
    service.setDormant(new Set());
    expect(service.hasCoverageFor(sceneRequest(far, false))).toBe(false);
    await service.ensureCoverage(sceneRequest(far, false));
    const whole = horizonsServiceFromDisk();
    for (const name of DORMANT) {
      const fromFile = whole.getHeliocentricAU(name, far);
      expect(fromFile, name).not.toBeNull();
      expect(service.getHeliocentricAU(name, far)!.x, name).toBe(fromFile!.x);
    }
  });
});

describe('six requêtes au moins, davantage sur un lien mesuré rapide (ligne 45.5)', () => {
  /** Le serveur des binaires livrés, avec un compteur de requêtes simultanées. */
  const counted = (log: Served[], delayMs: number) => {
    const inner = serveRealEphemerides(log);
    const state = { inFlight: 0, peak: 0 };
    const server = (async (input: unknown, init?: RequestInit) => {
      if (String(input).endsWith('manifest.json'))
        return inner(input as string, init);
      state.inFlight++;
      state.peak = Math.max(state.peak, state.inFlight);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      try {
        return await inner(input as string, init);
      } finally {
        state.inFlight--;
      }
    }) as typeof fetch;
    return { server, state };
  };

  it('reste à six tant que le débit n’est pas mesuré, puis élargit', async () => {
    const log: Served[] = [];
    const { server, state } = counted(log, 2);
    stubBrowser(server);
    // Horloge injectée : une seconde par lecture rend le lien LENT, aucun élargissement.
    let slow = 0;
    await HorizonsEphemerisService.load(
      MANIFEST_URL,
      bodyDynamics(CELESTIAL_CONFIG),
      {
        scene: sceneRequest(SCENE_DATE, false),
        retryDelaysMs: [],
        now: () => (slow += 1_000),
      }
    );
    expect(state.peak).toBe(6);

    // Deux millisecondes par lecture : un lien rapide, et assez de temps occupé pour être mesuré.
    let quick = 0;
    const fast = counted([], 2);
    stubBrowser(fast.server);
    const service = await HorizonsEphemerisService.load(
      MANIFEST_URL,
      bodyDynamics(CELESTIAL_CONFIG),
      {
        scene: sceneRequest(SCENE_DATE, false),
        retryDelaysMs: [],
        now: () => (quick += 2),
      }
    );
    // Le démarrage mesure le lien ; la passe suivante, un saut de date, élargit.
    fast.state.peak = 0;
    await service.ensureCoverage(
      sceneRequest(new Date('2080-03-01T00:00:00Z'), false)
    );
    expect(fast.state.peak).toBeGreaterThan(6);
  });
});

describe('l’intervalle demandé pour une sonde vaut pour ses segments (2026-10-11)', () => {
  /**
   * Le tracé de la trajectoire d'une sonde demande un intervalle pour elle
   * (`ui/spacecraftTrajectories.ts`). Ce qui se voit est sa position, que ses SEGMENTS donnent
   * sur leur couverture : un intervalle qui ne chargerait que son fichier héliocentrique la
   * placerait, au survol de la Terre par Juno (2013-10-09), à des milliers de km de sa place. Et
   * le segment n'est pas à la date de la scène, ce qui faisait ignorer l'intervalle.
   */
  it('charge le survol de 2013 vu depuis 2026, et place Juno comme le fichier entier', async () => {
    const log: Served[] = [];
    const service = await loadWindowed(
      log,
      {},
      sceneRequest(SCENE_DATE, false)
    );
    const flyby = new Date('2013-10-09T19:00:00Z');
    await service.ensureCoverage({
      date: new Date('2013-10-08T00:00:00Z'),
      spans: {
        juno: {
          from: new Date('2013-10-08T00:00:00Z'),
          to: new Date('2013-10-11T00:00:00Z'),
        },
      },
    });
    expect(log.some((call) => call.body === 'juno--earth-2013-10-09')).toBe(
      true
    );
    const whole = horizonsServiceFromDisk().getHeliocentricAU('juno', flyby)!;
    const served = service.getHeliocentricAU('juno', flyby)!;
    expect(served.distanceTo(whole)).toBeLessThan(1e-12);
  });

  it('expose la couverture de la sonde et de chacun de ses segments, avant tout octet', async () => {
    const log: Served[] = [];
    const service = await loadWindowed(
      log,
      {},
      sceneRequest(SCENE_DATE, false)
    );
    const coverage = service.trajectoryCoverage('juno')!;
    expect(coverage.segments).toHaveLength(3);
    expect(new Date(coverage.fromMs).toISOString().slice(0, 10)).toBe(
      '2011-08-07'
    );
    // Un bord rentré de deux minutes tombe DANS le fichier, malgré les 69 s du TDB.
    const disk = horizonsServiceFromDisk();
    expect(
      disk.getHeliocentricAU('juno', new Date(coverage.toMs))
    ).not.toBeNull();
    expect(service.trajectoryCoverage('pas-une-sonde')).toBeNull();
  });
});
