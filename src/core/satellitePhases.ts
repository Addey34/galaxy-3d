/**
 * PHASES OÙ UNE SONDE EST LE SATELLITE D'UN CORPS DU CATALOGUE.
 *
 * Le catalogue DÉCLARE le repère d'une lune (`frame: 'parentRelative'`), et c'est ce qui la
 * fait écarter de sa planète en Éducatif. Une sonde, elle, change de repère au cours de sa
 * mission : Juno est héliocentrique jusqu'à son insertion en orbite autour de Jupiter
 * (5 juillet 2016), puis satellite de Jupiter. Sans cette déclaration, la compression
 * héliocentrique √r la posait au centre de la sphère agrandie de sa planète (mesuré au
 * 2026-09-22 : Juno, JWST et BepiColombo dans Jupiter, la Terre et Mercure).
 *
 * Les phases ne sont PAS saisies : elles sont DÉRIVÉES des fichiers Horizons livrés, par
 * `deriveSatellitePhases`, puis écrites dans la fiche de la sonde (`satelliteOf`) et
 * confrontées à cette dérivation par un test. Critère : l'énergie à deux corps de la sonde
 * relativement au corps est négative ET la sonde est dans sa sphère de Hill. Pris jour par
 * jour, ce critère clignote (mesuré : le halo de JWST autour de L2 franchit la frontière deux
 * fois par an ; OSIRIS-REx, en vol stationnaire à quelques kilomètres de Bennu, n'y est
 * « liée » que par intermittence) : la phase va donc du PREMIER au DERNIER jour lié, et un
 * corps n'en reçoit une que si la sonde y a été liée au moins `SATELLITE_MIN_BOUND_DAYS`
 * jours au total. Ce seuil écarte un passage (Voyager 1 paraît liée deux jours à Jupiter
 * près du périjove, artefact de différence finie sur une vitesse qui varie vite), jamais une
 * mise en orbite (Juno : 12 ans, OSIRIS-REx : 17 mois).
 *
 * Un corps trop léger pour qu'une énergie à deux corps signifie quelque chose (Bennu : une
 * vitesse d'échappement de quatre centimètres par seconde à cinq kilomètres, sous le bruit
 * d'une différence finie) compte aussi les jours passés dans sa sphère de Hill, mais SEULEMENT
 * quand la règle des lunes pose toute cette sphère sur la surface agrandie
 * (`surfaceClampAU` ≥ rayon de Hill) : y entrer déplace alors l'objet d'au plus un rayon
 * Éducatif, sans l'écart décrit plus bas. Aucune planète ne remplit cette condition (Terre :
 * surface jusqu'à 153 000 km pour 1,5 million de km de sphère de Hill) ; Bennu et Ryugu, oui.
 *
 * Une sonde peut aussi ACCOMPAGNER un corps sans y être liée : à 30 km de Didymos la vitesse de
 * libération est de 5 cm/s, et Hera y avance à 14 cm/s, sur des arcs que ses propulseurs referment
 * tous les trois ou quatre jours. Un jour passé dans la sphère de Hill à moins de
 * `COMPANION_MAX_KM_S` du corps compte donc comme un jour lié. Sans cela (2026-12-23), Hera était
 * cachée au centre de la sphère Éducatif de Didymos et passait pour le « survoler » à 0 km/s. Le
 * plus lent des survols publiés (`src/seo/flybyEvents.json`) passe à plus d'un kilomètre par
 * seconde, et le halo de JWST n'est pas concerné : il est lié par l'énergie.
 *
 * Deux compléments du 2026-12-29. Un vol qui ne QUITTE JAMAIS la sphère de Hill de son corps (Artemis I et II, Huygens) en est le satellite
 * d'un bout à l'autre, si court soit-il : en faire un objet du Soleil le cachait dans la sphère agrandie de sa planète. Et une sonde
 * autour de la LUNE (`around`) tourne aussi autour de la Terre : sa phase lunaire l'emporte, et celle de la Terre s'arrête une seconde
 * avant et reprend une seconde après, sans jour de vide entre les deux.
 *
 * Un survol reste donc héliocentrique, et peut traverser la sphère agrandie d'une planète
 * pendant quelques semaines : c'est la conséquence des tailles Éducatif, pas un repère faux.
 * L'étendre à un survol ferait jaillir l'objet à des dizaines d'unités de sa planète dès qu'il
 * entre dans la sphère de Hill (35 × 3,43 × √0,355 ≈ 49 unités pour Jupiter, soit l'orbite de
 * Saturne à l'écran), puis l'y ramener : pire que le défaut.
 */
