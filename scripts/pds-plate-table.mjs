/**
 * LECTURE D'UNE TABLE « SOMMETS / PLAQUES » DU SBN (PDS Small Bodies Node), extraite de
 * `decimate-shape-model.mjs` pour être TESTÉE (`src/config/pdsPlateTable.test.ts`) : une unité, un
 * repère ou une indexation fausse produit un corps à la mauvaise échelle ou en miroir, sans erreur.
 *
 * Entrée : `lines` déjà nettoyées, comptes « N_sommets N_plaques » sur la première ligne, puis les
 * sommets, puis les plaques ; `first` = les deux comptes. Variantes (une seule à la fois) :
 *   (aucune)         PDS3 « id x y z » en km (plaques « id a b c » depuis 1) ou PDS4 « x y z » (depuis 0) ;
 *   flaggedMetres    « x y z drapeau » en MÈTRES, plaques « a b c drapeau » (Wild 2) : drapeau de sommet
 *                    1 = ellipsoïde de remplissage, 0 = dérivé des images ;
 *   planetocentric   sommets « lat lon rayon drapeau » (degrés, km, longitude Est, le pôle est UN point),
 *                    plaques « a b c » exactement (Hartley 2) : drapeau de contrainte 1, 2 ou 3.
 * Rend `{ pos, index, fillVertices }` ; `fillVertices` ne compte que le drapeau d'ellipsoïde de
 * `flaggedMetres`.
 */
export function parseCountedPlateTable(path, lines, first, variant = {}) {
  const FLAGGED_METRES = variant.flaggedMetres === true;
  const PLANETOCENTRIC = variant.planetocentric === true;
  if (FLAGGED_METRES && PLANETOCENTRIC)
    throw new Error(`${path} : deux variantes de table demandées à la fois`);
  // Table sommets/plaques PDS, coordonnées en km. Deux variantes publiées, reconnues au nombre
  // de champs : PDS3 (`ver128q.tab`) numérote chaque ligne et indexe les plaques à partir de 1 ;
  // PDS4 (petites lunes de Saturne, `hyperion_30k_plt.tab`) écrit x y z seuls et indexe à partir
  // de 0, ce que dit son étiquette XML (trois champs par enregistrement).
  const [vertices, plates] = first;
  const numbered =
    lines[1].split(/\s+/).length === 4 && !FLAGGED_METRES && !PLANETOCENTRIC;
  const pos = new Float32Array(vertices * 3);
  let fillVertices = 0;
  for (let i = 0; i < vertices; i++) {
    const t = lines[1 + i].split(/\s+/).map(Number);
    if (PLANETOCENTRIC) {
      // « lat lon rayon drapeau » (Hartley 2, SBN) : degrés et km, longitude vers l'Est (étiquette
      // PDS : repère planétocentrique, « pôles » sur le grand axe). Le pôle est UN point.
      if (!(Math.abs(t[0]) <= 90) || !Number.isFinite(t[2]))
        throw new Error(
          `${path} : sommet planétocentrique illisible (ligne ${2 + i})`
        );
      const phi = (t[0] * Math.PI) / 180;
      const lambda = (t[1] * Math.PI) / 180;
      const c = Math.abs(t[0]) === 90 ? 0 : Math.cos(phi);
      pos[i * 3] = t[2] * c * Math.cos(lambda);
      pos[i * 3 + 1] = t[2] * c * Math.sin(lambda);
      pos[i * 3 + 2] = t[2] * Math.sin(phi);
    } else if (FLAGGED_METRES) {
      if (t.length !== 4 || !t.every(Number.isFinite))
        throw new Error(
          `${path} : sommet « x y z drapeau » illisible (ligne ${2 + i})`
        );
      // « x y z drapeau » en MÈTRES (Wild 2, SBN) ; drapeau 1 = point de l'ellipsoïde de
      // remplissage (partie non vue), 0 = surface dérivée des images.
      pos[i * 3] = t[0] / 1000;
      pos[i * 3 + 1] = t[1] / 1000;
      pos[i * 3 + 2] = t[2] / 1000;
      if (t[3] === 1) fillVertices += 1;
    } else {
      const o = numbered ? 1 : 0;
      pos[i * 3] = t[o];
      pos[i * 3 + 1] = t[o + 1];
      pos[i * 3 + 2] = t[o + 2];
    }
  }
  // Base des indices LUE dans les données, jamais supposée d'après le nombre de colonnes :
  // PDS3 numérote les plaques depuis 1 (« id a b c »), les petites lunes de Saturne (PDS4)
  // depuis 0, et DAMIT depuis 1 SANS numéro de ligne (« a b c »). Plus petit indice 0 ou 1.
  const raw = new Array(plates * 3);
  for (let i = 0; i < plates; i++) {
    const t = lines[1 + vertices + i].split(/\s+/).map(Number);
    if (PLANETOCENTRIC && t.length !== 3)
      throw new Error(
        `${path} : plaque planétocentrique à ${t.length} champs au lieu de 3 (ligne ${2 + vertices + i})`
      );
    const abc = FLAGGED_METRES
      ? t.slice(0, 3)
      : t.length === 4
        ? t.slice(1)
        : t;
    raw[i * 3] = abc[0];
    raw[i * 3 + 1] = abc[1];
    raw[i * 3 + 2] = abc[2];
  }
  let base = Infinity;
  for (const k of raw) if (k < base) base = k;
  if (base !== 0 && base !== 1)
    throw new Error(`${path} : plus petit indice de plaque ${base}, ni 0 ni 1`);
  const index = Uint32Array.from(raw, (k) => k - base);
  if (index.some((k) => !(k >= 0 && k < vertices)))
    throw new Error(`${path} : indice de plaque hors des ${vertices} sommets`);
  return { pos, index, fillVertices };
}
