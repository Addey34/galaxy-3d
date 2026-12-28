/**
 * Itération et résolution sur le catalogue des corps — source unique.
 *
 * Aplati la hiérarchie corps → satellites en une séquence unique, pour supprimer les
 * boucles `if (cfg.satellites) { for … }` dupliquées dans les systèmes. Les consommateurs
 * filtrent sur `kind`/`frame` plutôt que sur le nom du corps.
 */
import type {
  CelestialBodyConfig,
  CelestialConfig,
  TextureConfig,
} from '@/types';

/**
 * Pourquoi une surface montrée d'office n'est pas une carte : `drawn` (relief dessiné d'après des images), `imaged` (photographiée
 * de près, sans carte que Galaxy puisse poser). La fiche du corps dit laquelle. Un sol qu'aucune sonde n'a distingué (`unresolved`
 * au registre) n'est pas ici : il est d'une teinte unie, et son relief imaginé se demande (`imaginedRelief`, 2026-12-28).
 */
export type IllustrativeBasis = 'drawn' | 'imaged';

/**
 * Corps dont la texture de surface est **illustrative**, pas une mosaïque scientifique fidèle
 * (relief dessiné, ou photos jamais assemblées en carte). Source de
 * vérité côté app pour le badge « surface fictive » de la fiche d'info et les crédits. Doit
 * rester aligné avec les entrées `illustrative: true` du registre `src/registry/products/`.
 */
export const ILLUSTRATIVE_SURFACES: ReadonlyMap<string, IllustrativeBasis> =
  new Map<string, IllustrativeBasis>([
    // Cérès en est SORTIE au lot 16 : elle portait une surface procédurale alors que la
    // mosaïque Dawn FC publiée existe (7383 px, lue à son étiquette PDS3).
    // Mimas en est SORTIE le 2026-10-04 : la mosaïque Cassini ISS du PDS (volume coiss_3006,
    // 5 760 px) existait ; la recherche précédente n'avait regardé que le catalogue de l'USGS.
    // Miranda en est SORTIE le 2026-10-06 : carte fabriquée depuis les images Voyager 2 calibrées
    // et corrigées du PDS (nœud Ring-Moon), hémisphère sud seul. Ariel et Titania le 2026-10-07, Umbriel et Obéron le 2026-12-25, même chaîne.
    // Hypérion en est SORTI le 2026-12-28 : carte faite de cinquante-quatre photos de Cassini, chacune posée à sa propre orientation.
    // Nix et Hydre le même jour : photos de New Horizons posées sur leurs modèles de forme (Porter 2021).
    // Protée aussi : quatre photos de Voyager 2 (1989), dont une seule fine, posées sur le modèle de Stooke.
    ['halley', 'imaged'],
    ['amalthea', 'drawn'],
  ]);

/** Vrai si la surface affichée du corps est illustrative (pas une mosaïque fidèle). */
export function illustrativeBasisOf(
  bodyName: string
): IllustrativeBasis | undefined {
  return ILLUSTRATIVE_SURFACES.get(bodyName);
}

/**
 * Un corps dessiné d'une TEINTE UNIE : ni carte, ni modèle de forme. Sa fiche le dit (2026-12-26) : une boule sans aucun détail
 * passe sinon pour une image qui n'a pas chargé.
 */
export function isPlainSurface(config: CelestialBodyConfig): boolean {
  return (
    config.fallbackColor !== undefined &&
    !config.textures?.surface &&
    (!config.model || config.imaginedRelief === true)
  );
}

/** Le seul palier livré d'un relief imaginé : il ne porte aucune mesure, un palier plus fin n'apprendrait rien. */
export const IMAGINED_RELIEF_QUALITY = '2k';

/**
 * L'article dont un corps tient son orbite, quand ce n'est pas le JPL. Sa page et son onglet ne promettent alors ni « position
 * réelle » ni « en direct » : une telle orbite peut avoir perdu sa précision depuis ses dernières observations.
 */
export function articleOrbitOf(
  config: CelestialBodyConfig | undefined
): string | undefined {
  const article = config?.publishedOrbit?.article;
  return article === 'JPL Horizons' ? undefined : article;
}

/** Chemin de base de l'image au relief imaginé d'un corps (`CelestialBodyConfig.imaginedRelief`). */
export function imaginedReliefPath(bodyName: string): string {
  return texturePath(bodyName, 'surface');
}

