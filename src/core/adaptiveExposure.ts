/**
 * EXPOSITION ADAPTATIVE AU CORPS SUIVI (lot 65, 2026-10-21) : la même chose qu'un appareil photo
 * qui pose pour son sujet.
 *
 * Le constat, MESURÉ sur le vrai GPU : au réglage par défaut, la Lune s'affichait à une valeur
 * médiane de 57 sur 255 et Mercure à 61, contre 103 pour Mars et 139 pour Encelade. Le rapport
 * entre corps est juste (`core/displayAlbedo.ts` l'impose depuis l'albédo publié) ; c'est
 * l'ÉCHELLE absolue qui rendait un sujet sombre aussi sombre qu'il l'est, sans l'adaptation de
 * l'œil ni d'un appareil, qui font paraître la Lune blanche dans un ciel noir. La Lune a un
 * albédo géométrique de 0,12, celui d'un asphalte usé.
 *
 * La règle : quand le corps suivi est plus sombre que l'albédo de référence, l'exposition monte
 * dans le rapport, bornée. Un corps plus clair n'est JAMAIS assombri, et rien ne change sans
 * corps suivi : la vue d'ensemble garde l'exposition de l'utilisateur. Le même facteur vaut
 * pour toute la scène, donc les rapports entre corps d'un même champ sont conservés.
 */

/**
 * Albédo géométrique à partir duquel l'exposition ne bouge plus. 0,4 depuis le 2026-12-26 (0,3 avant) : la surface ne porte
 * plus de reflet blanc (`noSpecular`, `config/layerConfig.ts`), et ce reflet ajoutait 33 % à la Lune et 23 % à Mercure. Le
 * relèvement leur rend leur clarté, en contraste au lieu d'un voile.
 */
export const ADAPTATION_REFERENCE_ALBEDO = 0.4;

/**
 * Plus grand facteur. 6 depuis le 2026-12-26 (2,5 avant, mesuré quand le reflet aplatissait l'image) : à 2,5 sans reflet,
 * Hartley 2 (albédo 0,028) s'affichait à 19 sur 255 ; à 6 le relief se lit et rien ne sature, Mars derrière Déimos compris ;
 * à 11 le fond du ciel se tache de violet.
 */
export const MAX_ADAPTATION = 6;

/** Constante de temps de la transition, en secondes : une visée change, l'œil s'adapte. */
export const ADAPTATION_TIME_CONSTANT_S = 0.6;

/**
 * Facteur d'exposition pour un corps d'albédo publié donné. `undefined` ou non positif : 1,
 * c'est-à-dire un corps hors de la règle d'albédo (atmosphère, étoile), qui garde sa luminosité.
 */
export function adaptiveExposureFor(albedo: number | undefined): number {
  if (albedo === undefined || !(albedo > 0)) return 1;
  return Math.min(
    MAX_ADAPTATION,
    Math.max(1, ADAPTATION_REFERENCE_ALBEDO / albedo)
  );
}

/** Clarté voulue d'un sol vu de près : clarté de l'image fois sinus du Soleil. Les hautes terres de la Lune sous un Soleil haut. */
const GROUND_TARGET = 0.14;
/** Clarté supposée tant que l'image sous la caméra n'est pas lue : celle des hautes terres de la mosaïque lunaire. */
const DEFAULT_TONE = 0.2;
/** Plus grand relèvement quand l'horizon est dans le champ : avec l'albédo de la Lune (3,3), le total reste sous 11, où le ciel se tache. */
export const MAX_GROUND_WITH_SKY = 3;
/** Le même quand on regarde le sol à la verticale : aucun ciel dans le champ. */
export const MAX_GROUND_DOWN = 8;

/**
 * Le relèvement d'un sol VU DE PRÈS, sur un monde sans air (lot 44). Un astronaute voyait très bien la mer de la Tranquillité avec le
 * Soleil à 14° : l'œil s'ouvre pour le sol qu'il regarde, sombre ou peu éclairé. De loin rien ne change, le croissant et le terminateur
 * gardent leurs vrais rapports ; la nuit reste la nuit. `altitudeRadii` : hauteur au-dessus du sol, en rayons du corps ;
 * `downward` : cosinus de l'angle entre le regard et la verticale.
 */
export function nearGroundExposure(view: {
  sunSine: number;
  altitudeRadii: number;
  downward: number;
  tone: number | null;
}): number {
  const ramp = (value: number, from: number, to: number): number => {
    const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };
  const close = 1 - ramp(view.altitudeRadii, 0.004, 0.02);
  const day = ramp(view.sunSine, 0, 0.05);
  const most =
    MAX_GROUND_WITH_SKY +
    (MAX_GROUND_DOWN - MAX_GROUND_WITH_SKY) * ramp(view.downward, 0.6, 0.85);
  const lit = Math.max(1e-4, (view.tone ?? DEFAULT_TONE) * view.sunSine);
  const needed = Math.min(most, Math.max(1, GROUND_TARGET / lit));
  return 1 + (needed - 1) * close * day;
}

/**
 * Un pas de la transition vers la cible, exponentiel et indépendant de la cadence d'images :
 * 63 % du chemin en une constante de temps, que l'on tourne à 30 ou à 144 images par seconde.
 */
export function stepAdaptation(
  current: number,
  target: number,
  deltaSeconds: number
): number {
  if (!(deltaSeconds > 0)) return current;
  const k = 1 - Math.exp(-deltaSeconds / ADAPTATION_TIME_CONSTANT_S);
  return current + (target - current) * k;
}
