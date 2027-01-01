/**
 * L'AIR DE MARS VU DU SOL (lot 55) : lecture de ce que trois rovers ont mesuré en photographiant le Soleil
 * (`scripts/generate-mars-sky.mjs`), et la lumière qui traverse cet air. Module pur.
 *
 * Deux grandeurs à ne pas confondre : le Soleil DIRECT, celui qui fait des ombres, se déduit de la mesure par une seule loi ; la lumière
 * TOTALE, celle que la poussière renvoie comprise, demande un modèle et les propriétés des grains. Elle n'assombrit ici qu'un dessin.
 */
export interface MarsSkyFile {
  /** Jour où les sources ont été lues. */
  readonly asOf: string;
  readonly sources: {
    readonly mer: string;
    readonly msl: string;
    readonly energy: string;
  };
  readonly wavelengthNm: number;
  readonly solMs: number;
  readonly rovers: readonly {
    readonly id: string;
    readonly startMs: number;
    readonly firstSolName: number;
    readonly images: number;
    /** Écart au jour mesuré précédent, puis épaisseur optique en millièmes. */
    readonly days: readonly (readonly [number, number])[];
  }[];
  /** Ce que l'équipe d'Opportunity a dit de son énergie en juin 2018. */
  readonly energy: readonly {
    readonly date: string;
    readonly tau: number;
    readonly wattHours: number;
  }[];
}

export interface SkyDay {
  /** Minuit de ce jour martien à l'endroit de l'engin, heure moyenne. */
  readonly startMs: number;
  /** Le numéro que l'équipe donne à ce jour ; rien pour un jour qu'elle n'a fait qu'annoncer. */
  readonly sol: number | null;
  readonly tau: number;
  /** Annoncé par l'équipe, absent de l'archive. */
  readonly announced: boolean;
}

/** Les jours mesurés d'un rover, dans l'ordre ; ceux qui ne sont qu'annoncés viennent après la fin de l'archive. */
export function skyDays(file: MarsSkyFile, id: string): SkyDay[] {
  const rover = file.rovers.find((r) => r.id === id);
  if (!rover) return [];
  let sol = 0;
  const days: SkyDay[] = rover.days.map(([step, tau]) => {
    sol += step;
    return {
      startMs: rover.startMs + sol * file.solMs,
      sol: sol + rover.firstSolName,
      tau: tau / 1000,
      announced: false,
    };
  });
  if (id === 'Opportunity') {
    const last = days.at(-1)!.startMs + file.solMs;
    for (const { date, tau } of file.energy) {
      const noon = Date.parse(`${date}T12:00:00Z`);
      if (noon <= last) continue;
      const after = Math.round((noon - rover.startMs) / file.solMs - 0.5);
      days.push({
        startMs: rover.startMs + after * file.solMs,
        sol: null,
        tau,
        announced: true,
      });
    }
  }
  return days;
}

/** La mesure la plus proche de cet instant, à un jour martien près ; rien au-delà, l'air de Mars change trop vite. */
export function skyDayNear(
  days: readonly SkyDay[],
  ms: number,
  solMs: number
): SkyDay | null {
  let best: SkyDay | null = null;
  let gap = 1.5 * solMs;
  for (const day of days) {
    const away = Math.abs(day.startMs + solMs / 2 - ms);
    if (away < gap) [best, gap] = [day, away];
  }
  return best;
}

/** Combien d'air la lumière traverse, 1 pour un Soleil au zénith : une couche de 13 km sur une planète ronde, comme le fait la source. */
export function airMass(altitudeDeg: number): number {
  const radius = 3389.5 / 13;
  const up = radius * Math.sin((Math.max(0, altitudeDeg) * Math.PI) / 180);
  return Math.sqrt(up * up + 2 * radius + 1) - up;
}

/** La part du Soleil qui arrive tout droit jusqu'au sol. */
export const directSun = (tau: number, altitudeDeg: number): number =>
  Math.exp(-tau * airMass(altitudeDeg));

/**
 * Les grains : la part de lumière qu'un grain renvoie au lieu de l'absorber, et sa tendance à la renvoyer vers l'avant (Chen-Chen et al.
 * 2019, qui citent Tomasko et al. 1999 pour la première). Le sol de Mars renvoie environ un cinquième de ce qu'il reçoit.
 */
const GRAIN_ALBEDO = 0.94;
const GRAIN_FORWARD = 0.673;
const GROUND_ALBEDO = 0.2;

/**
 * La part de la lumière du Soleil, directe ET renvoyée par la poussière, qui atteint un sol horizontal. Deux flux, un montant et un
 * descendant (delta-Eddington : Joseph, Wiscombe et Weinman 1976 ; Meador et Weaver 1980).
 */
export function groundLight(
  tau: number,
  altitudeDeg: number,
  groundAlbedo = GROUND_ALBEDO
): number {
  const spike = GRAIN_FORWARD ** 2;
  const w = (GRAIN_ALBEDO * (1 - spike)) / (1 - GRAIN_ALBEDO * spike);
  const g = (GRAIN_FORWARD - spike) / (1 - spike);
  const t = (1 - GRAIN_ALBEDO * spike) * tau;
  const g1 = (7 - w * (4 + 3 * g)) / 4;
  const g2 = -(1 - w * (4 - 3 * g)) / 4;
  const k = Math.sqrt(g1 * g1 - g2 * g2);
  let mu = 1 / airMass(altitudeDeg);
  // La formule est indéterminée quand k·mu vaut 1 : on s'en écarte d'un millième.
  if (Math.abs(1 - k * mu) < 1e-3) mu *= 1.003;
  const g3 = (2 - 3 * g * mu) / 4;
  const g4 = 1 - g3;
  const a1 = g1 * g4 + g2 * g3;
  const beam = Math.exp(-t / mu);
  const twice = Math.exp(-2 * k * t);
  const both = k + g1 + (k - g1) * twice;
  const through =
    beam -
    (w / ((1 - k * k * mu * mu) * both)) *
      ((1 + k * mu) * (a1 + k * g4) * beam -
        (1 - k * mu) * (a1 - k * g4) * beam * twice -
        2 * k * (g4 + a1 * mu) * Math.exp(-k * t));
  // Le sol renvoie vers le ciel, et le ciel en rend une part.
  return through / (1 - (groundAlbedo * g2 * (1 - twice)) / both);
}

/** L'angle solide du disque du Soleil vu de Mars, en stéradians. */
const SUN_SOLID_ANGLE = Math.PI * ((0.35 / 2) * (Math.PI / 180)) ** 2;

/** Le disque du Soleil est tant de fois plus lumineux que le ciel qui l'entoure, pris uniforme. */
export function sunContrast(tau: number, altitudeDeg: number): number {
  const direct = directSun(tau, altitudeDeg);
  const scattered = Math.max(
    1e-9,
    (groundLight(tau, altitudeDeg, 0) - direct) / airMass(altitudeDeg)
  );
  return direct / SUN_SOLID_ANGLE / (scattered / Math.PI);
}