export function hasIllustrativeSurface(bodyName: string): boolean {
  return ILLUSTRATIVE_SURFACES.has(bodyName);
}

/** camelCase → snake_case (normalMap → normal_map). */
function toSnake(s: string): string {
  return s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
}

/**
 * Chemin de base d'une texture, dérivé de la clé du corps + la couche :
 * `{body}/{body}_{layer}` en snake_case (ex. `earth/earth_normal_map`).
 * Source unique du nommage — aucun chemin n'est écrit à la main dans le catalogue.
 */
/**
 * Chemin servi d'un niveau de modèle de forme : `/assets/models/{corps}/{corps}_shape_{niveau}.glb`, ou
 * `{corps}_shape__{édition}_{niveau}.glb` quand un fichier déjà en ligne change (`model.edition`) : comme pour une texture,
 * un nom neuf laisse l'ancien au site qui le lit encore. Même règle que `texturePath` : jamais un chemin saisi.
 */
export function modelPath(
  bodyName: string,
  quality: string,
  edition?: string
): string {
  return `/assets/models/${bodyName}/${bodyName}_shape${edition ? `__${edition}` : ''}_${quality}.glb`;
}

/**
 * Chemin de base d'une couche : `{body}/{body}_{layer}`, ou `{body}/{body}_{layer}__{edition}` quand la
 * couche déclare une ÉDITION (`textureEditions`, GAL-CATALOG-EXCELLENCE-001). Le double tiret bas ne peut
 * pas apparaître dans un nom de couche (snake_case) : il sépare sans ambiguïté.
 */
export function texturePath(
  bodyName: string,
  layer: string,
  edition?: string
): string {
  return `${bodyName}/${bodyName}_${toSnake(layer)}${edition ? `__${edition}` : ''}`;
}

/**
 * Construit l'objet `textures` d'un corps en dérivant chaque chemin depuis
 * `textureResolutions` (source de vérité des couches actives). Un chemin explicite
 * dans `config.textures[layer]` reste prioritaire (override rare).
 */
export function deriveTextures(
  bodyName: string,
  config: CelestialBodyConfig
): TextureConfig {
  const out: Record<string, string> = { ...(config.textures ?? {}) };
  for (const layer of Object.keys(config.textureResolutions)) {
    if (!out[layer])
      out[layer] = texturePath(
        bodyName,
        layer,
        config.textureEditions?.[layer as keyof TextureConfig]
      );
  }
  return out as TextureConfig;
}

export interface BodyEntry {
  name: string;
  config: CelestialBodyConfig;
  /** Nom du corps parent (planète) pour un satellite, sinon null. */
  parentName: string | null;
}

/** Applique `cb` à chaque corps du catalogue, satellites inclus (profondeur 1). */
export function forEachBody(
  config: CelestialConfig,
  cb: (entry: BodyEntry) => void
): void {
  for (const [name, cfg] of Object.entries(config.bodies)) {
    cb({ name, config: cfg, parentName: null });
    if (cfg.satellites) {
      for (const [satName, satCfg] of Object.entries(cfg.satellites)) {
        cb({ name: satName, config: satCfg, parentName: name });
      }
    }
  }
}

/** Liste aplatie de tous les corps (ordre : parents puis leurs satellites). */
export function allBodies(config: CelestialConfig): BodyEntry[] {
  const out: BodyEntry[] = [];
  forEachBody(config, (e) => out.push(e));
  return out;
}

/** Table nom → config (satellites inclus), construite une fois. */
export function flattenBodies(
  config: CelestialConfig
): Map<string, CelestialBodyConfig> {
  const map = new Map<string, CelestialBodyConfig>();
  forEachBody(config, ({ name, config: cfg }) => map.set(name, cfg));
  return map;
}

/**
 * Vérifie que chaque nom de corps est unique sur tout le catalogue (planètes et
 * satellites confondus). Les noms servent de clés (boutons de nav, `flattenBodies`,
 * textures) : un doublon écraserait silencieusement une entrée. Lève une erreur au
 * chargement plutôt que d'échouer en aval de façon opaque.
 */
export function assertUniqueBodyNames(config: CelestialConfig): void {
  const seen = new Set<string>();
  const duplicates: string[] = [];
  forEachBody(config, ({ name }) => {
    if (seen.has(name)) duplicates.push(name);
    else seen.add(name);
  });
  if (duplicates.length > 0) {
    throw new Error(
      `Catalogue invalide — noms de corps en doublon : ${duplicates.join(', ')}`
    );
  }
}