import type * as THREE from 'three';
import { MU_SUN_AU3_PER_DAY2 } from './twoBodyPropagation';

/** Durée liée cumulée en deçà de laquelle un corps ne devient pas le repère d'une sonde. */
const SATELLITE_MIN_BOUND_DAYS = 30;
/**
 * Un séjour plus court suffit quand la trajectoire publiée S'ARRÊTE pendant qu'il dure : l'engin est arrivé, c'est sa route qui
 * s'interrompt (Lunar Prospector et la Lune, neuf jours ; ESCAPADE et Mars, deux ; 2026-12-30). Un passage, lui, repart.
 */
const ARRIVAL_MIN_BOUND_DAYS = 2;

/** Vitesse relative (km/s) sous laquelle une sonde accompagne un corps au lieu de le survoler. */
const COMPANION_MAX_KM_S = 0.01;
const COMPANION_MAX_AU_PER_DAY = (COMPANION_MAX_KM_S * 86_400) / 149_597_870.7;

/** Une phase : la sonde est le satellite de `body` de `fromMs` à `toMs` inclus. */
export interface SatellitePhase {
  body: string;
  fromMs: number;
  toMs: number;
}

/** Corps dont la phase couvre `date`, sinon `null`. Les phases ne se chevauchent pas. */
export function activeSatelliteBody(
  phases: readonly SatellitePhase[],
  date: Date
): string | null {
  const ms = date.getTime();
  for (const phase of phases)
    if (ms >= phase.fromMs && ms <= phase.toMs) return phase.body;
  return null;
}

/** Rayon de Hill (UA) d'un corps de paramètre `mu` à `distanceAU` du Soleil. */
export function hillRadiusAU(distanceAU: number, mu: number): number {
  return distanceAU * Math.cbrt(mu / (3 * MU_SUN_AU3_PER_DAY2));
}

/** Ce que la dérivation doit savoir d'un corps candidat. */
export interface PhaseCandidate {
  name: string;
  /** Paramètre gravitationnel, UA³/jour². */
  mu: number;
  /** Position héliocentrique (UA) à une date, `null` hors couverture. */
  position: (date: Date) => THREE.Vector3 | null;
  /**
   * Distance (UA) sous laquelle la règle des lunes pose un satellite sur la surface agrandie
   * du corps (`educationalSurfaceClampAU`). Cf. l'en-tête pour son usage.
   */
  surfaceClampAU: number;
  /** Une lune : la planète autour de laquelle elle tourne, et son propre rayon de Hill (UA). */
  around?: { body: string; hillAU: number };
}

const DAY_MS = 86_400_000;
/** Demi-pas de la différence centrée qui donne la vitesse relative (jours). */
const VELOCITY_HALF_STEP_DAYS = 0.25;
/**
 * Plus vite qu'aucune sonde ne s'approche d'un corps : 0,15 UA/jour, 260 km/s (Parker Solar Probe en atteint 192 au ras du Soleil). Loin
 * d'un corps, les jours où elle ne peut pas encore être arrivée ne sont pas calculés : même réponse, cent fois moins de positions.
 */
const FASTEST_AU_PER_DAY = 0.15;
/**
 * Au-delà de trois rayons de Hill, la sonde est PARTIE : si elle revient, c'est une autre phase. Akatsuki a manqué Vénus le 2010-12-07, a
 * tourné cinq ans autour du Soleil et n'y est entrée que le 2015-12-07 ; une seule phase l'aurait dite en orbite tout ce temps.
 */
const DEPARTURE_HILL_RADII = 3;

/**
 * Phases d'une sonde, jour par jour sur `[fromMs, toMs]`, pour chaque candidat. Cf. l'en-tête
 * du module pour le critère ; les bornes rendues sont des minuits UTC.
 */
export function deriveSatellitePhases(
  probe: (date: Date) => THREE.Vector3 | null,
  candidates: readonly PhaseCandidate[],
  fromMs: number,
  toMs: number
): SatellitePhase[] {
  const h = VELOCITY_HALF_STEP_DAYS * DAY_MS;
  let phases: SatellitePhase[] = [];
  const start = Math.ceil(fromMs / DAY_MS) * DAY_MS;
  for (const candidate of candidates) {
    let first: number | null = null;
    let last = 0;
    let boundDays = 0;
    let everLeft = false;
    /** Le plus loin où la sonde est allée depuis son dernier jour lié, en rayons de Hill (ou de surface agrandie). */
    let away = 0;
    const bind = (t: number): void => {
      if (first !== null && away > DEPARTURE_HILL_RADII) {
        if (boundDays >= SATELLITE_MIN_BOUND_DAYS)
          phases.push({ body: candidate.name, fromMs: first, toMs: last });
        first = null;
        boundDays = 0;
      }
      first ??= t;
      last = t;
      boundDays++;
      away = 0;
    };
    for (let t = start; t <= toMs; t += DAY_MS) {
      const p = probe(new Date(t));
      const b = candidate.position(new Date(t));
      if (!p || !b) continue;
      const d = p.distanceTo(b);
      const hill =
        candidate.around?.hillAU ?? hillRadiusAU(b.length(), candidate.mu);
      if (!(d > 0) || d >= hill) {
        everLeft = true;
        away = Math.max(away, d / Math.max(hill, candidate.surfaceClampAU));
        t += Math.floor(Math.max(0, d - hill) / FASTEST_AU_PER_DAY) * DAY_MS;
        continue;
      }
      if (hill <= candidate.surfaceClampAU) {
        bind(t);
        continue;
      }
      const pm = probe(new Date(t - h));
      const pp = probe(new Date(t + h));
      const bm = candidate.position(new Date(t - h));
      const bp = candidate.position(new Date(t + h));
      if (!pm || !pp || !bm || !bp) continue;
      const v = pp
        .sub(pm)
        .sub(bp.sub(bm))
        .divideScalar(2 * VELOCITY_HALF_STEP_DAYS);
      const bound = v.lengthSq() / 2 - candidate.mu / d < 0;
      if (!bound && v.length() >= COMPANION_MAX_AU_PER_DAY) continue;
      bind(t);
    }
    // Liée au dernier jour que le fichier couvre, la sonde l'est jusqu'à la fin du fichier : la
    // phase va alors au minuit suivant. Sinon le dernier jour, que le fichier couvre jusqu'à
    // quelques dizaines de secondes avant minuit (sa grille est en TDB), sortait de la phase, et
    // la sonde quittait son corps un jour durant avant de disparaître (Juno, 2028-08-31 : saut
    // de 4,08 rayons Éducatif, 2026-10-11). La fin du fichier, et non le minuit suivant : une
    // grille calée à l'heure (Cassini, 10:46 le 2017-09-15) finit avant lui, et la phase
    // sortirait de la couverture. Arrondie à la seconde, le jour julien ne s'écrivant pas
    // exactement en binaire.
    // Le dernier minuit peut tomber trop près de la fin pour qu'on y mesure une vitesse (LADEE, 4 h avant son impact) : le jour d'avant suffit.
    if (first !== null && last + DAY_MS + h >= toMs && last < toMs)
      last = Math.round(toMs / 1000) * 1000;
    if (first === null) continue;
    const arrived = last >= toMs - 1000 && boundDays >= ARRIVAL_MIN_BOUND_DAYS;
    if (!everLeft && !candidate.around)
      phases.push({
        body: candidate.name,
        fromMs: Math.round(fromMs / 1000) * 1000,
        toMs: Math.round(toMs / 1000) * 1000,
      });
    else if (arrived || boundDays >= SATELLITE_MIN_BOUND_DAYS)
      phases.push({ body: candidate.name, fromMs: first, toMs: last });
  }
  for (const { name, around } of candidates) {
    const inner = phases.find((phase) => phase.body === name);
    if (!around || !inner) continue;
    phases = phases.flatMap((phase) =>
      phase.body === around.body
        ? [
            { ...phase, toMs: Math.min(phase.toMs, inner.fromMs - 1000) },
            { ...phase, fromMs: Math.max(phase.fromMs, inner.toMs + 1000) },
          ].filter(({ fromMs: a, toMs: b }) => a < b)
        : [phase]
    );
  }
  return phases.sort((a, b) => a.fromMs - b.fromMs);
}
