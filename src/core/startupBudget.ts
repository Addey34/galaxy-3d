/**
 * LE BUDGET DU DÉMARRAGE, PAR FAMILLE — ET JAMAIS EN UN SEUL TOTAL (lot 17, phase 17F).
 *
 * Module PUR : aucune E/S, aucun DOM, aucun état. Il porte la RÈGLE et les plafonds ; la mesure
 * qui les fonde vit dans `scripts/measure-startup-bytes.mjs`, la confrontation aux artefacts
 * réellement livrés dans `src/config/startupBudget.test.ts` (éphémérides, textures, modèles) et
 * `scripts/check-startup-budget.mjs` (JavaScript, qui exige un build). Plan et journal :
 * `docs/private/EPHEMERIDES_LOT17.md` § 11.
 *
 * POURQUOI PAR FAMILLE, et c'est la décision centrale de la phase. Un budget GLOBAL (« le
 * démarrage doit tenir sous N octets ») créerait une pression permanente à dégrader les textures
 * pour financer autre chose : elles sont la plus grosse famille du démarrage (59,6 % des octets
 * servis, mesuré en production le 2026-09-26), donc le chemin le moins cher pour faire entrer un
 * bundle qui grossit. Ce serait la contradiction frontale de la règle de parité du lot 16, qui
 * vient justement de POSER que chaque corps livre l'échelle complète de ce que sa source contient.
 * Améliorer une texture ne doit jamais pouvoir échouer à cause d'une régression d'éphéméride, ni
 * l'inverse : les verdicts sont donc rendus famille par famille, sans qu'aucune somme ne circule
 * entre elles (`judgeFamilies`, et la garde qui la falsifie en faisant varier une famille).
 *
 * DEUX ORIGINES DE PLAFOND, et la différence n'est pas cosmétique :
 *
 *   - **dérivé** (textures, modèles) : le plafond ne se choisit pas, il se RECALCULE depuis la
 *     règle du palier plancher. Le démarrage ne demande que le palier le plus grossier livré
 *     (`core/textureLadder.TIERS[0]`, `core/modelLod.MODEL_QUALITY_ORDER[0]`), donc ajouter un
 *     palier 2k, 4k ou 8k ne coûte RIEN au démarrage et ne peut pas faire rougir cette garde ;
 *     et rétrécir une texture ferait baisser le coût ET le plafond du même NOMBRE d'octets, donc
 *     n'achèterait rien — tandis que `src/config/textureLadder.test.ts` le refuse par ailleurs.
 *     Cette famille ne peut donc pas être satisfaite en dégradant la qualité. Ce qui la fait
 *     rougir est précis : le démarrage qui se met à demander PLUS GROS que le plancher ;
 *   - **posé** (éphémérides, JavaScript) : ces deux familles coûtent par une DÉCISION de
 *     chargement (quelle fenêtre on demande) ou par du code (un bundle grossit à chaque lot).
 *     Rien ne les dérive d'une règle existante, donc leur plafond est un nombre, avec sa mesure,
 *     sa marge et la raison de cette marge écrites à côté. Les relever se fait sciemment, dans le
 *     commit qui l'explique.
 *
 * UNITÉ : tous les plafonds sont en octets BRUTS, ceux des fichiers livrés, jamais ceux du fil.
 * C'est la seule grandeur que le dépôt contrôle et qu'une machine sans réseau peut recompter.
 * Le rapport entre les deux est MESURÉ, pas supposé (production, 2026-09-26, en-têtes comprises) :
 * textures **0,984**, maillages glTF **0,77**, JavaScript **0,25**, et les plages d'éphémérides
 * légèrement AU-DESSUS de 1 (leurs en-têtes pèsent plus que ce qu'un 206 économise). Le 0,984 des
 * textures surprend et c'est une mesure : Firebase comprime bel et bien certains JPEG à faible
 * entropie — la surface 1k d'Uranus tombe de 11 230 à 3 658 octets (0,33), le ciel 8k de 979 007 à
 * 855 737 (0,87). Mélanger les deux grandeurs dans une même colonne serait exactement la confusion
 * que ce dépôt refuse.
 */
import { MODEL_QUALITY_ORDER, type ModelQuality } from './modelLod';
import { TIERS } from './textureLadder';
import type { TextureQuality } from '@/types';

/**
 * Familles d'octets du démarrage. Les quatre premières ont un budget ; les autres existent pour
 * que le relevé ne cache rien — une famille « divers » qui grossit sans nom est exactement la
 * façon dont un budget se contourne sans mentir. C'est arrivé : le « autres, 2 228 918 o, 4,9 % »
 * du § 2 du plan n'a jamais été ouvert, et cette phase a mesuré une fois, au même endroit,
 * 2 263 107 octets de trois images WMS de NASA GIBS (1,5 % d'écart, mêmes couches). Ce sont donc
 * très probablement les mêmes octets, mais je ne l'affirme pas : la mesure du plan n'a pas été
 * refaite, et ces trois requêtes ne sont réapparues dans aucune des huit visites suivantes.
 */
export type StartupFamily =
  | 'ephemerides'
  | 'textures'
  | 'models'
  | 'javascript'
  | 'small-bodies'
  | 'external-imagery'
  | 'css'
  | 'html'
  | 'other';

/** Les quatre familles budgétées, dans l'ordre où le relevé les imprime. */
export const BUDGETED_FAMILIES = [
  'ephemerides',
  'textures',
  'models',
  'javascript',
] as const;

type BudgetedFamily = (typeof BUDGETED_FAMILIES)[number];

/**
 * À quelle famille appartient une URL du démarrage.
 *
 * Écrit ici, une seule fois, parce que trois lecteurs en ont besoin et qu'une copie dériverait :
 * la mesure en vrai navigateur (`scripts/measure-startup-bytes.mjs`), la garde de build
 * (`scripts/check-startup-budget.mjs`) et la garde e2e (`e2e/startupBudget.spec.ts`).
 *
 * Le classement se fait sur le CHEMIN servi, jamais sur l'hôte, à une exception NOMMÉE près :
 * l'imagerie externe, qui ne vit que sur un autre hôte et que son chemin ne suffit pas à
 * reconnaître. Cette exception existe parce que ces octets sont bien à la charge du démarrage,
 * même s'ils ne sortent pas de ce dépôt.
 */
export function classifyStartupUrl(url: string): StartupFamily {
  let path = url;
  let host = '';
  try {
    const parsed = new URL(url, 'https://example.invalid');
    path = parsed.pathname;
    host = parsed.hostname;
  } catch {
    /* Une URL non analysable est classée sur la chaîne brute : mieux que de la perdre. */
  }
  if (path.includes('/assets/ephemerides/')) return 'ephemerides';
  if (path.includes('/assets/textures/')) return 'textures';
  if (path.includes('/assets/models/')) return 'models';
  if (path.includes('/assets/small-bodies/')) return 'small-bodies';
  if (/(^|\.)(gibs|earthdata)\.(earthdata\.)?nasa\.gov$/.test(host))
    return 'external-imagery';
  if (/\.m?[jt]sx?$/.test(path)) return 'javascript';
  if (/\.css$/.test(path)) return 'css';
  if (path === '/' || /\.html?$/.test(path)) return 'html';
  return 'other';
}

/** Ce qu'une famille a coûté, et ce qu'elle avait le droit de coûter. */
export interface FamilyCost {
  readonly family: BudgetedFamily;
  /** Octets BRUTS que le démarrage demande à cette famille. */
  readonly bytes: number;
  /** Plafond de CETTE famille. Aucune autre famille n'entre dans ce nombre. */
  readonly budgetBytes: number;
  /** Comment ce plafond a été obtenu, en une phrase lisible dans le rapport. */
  readonly method: string;
}

export interface FamilyVerdict extends FamilyCost {
  readonly withinBudget: boolean;
  /** Octets restants. Négatif quand le budget est dépassé. */
  readonly headroomBytes: number;
}

/**
 * Le verdict de chaque famille, rendu INDÉPENDAMMENT des autres.
 *
 * C'est la propriété que la phase doit tenir, et elle est falsifiable : une version qui sommerait
 * les familles avant de comparer laisserait une texture allégée financer un bundle qui grossit.
 * `startupBudget.test.ts` le vérifie en faisant varier une famille et en exigeant que le verdict
 * des autres ne bouge pas d'un iota.
 */
export function judgeFamilies(
  costs: readonly FamilyCost[]
): readonly FamilyVerdict[] {
  return costs.map((cost) => ({
    ...cost,
    withinBudget: cost.bytes <= cost.budgetBytes,
    headroomBytes: cost.budgetBytes - cost.bytes,
  }));
}

// ---------------------------------------------------------------------------
// FAMILLES DÉRIVÉES : le plafond se recalcule, il ne se choisit pas.
// ---------------------------------------------------------------------------

/**
 * Le palier PLANCHER de l'échelle : le plus grossier de `core/textureLadder.TIERS`.
 *
 * `resolveLadder` le livre toujours dès qu'une texture existe — « c'est le niveau de démarrage,
 * et le refuser ferait disparaître le corps plutôt que l'alléger ». Le budget des textures du
 * démarrage est donc entièrement dicté par cette règle-là, sans qu'aucun nombre soit posé ici.
 */
export const TEXTURE_FLOOR_TIER: TextureQuality = TIERS[0]!;

/** Le niveau de maillage le plus léger : celui que le LOD charge d'abord. */
export const MODEL_FLOOR_QUALITY: ModelQuality = MODEL_QUALITY_ORDER[0]!;

/**
 * Ce que la PREMIÈRE VUE résout légitimement au-dessus du plancher, nommément.
 *
 * Un seul cas aujourd'hui, MESURÉ : les étoiles, dont le ciel entoure la caméra. Il y en avait deux
 * (mesurés en production le 2026-09-26) ; le Soleil de la première vue a quitté la liste le
 * 2026-10-25, quand la table des paliers a cessé de charger un 2k pour un disque qui n'en a pas
 * l'usage (`core/textureLod.ts`). Chaque entrée est là parce que le LOD fait son travail, pas
 * parce qu'un chargement dérape ; les laisser dans une somme anonyme aurait rendu le budget
 * illisible.
 *
 * Une seconde entrée qui apparaîtrait fait ROUGIR la garde, et c'est le but : soit la première
 * vue s'est mise à charger un palier fin sans qu'on le veuille, soit c'est légitime et il faut
 * l'écrire ici avec sa raison. Dérivé plutôt que décrété : leurs octets sont LUS sur les fichiers
 * livrés, jamais tapés.
 */
export interface FirstViewRefinement {
  readonly body: string;
  readonly layer: string;
  readonly tier: TextureQuality;
  readonly reason: string;
}

export const FIRST_VIEW_TEXTURE_REFINEMENTS: readonly FirstViewRefinement[] = [
  {
    body: 'stars',
    layer: 'surface',
    tier: '8k',
    reason:
      "le ciel entoure la caméra : sa distance normalisée est nulle, donc le LOD résout le palier `ultra`. C'est la seule texture dont on ne s'éloigne jamais.",
  },
];

/** Un corps que le démarrage précharge, et les paliers de texture réellement livrés. */
export interface TextureFloorInput {
  readonly body: string;
  readonly layer: string;
  /**
   * Paliers livrés pour cette couche, DANS L'ORDRE DÉCLARÉ par le catalogue. L'ordre compte : cf.
   * `bootTierForFarLayer`.
   */
  readonly declared: readonly TextureQuality[];
  /** Octets de chaque palier livré, lus sur les fichiers. */
  readonly bytesByTier: Readonly<Partial<Record<TextureQuality, number>>>;
}

/**
 * Le palier qu'une couche VUE DE LOIN reçoit au démarrage — et pourquoi l'ORDRE DÉCLARÉ décide.
 *
 * `TextureSystem.chooseTextureQuality` n'a aucun palier dont le seuil de distance couvre la
 * distance 100 que `_loadAllTextures` passe (le plus permissif est `low`, à 80). Il tombe donc
 * dans son repli, qui prend le DERNIER palier déclaré (`[...resolutions].reverse().find(...)`).
 * Le démarrage ne demande donc le plancher que parce que le catalogue déclare ses résolutions du
 * plus GRAND au plus PETIT. Cette dépendance est réelle — un corps déclaré à l'envers enverrait son
 * 8k au démarrage — et elle a DÉJÀ un propriétaire : `config/catalogValidation.ts` refuse un ordre
 * croissant (« resolutions must be ordered from highest to lowest »), fail-fast au chargement du
 * catalogue. Le budget des textures ne recopie pas cette règle, il vérifie qu'elle tient toujours
 * (`src/config/startupBudget.test.ts`), parce qu'il en dépend.
 *
 * J'avais d'abord écrit ici que rien ne tenait cet ordre. C'était FAUX, et c'est ma propre
 * falsification qui l'a dit : la mutation « déclarer un corps à l'envers » est bien rouge, mais
 * elle échoue au chargement du catalogue, pas dans la garde de budget. Une garde rouge pour la
 * mauvaise raison ne prouve pas ce qu'on croit.
 */
export function bootTierForFarLayer(
  declared: readonly TextureQuality[]
): TextureQuality | null {
  return declared.length === 0 ? null : declared[declared.length - 1]!;
}

/** Ce qu'une couche préchargée coûte au démarrage, et si c'est bien son plancher qui est servi. */
export interface FloorTierLine {
  readonly body: string;
  readonly layer: string;
  /** Palier que le démarrage demande vraiment. */
  readonly tier: string;
  readonly bytes: number;
  /** Faux quand le démarrage demande autre chose que le plancher de l'échelle. */
  readonly isFloor: boolean;
}

/**
 * Budget des TEXTURES du démarrage : la somme du palier plancher de chaque couche que le
 * démarrage touche, plus les raffinements de première vue NOMMÉS ci-dessus.
 *
 * Trois conséquences, et ce sont elles qui font que cette garde ne peut pas pousser à dégrader :
 *
 *   1. ajouter un palier 2k, 4k ou 8k à un corps ne change PAS ce nombre, le démarrage ne le
 *      demandant pas ;
 *   2. rétrécir une texture ferait baisser le coût ET le plafond ensemble : cette garde
 *      n'achèterait rien, et `textureLadder.test.ts` le refuse de son côté ;
 *   3. un corps de plus fait monter ce nombre, et c'est légitime — la règle de parité veut qu'il
 *      ait ce que les autres ont. La garde s'ajuste d'elle-même au lieu de bloquer l'ajout.
 */
export function textureFloorBudget(inputs: readonly TextureFloorInput[]): {
  readonly bytes: number;
  readonly lines: readonly FloorTierLine[];
} {
  const lines = inputs.map((input) => {
    const tier = bootTierForFarLayer(input.declared);
    return {
      body: input.body,
      layer: input.layer,
      tier: tier ?? '(aucun palier livré)',
      bytes: tier ? (input.bytesByTier[tier] ?? 0) : 0,
      isFloor: tier === TEXTURE_FLOOR_TIER,
    };
  });
  return { bytes: lines.reduce((sum, line) => sum + line.bytes, 0), lines };
}

/** Un corps modélisé, et les niveaux de maillage livrés. */
export interface ModelFloorInput {
  readonly body: string;
  readonly shipped: readonly ModelQuality[];
  readonly bytesByQuality: Readonly<Partial<Record<ModelQuality, number>>>;
}

/**
 * Budget des MODÈLES : le niveau le plus léger de chaque corps modélisé, c'est-à-dire ce que le LOD
 * charge d'abord. DEPUIS GAL-ENGINE-HEADROOM-001 il ne part PLUS au démarrage de la vue d'ensemble
 * (`core/modelLod.MODEL_LOAD_DISTANCE`) : il part à l'approche du corps ou à l'adresse d'un corps
 * modélisé (profil `body-link`). Cette somme reste le COÛT D'UNE VISITE de tous ces corps, pas celui du
 * démarrage ; `e2e/startupBudget.spec.ts` affirme que la vue d'ensemble n'en demande aucun.
 *
 * Même dérivation que les textures, sur la règle de `core/modelLod` : « on charge d'abord le plus
 * léger ; le plus fin n'est téléchargé que si la caméra s'approche ASSEZ pour qu'il se voie ». Un
 * 4k ajouté ne coûte donc rien au démarrage. À la différence des textures, le repli de
 * `chooseModelQuality` trie explicitement par niveau : l'ordre de déclaration ne décide de rien.
 */
export function modelFloorBudget(inputs: readonly ModelFloorInput[]): {
  readonly bytes: number;
  readonly lines: readonly FloorTierLine[];
} {
  const lines = inputs.map((input) => {
    const quality =
      MODEL_QUALITY_ORDER.find((candidate) =>
        input.shipped.includes(candidate)
      ) ?? null;
    return {
      body: input.body,
      layer: 'shape',
      tier: quality ?? '(aucun niveau livré)',
      bytes: quality ? (input.bytesByQuality[quality] ?? 0) : 0,
      isFloor: quality === MODEL_FLOOR_QUALITY,
    };
  });
  return { bytes: lines.reduce((sum, line) => sum + line.bytes, 0), lines };
}

// ---------------------------------------------------------------------------
// FAMILLES À PLAFOND POSÉ : un nombre, sa mesure, sa marge et la raison de la marge.
// ---------------------------------------------------------------------------

/**
 * ÉPHÉMÉRIDES : 1 800 000 octets bruts pour la fenêtre de démarrage.
 *
 * MESURE, et elle a corrigé le chiffre que cette série citait depuis 17C. La fenêtre de démarrage
 * a été balayée sur TOUTE la couverture livrée (`src/config/startupBudget.test.ts` fait tourner
 * le VRAI service contre les VRAIS binaires du dépôt, via `core/horizonsTestFixture` : ce n'est
 * pas une re-dérivation du plan, c'est le chemin de production). Elle varie d'un facteur 80 :
 *
 *     1900-06-15      21 216 o   presque tout hors couverture
 *     1969-07-20     984 624 o   onze corps hors couverture, et la ligne d'Uranus dedans
 *     2015-06-15   1 709 040 o   PIRE CAS : la ligne de Neptune y tient, à elle seule 722 544 o
 *     2026-09-23     987 264 o   la date de référence du plan (17C en mesurait 987 168 dans un
 *                                navigateur : un échantillon d'écart, 96 octets)
 *     2099-12-01      57 888 o   bord de couverture : les fenêtres larges se réduisent d'elles-mêmes
 *
 * Les 987 168 octets de 17C sont donc un cas MOYEN, ni le pire ni un majorant : une adresse datée
 * de l'an 2000 (`?date=2000-01-01`) fait payer 1,71 Mo au démarrage, parce que la demi-période de
 * Neptune ne tient dans la couverture qu'entre 1982 et 2018 environ. Le piège 8 du plan — « une
 * date de mesure peut flatter la conception » — est donc confirmé, et dans le sens qui coûte.
 * C'est le PIRE cas qui est budgété : un budget posé sur la date du jour serait dépassé par un
 * simple lien daté, ce qui ferait rougir la garde pour une utilisation parfaitement normale.
 *
 * MARGE : +90 960 octets, soit +5,3 %. Mesurée elle aussi : sur le plateau 1982-2018 le total
 * oscille de 1 707 312 à 1 709 040 octets selon le jour (la grille de chaque fichier ne tombe pas
 * au même endroit), donc une marge de quelques milliers d'octets est déjà nécessaire pour ne pas
 * rougir un jour sur deux. Le reste couvre la croissance ORDINAIRE. Ce qui fait monter cette
 * famille n'est pas le code mais le CATALOGUE : une ligne d'orbite coûte une période entière, donc
 * 722 544 o pour Neptune, 368 496 pour Uranus, 332 832 pour Halley. Un seul corps à longue période
 * ajouté épuiserait la marge, et c'est VOULU : il faut alors regarder, et probablement prendre la
 * piste que 17C a identifiée sans la prendre — ne calculer que les lignes réellement VISIBLES,
 * qui retirerait à elle seule les 332 832 octets de Halley, dont l'orbite est éteinte par défaut.
 */
export const EPHEMERIS_STARTUP_BUDGET_BYTES = 1_800_000;

/**
 * JAVASCRIPT : 1 300 000 octets bruts pour tout ce que le démarrage exécute.
 *
 * MESURE. 1 221 328 octets bruts au 2026-09-26, lus dans `dist/` : la clôture des imports
 * STATIQUES depuis l'entrée (551 458 + 525 159 + 71 200 + 11 808) plus les six morceaux que le
 * démarrage importe dynamiquement (`BOOT_DYNAMIC_CHUNKS`, 61 703 octets). Sur le fil, en brotli,
 * cela fait 310 080 octets mesurés en production — d'où le rapport 0,25 écrit en tête de fichier.
 *
 * MARGE : +78 672 octets, soit +6,4 %. Elle est calibrée sur l'HISTOIRE mesurée de ce bundle,
 * pas au hasard : les trois phases précédentes l'ont fait grossir de 8 201 (17C), 4 087 (17D) et
 * 9 267 octets (17E). La marge couvre donc environ huit lots de cette taille. Au-delà, ce n'est
 * plus de la croissance ordinaire et quelqu'un doit regarder — ce qui est exactement le service
 * qu'un budget rend.
 *
 * RELEVÉ DE 1 300 000 À 1 305 000 le 2026-11-03 (ciel profond). La marge des lots du ciel réel avait
 * fondu à 448 octets, puis les noms des constellations l'ont réduite à ~50 côté CI (le build de la CI
 * pèse ~158 o de plus qu'en local). Le ciel profond ajoute au démarrage ce qui NE PEUT PAS se charger
 * à la demande : une case dans les réglages, son libellé et le crédit de la source, en quatre langues
 * (475 o mesurés), tandis que le fichier, les repères et les noms sont dans un morceau hors démarrage
 * (`NON_BOOT_CHUNKS`). +5 000 o couvrent une dizaine de cases de cette taille ; au-delà, regarder.
 *
 * RELEVÉ DE 1 305 000 À 1 306 000 le 2026-11-13 (décision du CTO, GAL-RELEASE-012-013-BUDGET-02),
 * pour la correction de la vitesse après une visite (GAL-PRODUCT-013). Mesuré sur l'arbre qui réunit
 * les deux PR en attente (#511 et #512), avec les variables VITE de la CI : 1 305 026 o, soit 26 o
 * AU-DELÀ de l'ancien plafond, alors que chaque PR passait seule (`main` 1 304 898 o ; #511 +39 o,
 * le texte anglais du dictionnaire, déjà dans le démarrage ; #512 +89 o, `borrowSpeed` et
 * `releaseSpeed` de `ui/playback`). La CI Linux avait mesuré les mêmes octets que le local pour #511
 * et #512 : l'écart de 158 o cité plus haut ne s'applique pas à ces deux mesures. Marge THÉORIQUE
 * après ce relevé : 974 o, calculée sur cette mesure et non encore relevée par la CI. Le budget reste
 * BLOQUANT (`pnpm budget:startup`) : +1 000 o couvrent la correction et un peu d'air, pas une
 * nouvelle fonction ; au-delà, alléger ou regarder.
 */
export const JAVASCRIPT_STARTUP_BUDGET_BYTES = 1_306_000;

/**
 * Les morceaux que le démarrage charge par import DYNAMIQUE, nommés avec leur raison.
 *
 * Ils ne sont pas dans la clôture statique de l'entrée, donc rien ne les y trouverait ; et ils
 * sont bel et bien demandés avant que le chargeur se masque (mesuré en production le 2026-09-26).
 * Les compter est la seule façon honnête de budgéter cette famille.
 *
 * Le pendant de cette liste est la garde qui compte : TOUT autre morceau de `dist/assets/*.js`
 * doit rester hors du démarrage. Cinq y sont aujourd'hui, et c'est délibéré (le résumé de
 * validation, le moteur de surfaces, le noyau SPK, les deux façades de fiches de surface) : si
 * l'un d'eux entrait dans la clôture statique, le budget s'en apercevrait au lieu de le subir.
 */
export interface BootDynamicChunk {
  /** Nom du morceau SANS son empreinte : `GLTFLoader`, pas `GLTFLoader-BuLyuW6a.js`. */
  readonly chunk: string;
  readonly reason: string;
}

/**
 * Les morceaux qui restent HORS du démarrage, nommés avec leur raison.
 *
 * Cette liste est le pendant de la précédente, et elle existe pour une raison précise : sans
 * elle, vider `BOOT_DYNAMIC_CHUNKS` ferait baisser le coût mesuré de 61 703 octets sans qu'aucune
 * garde ne rougisse — un budget qui compte moins que la réalité est pire qu'aucun budget. Avec les
 * deux, la partition de `dist/assets/*.js` est EXHAUSTIVE : tout morceau est dans la clôture
 * statique, déclaré dynamique au démarrage, ou déclaré hors démarrage. Un morceau neuf oblige donc
 * à trancher, et un morceau retiré d'une liste tombe dans le vide, où le script le voit.
 */
export const NON_BOOT_CHUNKS: readonly BootDynamicChunk[] = [
  {
    chunk: 'cometView',
    reason:
      "le cadrage qu'une visite demande au bloc des queues de comètes (`ui/cometView`, un seul objet) : partagé par le lecteur de visites (`tourPlayer`) et les blocs de fiche (`cardBlocks`), donc sorti en morceau commun par le bundler. Chargé avec l'un d'eux, jamais au démarrage.",
  },
  {
    chunk: 'lateWorlds',
    reason:
      "l'index des mondes tardifs et ce qui les fait entrer au catalogue : demandé par `config/worldsOnDemand` à la première ouverture de la palette ou des Réglages, ou pour un nom que le démarrage ne connaît pas (lien direct, visite). Jamais au démarrage ordinaire ; le profil `late-link` le compte.",
  },
  {
    chunk: 'hyperionTumble',
    reason:
      "les orientations d'Hypérion pendant ses deux périodes mesurées (2026-12-28), une toutes les six heures : importées par `ui/tumbleBlock` quand la fiche d'Hypérion s'ouvre, pour ce corps seul. Jamais au démarrage.",
  },
  {
    chunk: 'textureCancellation',
    reason:
      "le transport ANNULABLE d'une texture (prototype GAL-TEXTURE-CANCELLATION-001) : suivi des demandeurs d'une requête partagée et lecture `fetch` + URL d'objet, importés par `TextureSystem.loadTexture` à la première requête de LOD portant un signal. Jamais au démarrage.",
  },
  {
    chunk: 'proceduralRing',
    reason:
      "le profil radial d'un anneau GÉNÉRÉ depuis une structure publiée (prototype GAL-PLANETARY-RINGS-001) : calcul pur `core/ringProfile`, données `config/ringStructures` et texture, importés par `CelestialObject._loadRing` seulement pour un corps dont `ring.profile` est déclaré. Jamais au démarrage.",
  },
  {
    chunk: 'ringStructures',
    reason:
      "les mesures publiées des anneaux (`config/ringStructures`), partagées par `proceduralRing` et `denseRing` (l'anneau d'Hauméa y lit son occultation). Elles partent avec eux, jamais au démarrage.",
  },
  {
    chunk: 'denseRing',
    reason:
      "les anneaux de Saturne, de Neptune, d'Hauméa et de Quaoar rendus depuis des mesures (`config/measuredRing`) : profil d'opacité de Voyager 2 (`config/ringProfileSaturn.json`), albédo calé sur Hubble (`config/ringPhotometry`), éclat et arcs de Neptune, occultations d'Hauméa et de Quaoar, lumière (`core/denseRing`) et nuanceur, importés par `CelestialObject._buildProceduralRing` seulement pour une structure qui déclare `measured`, une fois la rafale du démarrage passée.",
  },
  {
    chunk: 'dustRing',
    reason:
      "l'anneau de POUSSIÈRE rendu par diffusion angulaire (GAL-DUST-RINGS-001) : la table de fonction de phase de Brooks et al. 2004 (`config/ringPhaseJupiterMain.json`), `core/ringScattering` et le nuanceur chaîné sur le matériau d'anneau, importés par `CelestialObject._buildProceduralRing` seulement pour une structure qui déclare `scattering`. Jamais au démarrage.",
  },
  {
    chunk: 'labPanel',
    reason:
      "le laboratoire scientifique (2026-12-02, GAL-SCIENCE-LAB-001) : la coque (panneau, onglets, choix des mondes), le registre des expériences, les composants partagés et la feuille de style, importés par `ui/labLauncher` au premier clic sur `#lab-trigger` ou sur le bouton d'une fiche. Ni le démarrage ni une fiche ouverte ne le chargent.",
  },
  {
    chunk: 'labExperiments',
    reason:
      "le registre des expériences du laboratoire (GAL-PRODUCT-COHERENCE-001) : il sert aussi la recherche (`ui/paletteSearch`, morceau chargé à la première frappe utile), donc le bundler l'a séparé du panneau. Jamais au démarrage.",
  },
  {
    chunk: 'labShared',
    reason:
      'les composants partagés des expériences du laboratoire (GAL-PRODUCT-COHERENCE-001), séparés du panneau pour la même raison que le registre. Jamais au démarrage.',
  },
  {
    chunk: 'labGravityView',
    reason:
      "l'expérience « Gravité » du laboratoire (GAL-SCIENCE-LAB-001) : la vue (commandes, scène de chute, cartes), importée par le registre `ui/labExperiments` quand l'onglet est montré. Jamais au démarrage.",
  },
  {
    chunk: 'labScaleView',
    reason:
      "l'expérience « Échelles » du laboratoire (GAL-SCIENCE-LAB-001) : la vue (taille commune, rapports, distances datées), importée par le registre quand l'onglet est montré. Jamais au démarrage.",
  },
  {
    chunk: 'labOrbitView',
    reason:
      "l'expérience « Orbites » du laboratoire (GAL-SCIENCE-LAB-001) : la vue (vue de dessus, horloge propre, courbe de l'angle résonant), importée par le registre quand l'onglet est montré. Jamais au démarrage.",
  },
  {
    chunk: 'labGravityModel',
    reason:
      "le calcul de l'expérience « Gravité » (`core/labGravityModel`, GAL-SCIENCE-LAB-001), partagé par sa vue et par le bloc « Laboratoire » de la fiche (éligibilité) : il part avec l'un ou l'autre, jamais au démarrage.",
  },
  {
    chunk: 'labScaleModel',
    reason:
      "le calcul de l'expérience « Échelles » (`core/labScaleModel`, GAL-SCIENCE-LAB-001), partagé par la vue des échelles et par la vue orbitale (UA en km) : il part avec l'une ou l'autre, jamais au démarrage.",
  },
  {
    chunk: 'labLightView',
    reason:
      "l'expérience « Lumière et éclipses » du laboratoire (GAL-SCIENCE-LAB-002) : la vue (quatre schémas synchronisés, cartes, bande de rareté), importée par le registre quand l'onglet est montré. Jamais au démarrage.",
  },
  {
    chunk: 'labEnergyView',
    reason:
      "l'expérience « Énergie stellaire et habitabilité » du laboratoire (GAL-SCIENCE-LAB-002) : la vue (axe des distances, flux, cartes, planètes d'une étoile de l'archive lue à la demande), importée par le registre quand l'onglet est montré. Jamais au démarrage.",
  },
  {
    chunk: 'labAtmosphereView',
    reason:
      "l'expérience « Profils atmosphériques » du laboratoire (GAL-ATMOSPHERE-SCIENCE-002) : la vue, son dessin SVG et ses formats, importée par le registre quand l'onglet est montré. Jamais au démarrage.",
  },
  {
    chunk: 'citationLinks',
    reason:
      "la mise en forme des références cliquables (`ui/citationLinks`) : partagée par la fiche (`cardBlocks`) et par l'expérience « Profils atmosphériques » du laboratoire (GAL-ATMOSPHERE-SCIENCE-002), donc séparée des deux par le bundler. Jamais au démarrage.",
  },
  {
    chunk: 'habitableZone',
    reason:
      "la zone habitable de Kopparapu et al. 2014 (`core/habitableZone`, GAL-UNIVERSE-009) : partagée par l'exploration d'un système (`ui/systemExplorer`) et par l'expérience « Énergie stellaire » du laboratoire (GAL-SCIENCE-LAB-002), donc séparée de l'un et de l'autre par le bundler. Jamais au démarrage.",
  },
  {
    chunk: 'labUnits',
    reason:
      "la conversion des distances et des durées du laboratoire en unités de l'interface (`core/labUnits`, GAL-SCIENCE-LAB-001), partagée par les expériences « Gravité » et « Lumière et éclipses » (GAL-SCIENCE-LAB-002) : séparée des deux par le bundler. Jamais au démarrage.",
  },
  {
    chunk: 'stellarPermalink',
    reason:
      "l'adresse d'une vue stellaire (`ui/stellarPermalink`) : partagée par la vue du voisinage, l'exploration d'un système, son enveloppe du ciel et la visite guidée, donc séparée de chacune par le bundler. Jamais au démarrage.",
  },
  {
    chunk: 'labOrbitModel',
    reason:
      "le calcul de l'expérience « Orbites » (`core/labOrbitModel`, GAL-SCIENCE-LAB-001), partagé par sa vue et par le bloc « Laboratoire » de la fiche (liste des corps de la résonance) : il part avec l'un ou l'autre, jamais au démarrage.",
  },
  {
    chunk: 'cloudShell',
    reason:
      "les nuages régionaux (2026-11-24, GAL-EARTH-CLOUD-REGIONAL-001) : le second moteur de tuiles posé sur la coque des nuages, sa façade d'hôte et son matériau, importés par `ui/surfacePanel` avec le moteur d'imagerie, donc seulement quand la caméra approche la Terre. Ni le démarrage ni une vue lointaine ne le chargent.",
  },
  {
    chunk: 'skyLook',
    reason:
      "« regarder le ciel » près du sol (2026-11-28, GAL-EARTH-ATMOSPHERE-003) : le curseur de visée, importé par `ui/surfacePanel` la première fois que le cadrage d'horizon devient fort (caméra près du sol d'un corps), jamais au démarrage ni de loin.",
  },
  {
    chunk: 'stellarVisit',
    reason:
      "la visite guidée du voisinage solaire (2026-11-24, GAL-UNIVERSE-005) : le panneau, les sept arrêts avec leurs quatre langues et le calcul des nombres depuis `neighbours.json` et `exoplanets.json`, importé par `ui/stellarView` au premier clic sur « Visite guidée » ou à l'ouverture d'une adresse `visit=`. Ni le démarrage ni la vue sans visite ne le chargent.",
  },
  {
    chunk: 'systemExplorer',
    reason:
      "l'exploration d'un système stellaire (GAL-UNIVERSE-006) : la scène du système (`components/stellar/SystemScene`), le modèle (`core/exoplanetSystems`), la fiche, la liste, le tableau de comparaison et les contrôles, importés par `ui/stellarView` au premier clic sur « Explorer ce système » ou à l'ouverture d'une adresse `explore=1`. Ni le démarrage ni la vue du voisinage sans exploration ne le chargent ; les paquets `public/assets/sky/systems/NN.json` (~32 Ko chacun) ne sont lus qu'alors.",
  },
  {
    chunk: 'transitPanel',
    reason:
      "le panneau « transit et phase » de la fiche d'une planète (2026-12-06, GAL-TRANSIT-PHASE-001) : l'éphéméride (`core/transitEphemeris`), la phase, les transits les plus proches vus de la Terre, la géométrie et la courbe de lumière MODÈLE, importé par `ui/systemExplorer` à la première fiche d'une planète qui porte un bloc de transit. Ni le démarrage ni l'exploration d'un système sans planète à transit ne le chargent.",
  },
  {
    chunk: 'systemView',
    reason:
      "l'enveloppe de l'exploration d'un système choisi dans le CIEL (GAL-UNIVERSE-007) : rendu prêté, masque, adresse `view=system&host=`, historique ; importée par `ui/skyLayerControls` au premier « Explorer ce système » de la fiche d'un système, ou pour une adresse `view=system`. Jamais au démarrage.",
  },
  {
    chunk: 'exoplanetSystems',
    reason:
      "le modèle des systèmes (`core/exoplanetSystems`, GAL-UNIVERSE-006 et 007), partagé par l'exploration (`ui/systemExplorer`) et son enveloppe du ciel (`ui/systemView`) : il part avec l'une ou l'autre, jamais au démarrage.",
  },
  {
    chunk: 'spectralColour',
    reason:
      "la couleur indicative d'un type spectral (GAL-UNIVERSE-007), partagée par la scène du voisinage et celle d'un système, sortie de `NeighbourhoodScene` pour qu'une exploration ouverte depuis le ciel ne télécharge pas la scène du voisinage. Jamais au démarrage.",
  },
  {
    chunk: 'exoplanetMethods',
    reason:
      "la table des méthodes de découverte de l'archive (GAL-UNIVERSE-006), partagée par la fiche d'un système du ciel (`ui/exoplanetCard`) et l'exploration d'un système (`ui/systemExplorer`) : elle part avec l'un ou l'autre, jamais au démarrage.",
  },
  {
    chunk: 'tourClearance',
    reason:
      "l'espace que la visite guidée prend en bas de l'écran (2026-11-24, GAL-SATELLITE-TRACKING-001) : un petit module partagé par le lecteur de visites et le panneau d'imagerie de surface, tous deux chargés à la demande, donc sorti du démarrage avec eux.",
  },
  {
    chunk: 'gazetteerOverlay',
    reason:
      "les noms de la surface (2026-12-28) : choix des noms à écrire, placement et dessin, importés par `ui/gazetteerOnDemand` quand la caméra passe sous `GAZETTEER_LOAD_RADII` rayons d'un monde qui porte des noms. La couche ne faisait rien au-dessus de ce seuil, et les fichiers de noms étaient déjà demandés à l'approche.",
  },
  {
    chunk: 'surfacePanel',
    reason:
      "le panneau d'imagerie de surface (2026-11-24, GAL-SATELLITE-TRACKING-001) : réglages, bandeau de provenance et pilotage du moteur de tuiles, importé par `ui/surfacePanelOnDemand` quand la caméra passe sous `SURFACE_PANEL_LOAD_RADII` rayons d'un corps, à l'ouverture des réglages ou au choix d'un fond par une visite. Il ne faisait rien au-dessus de ce seuil, et ses données (jeux de tuiles, relief) étaient déjà des morceaux à part.",
  },
  {
    chunk: 'earthEventsModule',
    reason:
      "les événements terrestres (2026-11-17, GAL-PERF-001B-02) : couches USGS et NASA EONET, canvas d'instrument, panneau et réglage des étiquettes, importés par `ui/earthEventsLauncher` au premier survol, focus ou clic sur `#earth-events-trigger`. Le survol ne charge que le fichier : rien n'est monté, aucune requête scientifique ne part avant qu'une couche soit cochée.",
  },
  {
    chunk: 'astronomicalEvents',
    reason:
      "le panneau des événements astronomiques (2026-11-16, GAL-PERF-001B-01) : construction du panneau et calcul des huit prochains événements, importé par `ui/astronomicalEventsLauncher` au premier clic sur `#events-trigger`. Les calculs (`core/astronomicalEvents`) restent dans le démarrage : les visites et les pages d'éclipse les utilisent.",
  },
  {
    chunk: 'capture',
    reason:
      "la capture d'image (2026-11-15, GAL-PERF-001A) : cartouche, crédit et téléchargement PNG, importée par `ui/captureButton` au premier clic sur « Capturer cette vue ». Le lanceur reste au démarrage, le clic est consommé par lui, un échec de chargement est annoncé.",
  },
  {
    chunk: 'offlineData',
    reason:
      "la section « Hors ligne » des réglages (2026-11-15, GAL-PERF-001A) : lecture du magasin d'éphémérides, boutons Préparer et Libérer, importée par `ui/offlineDataLauncher` à la première ouverture des réglages (clic sur `#settings-trigger`).",
  },
  {
    chunk: 'webxr',
    reason:
      "le cycle de vie d'une session VR (2026-11-15, GAL-PERF-001A) : contrôleurs, locomotion, sélection, panneau d'information, importé par `ui/webxrLauncher` SEULEMENT sur un appareil où `isSessionSupported('immersive-vr')` est vrai (jamais sur Safari/iOS ni sans casque). La demande de session reste synchrone dans le clic, pour garder le geste utilisateur.",
  },
  {
    chunk: 'webxrTourMenu',
    reason:
      "les visites guidées dans le menu du casque (2026-12-07, GAL-XR-TOUR-ENTRY-001) : logique de pages, démarrage par le lecteur existant, importée par `ui/webxr` au DÉBUT d'une session immersive seulement (jamais à la détection de la VR, jamais au démarrage).",
  },
  {
    chunk: 'webxrTime',
    reason:
      "la vitesse du temps et les mains dans le casque (2026-12-30, lot 8) : stick et boutons de la manette droite, panneau de vitesse, sphères des articulations, importée par `ui/webxr` au DÉBUT d'une session immersive seulement (jamais à la détection de la VR, jamais au démarrage).",
  },
  {
    chunk: 'xrTourBridge',
    reason:
      "le pont entre le lecteur de visites et la session immersive (2026-12-05, GAL-IMMERSIVE-EXPLORATION-003) : un objet sans dépendance, partagé par `ui/tourPlayer` et `ui/webxr`, donc extrait en morceau à part ; il part avec l'un ou l'autre, jamais au démarrage.",
  },
  {
    chunk: 'guidedTour',
    reason:
      "la découverte de premier passage (2026-11-15, GAL-PERF-001A) : bulles ancrées et bouton de relance du popover d'aide, importée par `ui/tourLaunchers` tout de suite pour un premier passage, sinon à la première ouverture de l'aide.",
  },
  {
    chunk: 'tourPlayer',
    reason:
      "les visites scénarisées (2026-11-15, GAL-PERF-001A) : lecteur, moteur et résolution de date, importés par `ui/tourLaunchers` à la première ouverture de l'aide, ou tout de suite pour `?tour=`. Depuis GAL-TOUR-SCALE-001 il porte aussi le catalogue léger (identifiant et titre en quatre langues) que le sélecteur affiche avant toute ouverture.",
  },
  {
    chunk: 'meteorLayer',
    reason:
      "la couche des pluies de météores (2026-11-03) : radiants (`MeteorRadiants`), noms et calendrier d'activité (`core/meteors`, longitude solaire par Astronomy Engine), importée par `ui/skyLayerControls` à la première activation de la case « Pluies de météores », éteinte au démarrage. Elle lit `sky/meteors.json` une seule fois.",
  },
  {
    chunk: 'satelliteLayer',
    reason:
      'la couche des satellites (2026-11-03) : SGP4 (`satellite.js` 6.0.2, JavaScript pur : la 7 embarque du WebAssembly à `await` de haut niveau que le build PWA refuse), propagation et peinture 2D des stations et des satellites brillants, importée par `ui/satelliteToggle` à la première activation de la case « Satellites en orbite », éteinte au démarrage.',
  },
  {
    chunk: 'skyLayerControls',
    reason:
      'les commandes des couches du ciel (lot 36) : ce que font les cases et les boutons de `ui/skyLayerToggles`, importées au premier geste sur l’un d’eux ou par une adresse `view=`.',
  },
  {
    chunk: 'labTransitView',
    reason:
      'l’expérience « Devant le Soleil » du laboratoire (lot 65), importée par `ui/labExperiments` à l’ouverture de son onglet.',
  },
  {
    chunk: 'transitStage',
    reason:
      'le cadre où une visite rejoue un passage devant le Soleil (lot 65), importé par l’étape `showTransit`.',
  },
  {
    chunk: 'sunTransitView',
    reason:
      'le dessin du disque du Soleil et de la planète (lot 65), partagé par le laboratoire et la visite.',
  },
  {
    chunk: 'sunSpots',
    reason:
      'la lecture du relevé des taches du Soleil, partagée depuis le lot 65 par les blocs de la fiche, une visite et « Devant le Soleil ».',
  },
  {
    chunk: 'labTripView',
    reason:
      'l’expérience « Partir vers une autre planète » du laboratoire (lot 39), importée par `ui/labExperiments` à l’ouverture de son onglet.',
  },
  {
    chunk: 'labSkyView',
    reason:
      'l’expérience « Le ciel d’un lieu » du laboratoire (lot 37), importée par `ui/labExperiments` à l’ouverture de son onglet ou depuis le bouton d’un lieu.',
  },
  {
    chunk: 'roverRoutes',
    reason:
      'la lecture d’une route de rover ou des pas d’un astronaute (lots 41 et 44), partagée par sa couche `ui/roverRoutesLayer`, les blocs de la fiche et le lecteur de visites : aucun n’est du démarrage.',
  },
  {
    chunk: 'heightSample',
    reason:
      'l’altitude d’un point du relief, partagée depuis le lot 41 par la mesure au sol `ui/surfaceMeasure` et la route d’un rover : toutes deux importées à la demande.',
  },
  {
    chunk: 'roverRoutesLayer',
    reason:
      'les routes des rovers sur Mars et les pas d’Apollo (lots 41 et 44), dessinés en 2D, importées par `ui/roverRoutesToggle` à la première demande (la case, une fiche, une visite), éteintes au démarrage.',
  },
  {
    chunk: 'frontierView',
    reason:
      'les noms des vues de frontières et des six boucliers magnétiques (lots 36 et 40), partagés par la couche `ui/frontierLayer` et le bouton de la fiche `ui/labBlock` : aucun des deux n’est du démarrage.',
  },
  {
    chunk: 'instrumentCanvas',
    reason:
      'la toile, la carte et le cadrage des couches peintes à plat, partagés par `ui/frontierLayer`, `ui/stoneOrbitLayer` et `ui/quakeLayer` : aucune des trois n’est du démarrage.',
  },
  {
    chunk: 'globeMarks',
    reason:
      'les points, les cercles et les noms peints sur un globe, partagés par `ui/quakeLayer` et `ui/volcanoLayer` : aucune des deux n’est du démarrage.',
  },
  {
    chunk: 'sunFlareLayer',
    reason:
      'les éruptions du jour marquées sur le Soleil (lot 60), importées par le bloc de la fiche et par une visite qui les montre.',
  },
  {
    chunk: 'ancientEarthLayer',
    reason:
      'la Terre d’autrefois et les bords des plaques (lot 63), importés par les blocs de la fiche et par une visite qui les montre.',
  },
  {
    chunk: 'tourGlobeSteps',
    reason:
      'les étapes d’une visite qui dessinent sur un globe, demandées par le lecteur à la première.',
  },
  {
    chunk: 'greyImage',
    reason:
      'la coque de mesures et la lecture de ses images (lots 73 et 74), partagées par les cartes de la Lune et de la Terre.',
  },
  {
    chunk: 'inkShell',
    reason:
      'la coque d’une carte de mesures (lots 73 à 76), partagée par les couches qui en posent une sur un globe ; aucune au démarrage.',
  },
  {
    chunk: 'heightText',
    reason:
      'une hauteur en mètres ou en pieds, partagée par le niveau de la mer et le fond des océans (lot 82).',
  },
  {
    chunk: 'filmicInk',
    reason:
      'la couleur d’une donnée avant la courbe du rendu, partagée par les coques de cartes et la foule en orbite (lot 85).',
  },
  {
    chunk: 'beltLayer',
    reason:
      'la ceinture d’astéroïdes et ses vides (lot 89), importé par un bloc de la fiche du Soleil et par une visite.',
  },
  {
    chunk: 'forestLayer',
    reason:
      'les forêts perdues depuis 2001, par cause (lot 87), importé par un bloc de la fiche de la Terre et par une visite.',
  },
  {
    chunk: 'ozoneLayer',
    reason:
      'le trou dans la couche d’ozone depuis 1979 (lot 86), importé par un bloc de la fiche de la Terre et par une visite.',
  },
  {
    chunk: 'orbitCrowdLayer',
    reason:
      'tout ce qui tourne autour de la Terre depuis 1957 (lot 85), importé par un bloc de la fiche de la Terre et par une visite.',
  },
  {
    chunk: 'nightLightsLayer',
    reason:
      'les lumières de la nuit depuis 1992 (lot 84), importées par un bloc de la fiche de la Terre et par une visite.',
  },
  {
    chunk: 'redSpot',
    reason:
      'les largeurs de la Grande Tache rouge (lot 83), partagées par la couche, le bloc de Jupiter et les étapes de visite.',
  },
  {
    chunk: 'redSpotLayer',
    reason:
      'la mesure posée sur la Grande Tache rouge (lot 83), importée par un bloc de la fiche de Jupiter et par une visite.',
  },
  {
    chunk: 'oceanFloorLayer',
    reason:
      'le fond des mers et la mer qui baisse (lot 82), importés par un bloc de la fiche de la Terre et par une visite qui les montre.',
  },
  {
    chunk: 'rainLayer',
    reason:
      'les bassins et le chemin de la pluie (lot 81), importés par un bloc de la fiche de la Terre et par une visite qui les montre.',
  },
  {
    chunk: 'peopleLayer',
    reason:
      'un point par million de personnes (lot 80), importé par un bloc de la fiche de la Terre et par une visite qui le montre.',
  },
  {
    chunk: 'travellerLayer',
    reason:
      'les voyages des animaux (lot 79), importés par un bloc de la fiche de la Terre et par une visite qui les montre.',
  },
  {
    chunk: 'gravityLayer',
    reason:
      'la pesanteur de la Lune et de Mars (lot 78), importée par un bloc de la fiche et par une visite qui la montre.',
  },
  {
    chunk: 'driftLayer',
    reason:
      'les bouteilles à la mer (lot 77), importées par un bloc de la fiche et par une visite qui les lance.',
  },
  {
    chunk: 'PlainMapShell',
    reason:
      'le fond de carte uni de la Terre (lot 76), sous les boussoles et sous les bouteilles.',
  },
  {
    chunk: 'magneticLayer',
    reason:
      'le pôle magnétique et les boussoles (lot 76), importés par un bloc de la fiche et par une visite qui les montre.',
  },
  {
    chunk: 'seaIceLayer',
    reason:
      'la banquise depuis 1979 (lot 75), importée par un bloc de la fiche et par une visite qui la montre.',
  },
  {
    chunk: 'warmingLayer',
    reason:
      'la Terre qui se réchauffe (lot 74), importée par un bloc de la fiche et par une visite qui la montre.',
  },
  {
    chunk: 'moonHeatLayer',
    reason:
      'la température du sol de la Lune (lot 73), importée par un bloc de la fiche et par une visite qui la montre.',
  },
  {
    chunk: 'dustDevilLayer',
    reason:
      'les tourbillons de Mars (lot 72), importés par un bloc de la fiche et par une visite qui les montre.',
  },
  {
    chunk: 'launchLayer',
    reason:
      'les bases de lancement (lot 71), importées par un bloc de la fiche et par une visite qui les montre.',
  },
  {
    chunk: 'seaLevelLayer',
    reason:
      'la mer plus basse ou plus haute (lot 70), importée par un bloc de la fiche et par une visite qui la montre.',
  },
  {
    chunk: 'eruptionLayer',
    reason:
      'les grandes éruptions de la Terre (lot 69), importées par un bloc de la fiche et par une visite qui les montre.',
  },
  {
    chunk: 'lightningLayer',
    reason:
      'la foudre de la Terre et de Jupiter (lot 68), importée par les blocs de la fiche et par une visite qui la montre.',
  },
  {
    chunk: 'tsunamiLayer',
    reason:
      'les tsunamis et les grands séismes (lot 67), peints en 2D, importés par les blocs de la fiche et par une visite qui les montre.',
  },
  {
    chunk: 'iceJetLayer',
    reason:
      'les jets des mondes glacés (lot 66), peints en 2D, importés par les blocs de la fiche et par les visites qui les montrent.',
  },
  {
    chunk: 'newCraterLayer',
    reason:
      'les cratères neufs de Mars (lot 64), peints en 2D, importés par les blocs de la fiche et par une visite qui les montre.',
  },
  {
    chunk: 'moonFlashLayer',
    reason:
      'les éclairs d’impact sur la Lune (lot 62), peints en 2D, importés par les blocs de la fiche et par une visite qui les montre.',
  },
  {
    chunk: 'volcanoLayer',
    reason:
      'les volcans actifs de Io (lot 56), peints en 2D, importés par les blocs de la fiche et par une visite qui les montre.',
  },
  {
    chunk: 'quakeLayer',
    reason:
      'les séismes de la Lune et de Mars (lot 54), peints en 2D, importés par les blocs de la fiche et par une visite qui les montre.',
  },
  {
    chunk: 'stoneOrbitLayer',
    reason:
      'les chemins des pierres filmées (lot 53), peints en 2D, et leur carte, importés par `ui/stoneOrbits` à la première demande (la fiche de la Terre, la couche des météorites, une visite).',
  },
  {
    chunk: 'frontierLayer',
    reason:
      'les frontières du Système solaire (lots 36 et 40) : points de Lagrange, bulle du vent solaire, nuage d’Oort et boucliers magnétiques peints en 2D, et leur carte, importées par `ui/frontierToggle` à la première activation de la case ou par une visite, éteintes au démarrage.',
  },
  {
    chunk: 'deepSkyLayer',
    reason:
      'la couche du ciel profond (2026-11-03) : repères et noms des objets NGC/IC, importée par `ui/skyLayerControls` à la première activation de la case « Objets du ciel profond », éteinte au démarrage.',
  },
  {
    chunk: 'neighbourLayer',
    reason:
      'la couche des étoiles voisines (GAL-UNIVERSE-001) : repères (`NeighbourMarkers`) et noms avec leur distance, importée par `ui/skyLayerControls` à la première activation de la case « Étoiles voisines », éteinte au démarrage. Elle lit `sky/neighbours.json` une seule fois.',
  },
  {
    chunk: 'neighbourCard',
    reason:
      "la fiche d'une étoile voisine et sa recherche (GAL-UNIVERSE-001) : importées par `ui/skyLayerControls` à la première activation de la case « Étoiles voisines », éteinte au démarrage. Elle porte ses phrases dans `dict-card-*` et attend `loadDeferredMessages()`.",
  },
  {
    chunk: 'neighbours',
    reason:
      "la lecture pure du fichier des étoiles voisines (`core/neighbours` : regroupement, distances, alias), partagée par `neighbourLayer`, `neighbourCard` et `NeighbourMarkers`, des morceaux hors démarrage : Rollup en fait un morceau commun qui ne se charge qu'avec eux.",
  },
  {
    chunk: 'stellarView',
    reason:
      "le voisinage solaire en 3D (GAL-UNIVERSE-002) : interface, contrôles et scène Three.js des étoiles voisines en parsecs (`NeighbourhoodScene`, `core/stellarSpace`), importée par `ui/skyLayerControls` au premier clic sur « Voisinage solaire en 3D » ou sur le bouton d'une fiche d'étoile, jamais au démarrage. Une seule boucle et un seul renderer : le rendu de remplacement est posé dans `AnimationSystem`.",
  },
  {
    chunk: 'GLTFLoader',
    reason:
      "le chargeur glTF COMPLET de three : depuis GAL-ENGINE-CAPACITY-002 il ne sert plus que les modèles de sondes de l'inspecteur 3D (Draco, WebP, à la demande) et, en repli, un modèle de forme qui sortirait du sous-ensemble que lit `components/celestial/shapeGlb` (aucun des 58 fichiers livrés, vérifié par `shapeGlb.test.ts`). Aucun profil de démarrage ne le charge plus.",
  },
  {
    chunk: 'shapeGlb',
    reason:
      "le lecteur des modèles de forme (GAL-ENGINE-CAPACITY-002) : les corps irréguliers gardent leur sphère tant qu'ils sont à plus de `MODEL_LOAD_DISTANCE` rayons, et leur maillage (donc ce lecteur) part quand la caméra franchit ce seuil ou qu'on cible le corps (`CelestialObject.prepareForApproach`, via `components/celestial/shapeModelLoader`). Un démarrage sur `/bennu/` ou `?body=` d'un de ces corps le charge : profil `body-link`. Il remplace le chargeur glTF complet (44 729 octets), qu'il égale fichier par fichier sur le sous-ensemble livré.",
  },
  {
    chunk: 'craftFrame',
    reason:
      "le chargeur des modèles d'engins (lecture glTF, décodeur Draco JavaScript, libération) et leur cadre (2026-12-31 : `components/craft/craftFrame`, `core/craftFraming`, `core/craftView`), partagés par l'inspection 3D (`craftInspector`) et la présence dans la scène (`craftPresence`), donc extraits en morceau commun par le bundler, qui le nommait `craftLoader` avant le cadre. Importé seulement par ces deux morceaux, jamais par le démarrage.",
  },
  {
    chunk: 'craftPresence',
    reason:
      "la présence d'un engin dans la scène astronomique (GAL-SPACECRAFT-EXPLORATION-001) : session, chargement annulable du modèle (le chargeur Draco partagé avec l'inspection), pose du modèle sur l'ancre, lumière, bandeau et feuille de style, importée par `MainSolarSystemApp` au premier engin ciblé (ou par le suivi de l'ISS). Le fichier du modèle, lui, ne part que sous 2 000 rayons de présentation ou sur la commande « Approcher ». Rien au démarrage.",
  },
  {
    chunk: 'craftInspector',
    reason:
      "l'inspection 3D d'un engin (GAL-OBJECT-IMMERSION-001) : interface, contrôles et scène Three.js (`CraftScene`, décodeur Draco JavaScript chargé à part comme fichier servi), importée par `MainSolarSystemApp` (`openCraft`) au premier clic sur « Inspecter en 3D » d'une fiche de sonde ou du bouton de l'ISS. Rien au démarrage.",
  },
  {
    chunk: 'craftModels',
    reason:
      "le registre des modèles d'engins (GAL-OBJECT-IMMERSION-001 : `config/craftModels`, `registry/craft/models.json` et `files.json`), partagé par le bloc de fiche et l'inspecteur, deux morceaux hors démarrage.",
  },
  {
    chunk: 'craftPayloadIndex',
    reason:
      "les instruments des engins que le PDS n'archive pas (`config/craftPayloadIndex.json`, lot 32) : demandé par `config/instruments` seulement quand la fiche, le journal ou l'inspection d'un tel engin s'ouvre. Jamais au démarrage.",
  },
  {
    chunk: 'instruments',
    reason:
      "la lecture de l'archive PDS d'une sonde (`config/instruments`), importée par le bloc « Instruments » de la fiche et par l'inspection 3D d'un engin, deux morceaux hors démarrage : elle devient un morceau à part parce qu'ils sont deux à la partager.",
  },
  {
    chunk: 'stellarMask',
    reason:
      "le masquage des éléments de la scène solaire (`ui/stellarMask`) partagé par la vue du voisinage solaire et l'inspection 3D d'un engin, deux morceaux hors démarrage.",
  },
  {
    chunk: 'cloudComplement',
    reason:
      "le comblement des coins noirs de fauchée d'une image MODIS par l'autre instrument MODIS du même jour (GAL-CLOUD-VISUAL-001 : `ui/cloudComplement` et `core/cloudComposite`), importé par `ui/realtimeClouds` à la première image de nuages demandée, jamais au démarrage. Il ne s'exécute que pour une image MODIS : VIIRS, quand il publie, n'y passe pas.",
  },
  {
    chunk: 'skyLabels',
    reason:
      "le noyau des noms 2D écrits sur le ciel (projection, évitement, boucle d'images), partagé par `constellationNames` et `deepSkyLayer`, deux morceaux hors démarrage : Rollup en fait un morceau commun.",
  },
  {
    chunk: 'constellationNames',
    reason:
      'les noms des constellations (2026-11-03), couche 2D : importée par `ui/skyLayerControls` à la première activation des figures, éteintes au démarrage. Elle lit `sky/constellations.json` (déjà en cache HTTP) et ne pèse rien au premier affichage.',
  },
  {
    chunk: 'exoplanets',
    reason:
      "les constantes et la conversion de ligne de `core/exoplanets`, partagées par `ExoplanetHosts` et `exoplanetCard`, deux morceaux hors démarrage : Rollup en fait un morceau commun que `SolarSystemApp` n'appelle qu'à la lecture du fichier d'exoplanètes, après le premier affichage.",
  },
  {
    chunk: 'SkyCenteringView',
    reason:
      "le centrage de l'écran sur un objet du ciel (2026-11-04) : importé par `ui/cardCentering` à la première ouverture d'une fiche d'objet du ciel (ciel profond ou exoplanètes), jamais au démarrage, et branché tout seul sur la caméra : `CameraSystem` n'en sait rien. Sorti de `CameraSystem`, où ses points d'accroche faisaient dépasser le plafond (1 305 149 octets mesurés en CI).",
  },
  {
    chunk: 'opticalZoom',
    reason:
      'le curseur de zoom optique et son échelle logarithmique (`core/opticalZoomScale`), propres au mode Exploration : chargé à la première entrée dans ce mode (2026-11-07), jamais au démarrage.',
  },
  {
    chunk: 'cardCentering',
    reason:
      "la fonction partagée par les fiches du ciel profond et des exoplanètes (2026-11-04) : elle ne fait que lire l'ancre et charger `SkyCenteringView` à la première ouverture d'une fiche. Morceau de la couche, activé par un réglage, jamais au démarrage.",
  },
  {
    chunk: 'eventLabel',
    reason:
      "le nom d'un événement céleste (GAL-OBSERVATION-001), partagé par le panneau des événements et le bloc « Poursuivre l'observation » de la fiche, deux morceaux hors démarrage : Rollup en fait un morceau commun, chargé avec l'un ou l'autre.",
  },
  {
    chunk: 'searchIndexLoader',
    reason:
      "la lecture unique de l'index de la recherche (GAL-OBSERVATION-001), partagée par la palette typée (première frappe utile) et le bloc « Poursuivre l'observation » (première fiche) : aucun des deux n'est au démarrage. Rollup y range aussi le repli des accents (`core/textFold`, GAL-SCIENCE-022A), partagé par les mêmes deux morceaux, qui était avant un morceau `textFold` à lui (SUPERSEDED 2026-11-26). Depuis le 2026-12-26 ce repli est dans le démarrage : la liste des mondes s'en sert à la première frappe.",
  },
  {
    chunk: '_virtual_surface-edition-catalogue',
    reason:
      "le catalogue des observations datées des géantes (GAL-ATMOSPHERES-001, `virtual:surface-edition-catalogue`, nommé `virtual:surface-editions` jusqu'au 2026-11-27 : ce nom donnait un morceau que la garde des noms hachés prenait pour un hachage), devenu un morceau à part depuis que deux morceaux hors démarrage l'importent : le bloc de fiche (`cardBlocks`) et le lecteur de visites (`tourPlayer`, étape `setEdition` de GAL-TOUR-EXCELLENCE-002, import dynamique à la première étape). Rien au démarrage.",
  },
  {
    chunk: '_virtual_mission-events',
    reason:
      "l'index des événements de mission (GAL-MISSION-EXPLORATION-002, `virtual:mission-events`), dérivé au build des relevés de survols, mises en orbite, contacts, périhélies et périjoves, lu par le lecteur de visites à la première étape `jumpToMissionEvent` (import dynamique). Rien au démarrage.",
  },
  {
    chunk: 'missionJournal',
    reason:
      "le journal de mission (GAL-INSTRUMENTAL-EXPLORATION-001) : la surface (`ui/missionJournal`) et son modèle pur (`core/missionJournal`, même nom de morceau), chargés au premier clic sur « Journal de mission » d'une fiche (`ui/missionJournalOnDemand`) ; le modèle seul aussi à la première fiche d'un monde, qui doit savoir s'il en a un. Rien au démarrage.",
  },
  {
    chunk: 'missionsBlock',
    reason:
      "le bloc « Missions » de la fiche, séparé de `cardBlocks` depuis que le journal de mission (différé lui aussi) lui prend la mise en forme d'un intervalle d'investigation. Chargé avec les blocs de fiche, jamais au démarrage.",
  },
  {
    chunk: 'imageryProvenance',
    reason:
      'le choix de la phrase des dates d’une mosaïque (`core/imageryProvenance`), partagé entre le bandeau de surface (`ui/surfacePanel`) et le journal de mission, deux morceaux différés : le bundler en fait un morceau à part. Rien au démarrage.',
  },
  {
    chunk: '_virtual_observation-records',
    reason:
      'les observations datées et reliées à un instrument (`virtual:observation-records`, dérivées au build des fiches produits et des profils), lues par le journal de mission et son bouton de fiche. Rien au démarrage.',
  },
  {
    chunk: 'offlinePack',
    reason:
      'la visite prise dans la réunion de son groupe (lot 43) : importé par `registry/tours/lazy` quand une fiche n’arrive pas, jamais au démarrage ni pour une visite qui arrive.',
  },
  {
    chunk: '_virtual_tour-catalogue',
    reason:
      "le catalogue léger des visites (identifiant, titre, corps et lieux rejoints), lu par le sélecteur des visites (avec l'aide, jamais par un lien `?tour=` : lot 57), le bloc « Poursuivre l'observation » (GAL-OBSERVATION-001) et le menu d'un casque, tous à la demande.",
  },
  {
    chunk: 'skyPick',
    reason:
      "la sélection d'un point du ciel par sa direction (`core/skyPick`), partagée par les repères des exoplanètes (`ExoplanetHosts`), ceux du ciel profond (`DeepSkyMarkers`) et leurs fiches, des morceaux hors démarrage : Rollup en fait un morceau commun, qui ne se charge qu'avec eux.",
  },
  {
    chunk: 'deepSkyCard',
    reason:
      "la fiche d'un objet du ciel profond et sa recherche (2026-11-03) : importées par `ui/skyLayerControls` à la première activation de la case « Objets du ciel profond », éteinte au démarrage. Elle porte ses phrases dans `dict-card-*` et attend `loadDeferredMessages()`.",
  },
  {
    chunk: 'deepSpaceView',
    reason:
      "l'espace profond (2026-12-09, GAL-UNIVERSE-EXPANSION-001) : la scène (`components/stellar/DeepSpaceScene`), le calcul (`core/deepSpace`, `core/deepSpaceVisit`), le registre des distances et le parcours guidé, importés par `ui/skyLayerControls` au premier clic sur « Espace profond », au bouton « Voir dans l'espace » d'une fiche du ciel profond ou à l'ouverture d'une adresse `view=deepspace`. Ni le démarrage ni la fiche du ciel profond ne le chargent (la fiche ne lit que le registre, un petit JSON).",
  },
  {
    chunk: 'viewHistory',
    reason:
      "la barre des échelles (`ui/scaleLadder`) et la profondeur d'historique des vues (`ui/viewHistory`), partagées par le voisinage solaire et l'espace profond (GAL-UNIVERSE-CONTINUITY-001), deux morceaux hors démarrage : Rollup en fait un morceau commun, qui ne se charge qu'avec eux.",
  },
  {
    chunk: 'stellarScreen',
    reason:
      "où va le volet des vues stellaires selon l'écran (`ui/stellarScreen`, 2026-12-24) : deux conditions partagées par le voisinage solaire, l'exploration d'un système et l'espace profond, trois morceaux hors démarrage : Rollup en fait un morceau commun, qui ne se charge qu'avec eux.",
  },
  {
    chunk: 'deepSpaceVisit',
    reason:
      "le parcours de l'espace profond (`core/deepSpaceVisit`), lu par la vue de l'espace profond et par la visite du voisinage qui peut s'y poursuivre (GAL-UNIVERSE-CONTINUITY-001), tous deux hors démarrage : Rollup en fait un morceau commun.",
  },
  {
    chunk: 'deepSkyTypes',
    reason:
      "la table des types OpenNGC (`ui/deepSkyTypes`, 2026-12-09), partagée par la fiche du ciel profond et l'espace profond, deux morceaux hors démarrage : Rollup en fait un morceau commun, qui ne se charge qu'avec eux.",
  },
  {
    chunk: 'deepsky',
    reason:
      "les noms et les maths du catalogue du ciel profond (`core/deepsky`, 2026-12-09), lus par la couche (`DeepSkyMarkers`), la fiche et l'espace profond, tous hors démarrage : Rollup en fait un morceau commun, qui ne se charge qu'avec eux.",
  },
  {
    chunk: 'weatherInspector',
    reason:
      "l'inspecteur météo d'un point du globe (GAL-METEO-INSPECT-003) : importé par `MainSolarSystemApp` au premier clic sur « Inspecter un point » du panneau météo, jamais au démarrage. Il porte ses phrases dans `dict-card-*` et attend `loadDeferredMessages()` ; `core/surfacePick` et `core/inspectDisplay` n'y sont tirés que par lui.",
  },
  {
    chunk: 'surfaceMeasure',
    reason:
      "la mesure du relief d'une surface (GAL-SURFACE-SCIENCE-001) : importée par `ui/surfaceMeasureOnDemand` au premier clic sur « Mesurer le relief » de la fiche, jamais au démarrage. Elle porte ses phrases dans `dict-card-*` et attend `loadDeferredMessages()` ; `core/surfaceMeasure`, `core/heightSample`, `core/surfaceGeodesy`, `core/measureChart` et `core/measureDisplay` n'y sont tirés que par elle.",
  },
  {
    chunk: 'heightPyramid',
    reason:
      "la pyramide des tuiles de hauteurs (`core/heightPyramid`, GAL-SURFACE-SCIENCE-001) : lue par le moteur de tuiles de surface et par la mesure du relief, deux morceaux hors démarrage : Rollup en fait un morceau commun, qui ne se charge qu'avec eux.",
  },
  {
    chunk: 'heightTile',
    reason:
      "le décodage des tuiles de hauteurs (`core/heightTile`, GAL-SURFACE-SCIENCE-001) : lu par le moteur de tuiles de surface et par la mesure du relief, deux morceaux hors démarrage : Rollup en fait un morceau commun, qui ne se charge qu'avec eux.",
  },
  {
    chunk: 'surfacePick',
    reason:
      "la visée d'un point de surface (`core/surfacePick`, GAL-SURFACE-SCIENCE-001) : lue par l'inspecteur météo et par la mesure du relief, deux morceaux hors démarrage : Rollup en fait un morceau commun, qui ne se charge qu'avec eux.",
  },
  {
    chunk: 'exoplanetCard',
    reason:
      "la fiche d'un système d'exoplanètes et sa recherche (2026-11-03) : importées par `ui/skyLayerControls` à la première activation de la couche « Étoiles à exoplanètes », éteinte au démarrage. Elle porte ses phrases dans `dict-card-*` et attend `loadDeferredMessages()`.",
  },
  {
    chunk: 'ExoplanetHosts',
    reason:
      "les repères des systèmes d'exoplanètes sur le ciel (2026-11-03) : importés par `Starfield` quand le fichier `sky/exoplanets.json` est lu, après le catalogue d'étoiles, jamais pour le premier affichage. La couche est éteinte par défaut ; sortie du démarrage pour rendre les 552 octets que le ciel réel avait pris au-delà du plafond.",
  },
  {
    chunk: 'buildingsOverlay',
    reason:
      'les bâtiments 3D (lot 63, C.3b) : le fil vers la couche, importé par `surfacePanel` quand la caméra est BASSE sur un corps (sous 300 km), jamais au démarrage.',
  },
  {
    chunk: 'buildingSets',
    reason:
      "l'index et les manifestes des jeux de bâtiments (`config/buildingSets`), partagés par la couche de bâtiments (`buildingsOverlay`) et le bloc « Villes en 3D » de la fiche (`citiesBlock`, dans `cardBlocks`) : Vite l'en a sorti en morceau commun, et il n'est chargé qu'avec l'un des deux.",
  },
  {
    chunk: 'galaxyData',
    reason:
      "les adresses et le décodage du service de données (`core/galaxyData`), partagés par le client météo (`galaxyDataClient`) et par les bâtiments (`buildingsOverlay`) : Vite l'en a sorti en morceau commun au lot 63, et il n'est chargé qu'avec l'un des deux.",
  },
  {
    chunk: 'galaxyDataClient',
    reason:
      "le client du service de données de Galaxy (lot 46) n'est importé qu'au premier chargement d'une couche météo de modèle, toutes éteintes au démarrage. Il y entrait avec le service et faisait dépasser le plafond de 1 039 octets (mesuré le 2026-10-12).",
  },
  {
    chunk: 'lookAtFormation',
    reason:
      "tourne la caméra vers une formation nommée (lot 55) : importé par la recherche au choix d'un lieu, ou à l'ouverture d'une adresse `?place=` (les liens des pages /places/), jamais au démarrage ordinaire.",
  },
  {
    chunk: 'formationMarker',
    reason:
      "le repère (anneau et nom) d'une formation choisie ou d'un lieu de plongée (`ui/formationMarker`, GAL-IMMERSION-002) : partagé par `lookAtFormation` (recherche, `?place=`) et par la plongée (`ui/placeDive`, au clic sur un nom ou à une étape de visite), Vite l'en a sorti en morceau commun ; il n'est chargé qu'avec l'un d'eux, jamais au démarrage ordinaire.",
  },
  {
    chunk: 'paletteSearch',
    reason:
      "la recherche typée de la palette (lot 47 : lieux, missions, instruments, survols) n'est importée qu'à la première frappe d'au moins deux caractères ; son index (77 ko gzip) est un fichier servi, demandé au même moment.",
  },
  {
    chunk: 'placeDaylight',
    reason:
      "l'heure du matin en un lieu (`ui/placeDaylight`), partagée depuis le lot 51 par la fiche (`cardBlocks`) et les événements terrestres (`earthEventsModule`, pour arriver de jour au-dessus d'un cratère), tous deux hors démarrage.",
  },
  {
    chunk: 'groundSky',
    reason:
      "le jour solaire d'un monde (`config/groundSky`), partagé par `placeDaylight` et « Le ciel d’un lieu » (`labSkyView`), tous deux hors démarrage.",
  },
  {
    chunk: 'notablePlaces',
    reason:
      'les lieux remarquables (`config/notablePlaces.json`), partagés depuis le lot 37 par la fiche (`cardBlocks`) et « Le ciel d’un lieu » (`labSkyView`), tous deux hors démarrage.',
  },
  {
    chunk: 'landingSites',
    reason:
      "les sites d'atterrissage de la Lune et de Mars (`config/landingSites`, lot 6) : partagés par la fiche (`cardBlocks`), la couche des noms de surface (`gazetteerOverlay`) et le chargeur des formations (`placeObservations`), tous hors démarrage, donc sortis en morceau commun par le bundler. Jamais au démarrage.",
  },
  {
    chunk: 'placeObservations',
    reason:
      "le chargeur des formations nommées et de leurs observations (`config/placeObservations`) est partagé par deux morceaux hors démarrage, les blocs de fiche (`cardBlocks`) et la recherche typée (`paletteSearch`, qui y lit la position d'une formation choisie) : Vite l'en a sorti en morceau commun au lot 47, et il n'est chargé qu'avec l'un d'eux.",
  },
  {
    chunk: 'interstellarOverlay',
    reason:
      "la couche des objets interstellaires (marqueurs, noms, hyperboles) n'arrive que lorsqu'un objet est montré, sélectionné ou tracé (`ui/lazyInterstellarOverlay`, GAL-ENGINE-ADAPTIVE-002) : par défaut les trois sont masqués et rien n'est peint ; la façade du démarrage tient le canevas et le calcul des objets dormants.",
  },
  {
    chunk: 'modelWeatherLayers',
    reason:
      "les six couches météo de modèle (nuages, pluie, vent, température, pression, humidité) et leur socle (grille, client Open-Meteo, palette, rendu) n'arrivent qu'au premier clic sur l'une d'elles (`ui/lazyWeatherLayer`, GAL-ENGINE-ADAPTIVE-001) : toutes sont éteintes au démarrage, le panneau n'a besoin que de leur identité (`ui/modelWeatherSpecs`).",
  },
  {
    chunk: 'observedWeatherLayers',
    reason:
      "les trois couches météo satellite éteintes au démarrage (pluie IMERG, température de l'air MERRA-2, température de la mer GHRSST), leur fabrique commune et le barème GIBS (`core/gibsLegend`, `gibsColormap.json`) n'arrivent qu'au premier clic sur l'une d'elles (`ui/lazyWeatherLayer`, GAL-STARTUP-HARDENING-001) : le panneau n'a besoin que de leur identité (`ui/observedWeatherSpecs`). Les nuages satellite, allumés par défaut sur ordinateur, restent dans le démarrage.",
  },
  {
    chunk: 'legendBounds',
    reason:
      "les bornes de légende des couches météo (`core/legendBounds`) sont partagées par les couches de modèle et les couches satellite éteintes, toutes hors démarrage : Vite l'en a sorti en morceau commun, que seul l'un d'eux charge.",
  },
  {
    chunk: 'datedDataLayer',
    reason:
      "le socle des données datées par grille (`ui/datedDataLayer`) ne sert plus qu'aux couches de modèle, au client du service de données et aux événements de la Terre, tous hors démarrage depuis GAL-ENGINE-ADAPTIVE-001 : Vite l'a sorti en morceau commun, que seul l'un d'eux charge.",
  },
  {
    chunk: 'providerNames',
    reason:
      "la table des noms de fournisseurs (`core/providerNames`, 133 o) est partagée par des morceaux hors démarrage (couches de modèle, service de données, bâtiments, événements, surfaces) : Vite l'a sortie en morceau commun, que seul l'un d'eux charge.",
  },
  {
    chunk: 'WindParticles',
    reason:
      "les particules du vent (lot 46) ne naissent qu'à la première activation de la couche de vent, éteinte au démarrage.",
  },
  {
    chunk: 'eclipseProbe',
    reason:
      "la sonde d'éclipse (ligne 45.2) n'est importée que sous `?debug-eclipse`, que seul `e2e/eclipseLanding.spec.ts` demande : un visiteur ne la charge jamais.",
  },
  {
    chunk: 'debugProbes',
    reason:
      'les six sondes de débogage (`?debug-solar`, `-geo`, `-earth`, `-terminator`, `-surface`, `-meteo`, réunies dans `ui/debugProbes`) ne se chargent que si un drapeau `debug-…` est présent : chacune était inerte sans le sien, mais importée statiquement. Les sortir du démarrage (2026-10-14) a rendu la marge que le ciel du lot 48 avait consommée.',
  },
  {
    chunk: 'gazetteerAdoptionIndex',
    reason:
      "les dates d'adoption des noms de surface par l'UAI (ligne 22.10, front des noms) ne sont lues que par le bloc « Découverte » de la fiche, chargé à son ouverture (`config/nameAdoptions`). Comptées par corps et par date au générateur, pour que la fiche de la Lune n'ait pas à télécharger ses 9 087 noms pour répondre.",
  },
  {
    chunk: 'placeObservationIndex',
    reason:
      "l'index des formations observées (ligne 40.3) n'est lu que par le bloc « Formations observées » de la fiche, chargé à son ouverture (`config/placeObservations`). Les observations elles-mêmes ne sont pas dans le bundle : elles vivent en MORCEAUX servis formation par formation, parce que le fichier entier de la Lune ferait payer des milliers de formations qu'on ne lit pas.",
  },
  {
    chunk: 'horizons-validation-summary',
    reason:
      "le résumé de validation contre Horizons n'est lu que par le bloc « Position à cette date » de la fiche, chargé à l'ouverture (`ui/positionProvenance`). Un morceau que le démarrage ne paie pas, et dont le poids n'est pas recopié ici : il est mesuré par `pnpm budget:startup`, et le lot 39 l'a fait grossir d'un tiers en pavant la profondeur du temps.",
  },
  {
    chunk: 'missionIndex',
    reason:
      "l'index des missions du registre de contexte du PDS (lot 40) n'est lu que par le bloc « Missions » de la fiche, chargé à son ouverture (`config/missions`). Le comptage par corps est donc hors démarrage, et les listes elles-mêmes ne sont même pas dans le bundle : elles vivent en actifs servis à l'ouverture d'une fiche, comme les noms de surface du lot 37.",
  },
  {
    chunk: 'card-en',
    reason:
      "le texte LONG des fiches (descriptions, raisons, crédits, liens Wikipédia) en anglais, sorti du démarrage le 2026-10-04 (`config/cardText.ts`) : seule la fiche le lit, et il n'arrive qu'à sa première ouverture. C'est ce qui a rendu possible l'ajout de 25 corps au catalogue.",
  },
  {
    chunk: 'card-fr',
    reason:
      "le même texte de fiche en français, chargé avec l'anglais à la première ouverture d'une fiche quand l'interface est en français (`config/cardText.ts`).",
  },
  {
    chunk: 'card-es',
    reason:
      "le même texte de fiche en espagnol, chargé à la première ouverture d'une fiche quand l'interface est en espagnol (`config/cardText.ts`).",
  },
  {
    chunk: 'card-pt-BR',
    reason:
      "le même texte de fiche en portugais du Brésil, chargé à la première ouverture d'une fiche quand l'interface est en portugais (`config/cardText.ts`).",
  },
  {
    chunk: 'dict-card-en',
    reason:
      "les phrases des blocs hors démarrage (blocs de fiche, recherche typée, rideau avant/après), sorties du dictionnaire anglais statique au lot 52 (`i18n/deferredMessages.ts`) : elles n'arrivent qu'avec ces morceaux, que leurs chargeurs attendent avant de rendre. L'anglais vient toujours, repli de chaque phrase.",
  },
  {
    chunk: 'dict-card-fr',
    reason:
      "les mêmes phrases en français, chargées avec l'anglais quand l'interface est en français (`i18n/deferredMessages.ts`).",
  },
  {
    chunk: 'dict-card-es',
    reason:
      "les mêmes phrases en espagnol, chargées avec l'anglais quand l'interface est en espagnol (`i18n/deferredMessages.ts`).",
  },
  {
    chunk: 'dict-card-pt-BR',
    reason:
      "les mêmes phrases en portugais du Brésil, chargées avec l'anglais quand l'interface est en portugais (`i18n/deferredMessages.ts`).",
  },
  {
    chunk: 'factSourceRegistry',
    reason:
      "le registre des sources de faits (auteurs, titres, adresses, `config/factSourceRegistry.ts`), sorti du démarrage le 2026-12-29 : la fiche le reçoit avec `card-facts`, à sa première ouverture, et le laboratoire avec le sien. La scène n'en lit aucun.",
  },
  {
    chunk: 'card-facts',
    reason:
      'la PROVENANCE des faits des fiches (source, méthode, citation, incertitude, détail, date, raison), sortie du démarrage au lot 52 (`config/cardFacts.ts`) : seule la fiche la lit, et elle arrive avec le texte de fiche à sa première ouverture. Le démarrage ne garde que les valeurs, que la scène lit.',
  },
  {
    chunk: 'spacecraftTrajectories',
    reason:
      "les trajectoires des sondes (2026-10-11) sont éteintes par défaut, comme celles des objets interstellaires : leur tracé (`ui/spacecraftTrajectories`) ne se charge qu'à la première allumée dans la colonne « Orbite », et ses octets d'éphémérides aussi.",
  },
  {
    chunk: 'cardBlocks',
    reason:
      "les blocs Découverte, Missions, Instruments et Formations observées de la fiche (lots 40 à 44) ne sont chargés qu'à la PREMIÈRE ouverture d'une fiche (`ui/cardBlocks`) : aucun n'agit avant, et le lot 44 les a sortis du démarrage pour financer le sien au lieu de grignoter une marge déjà à 1,7 %.",
  },
  {
    chunk: 'discoveryIndex',
    reason:
      "l'index des découvertes (lot 44) n'est lu que par le bloc « Découverte » de la fiche, chargé à son ouverture (`config/discovery`). Les satellites de chaque système ne sont pas dans le bundle : ils vivent en actifs servis à l'ouverture de la fiche de leur parent, comme les missions du lot 40.",
  },
  {
    chunk: 'atmosphereProfileIndex',
    reason:
      "l'index des profils mesurés d'atmosphère (lot 51) n'est lu que par le bloc « Profil mesuré » de la fiche d'une géante, chargé à son ouverture (`config/atmosphereProfiles`). Le profil de Jupiter lui-même n'est pas dans le bundle : il vit en actif servi à l'ouverture de sa fiche.",
  },
  {
    chunk: 'instrumentIndex',
    reason:
      "l'index des instruments du registre de contexte du PDS (lot 42) n'est lu que par le bloc « Instruments » de la fiche d'une SONDE, chargé à son ouverture (`config/instruments`). Les listes elles-mêmes ne sont pas dans le bundle : elles vivent en actifs servis à l'ouverture d'une fiche, comme les missions du lot 40 et les noms de surface du lot 37.",
  },
  {
    chunk: 'skyLayer',
    reason:
      "le ciel calculé (lot 48, pas 6 : shader de diffusion simple, coefficients du modèle de Bruneton, miroir JS des étoiles) n'est chargé qu'à moins de 20 rayons d'un corps qui déclare un modèle (`components/celestial/skyApproach.ts`) ; de loin, le halo de Fresnel suffit. Au démarrage il dépassait le plafond de 7 332 octets (mesuré le 2026-10-13).",
  },
  {
    chunk: 'aerialPrecompile',
    reason:
      "la précompilation de la perspective aérienne (GAL-RENDER-001C) : copies de matériaux compilées par `compileAsync` AVANT que `skyLayer` ne pose le ciel, pour que l'édition de liens ne bloque pas le fil principal à la première approche. Chargée avec `skyLayer`, donc à moins de 20 rayons d'un corps qui déclare un modèle, en Explo seulement ; jamais au démarrage.",
  },
  {
    chunk: 'aerialPerspective',
    reason:
      "l'injection GLSL de la perspective aérienne (`aerialPerspective.ts`), partagée par `skyLayer` et `aerialPrecompile`, deux morceaux hors démarrage : Rollup en fait un morceau commun. Même condition de chargement que `skyLayer`.",
  },
  {
    chunk: 'fetchRetry',
    reason:
      'lecture de `Retry-After`, partagée par les moteurs de surfaces et les bâtiments, tous chargés à l’approche (GAL-SURFACE-STREAMING-RESILIENCE-001).',
  },
  {
    chunk: 'loadDeadline',
    reason:
      'durée bornée des chargements de surfaces (tuiles, relief, manifestes, jours publiés), demandée avec eux, jamais au démarrage (GAL-SURFACE-STREAMING-RESILIENCE-001).',
  },
  {
    chunk: 'PlanetarySurfaceEngine',
    reason:
      "l'imagerie de surface n'est demandée qu'à l'approche d'un corps qui déclare un jeu de tuiles, jamais au démarrage ni au-dessus de 6 rayons apparents (lot 9, phase 9C).",
  },
  {
    chunk: 'GroundShadow',
    reason:
      'les ombres du relief et des bâtiments au sol (2026-12-30), importées par `ui/surfacePanel` avec le moteur de surfaces, jamais au démarrage.',
  },
  {
    chunk: 'PolarCap',
    reason:
      'le sol des pôles de la Lune (lot 10, 2026-12-30), importé par `ui/surfacePanel` avec le moteur de surfaces, jamais au démarrage.',
  },
  {
    chunk: 'PolarSeam',
    reason:
      'la couture entre une calotte polaire et le globe (2026-12-30), importée avec elle.',
  },
  {
    chunk: 'polarCaps',
    reason:
      'façade des fiches de calottes polaires (2026-12-30), importée avec elles.',
  },
  {
    chunk: 'NightGlow',
    reason:
      'la lueur des villes sur le sol et les bâtiments, la nuit (2026-12-30), importée par `ui/surfacePanel` avec le moteur de surfaces, jamais au démarrage.',
  },
  {
    chunk: 'tilePyramid',
    reason:
      'la grille des tuiles, partagée par le moteur de surfaces, le relief et la lueur des villes (2026-12-30) : morceau à part depuis que trois morceaux la lisent.',
  },
  {
    chunk: 'tileUrl',
    reason:
      "l'adresse d'une tuile, partagée par le moteur de surfaces et la lueur des villes (2026-12-30).",
  },
  {
    chunk: 'surfaceTilesets',
    reason: 'façade des fiches de tuiles, chargée avec le moteur de surfaces.',
  },
  {
    chunk: 'compareCurtain',
    reason:
      'le rideau avant/après (lot 50, pas 2), chargé avec le moteur de surfaces et seulement affiché quand une année est comparée.',
  },
  {
    chunk: 'compareMaterial',
    reason:
      'le patch de shader du rideau, partagé par le moteur de surfaces et le rideau, tous deux chargés à l’approche.',
  },
  {
    chunk: 'surfaceHeights',
    reason:
      'façade des fiches de hauteurs, chargée avec le moteur de surfaces.',
  },
  {
    chunk: 'SpkKernelWorker',
    reason:
      "le noyau SPK est optionnel et `SPK_SETTINGS.url` vaut `null` sans `VITE_SPK_KERNEL_URL`, qui n'est défini nulle part dans la CI.",
  },
];

/**
 * DES MORCEAUX DONT LE DÉMARRAGE NE CHARGE QU'UN SEUL — et pourquoi il fallait le dire.
 *
 * Depuis le lot 20, les dictionnaires de langue arrivent par import dynamique : un visiteur
 * charge `dict-fr`, OU `dict-es`, OU `dict-pt-BR`, jamais deux. Les compter tous les trois
 * surestimerait le démarrage de deux dictionnaires ; n'en compter aucun le sous-estimerait pour
 * les trois quarts des visiteurs, puisque seul l'anglais est dans la clôture statique. Le budget
 * prend donc le PLUS LOURD du groupe, ce qui est le pire cas réel.
 *
 * Une cinquième langue n'ajoutera donc rien au budget, sauf si son dictionnaire devient le plus
 * lourd — et c'est exactement la propriété qu'on veut : traduire l'application ne coûte pas au
 * démarrage, seule la langue effectivement lue est payée.
 */
export interface BootExclusiveGroup {
  /** Noms de morceaux SANS empreinte, comme `BOOT_DYNAMIC_CHUNKS`. */
  readonly chunks: readonly string[];
  readonly reason: string;
}

export const BOOT_EXCLUSIVE_CHUNK_GROUPS: readonly BootExclusiveGroup[] = [
  {
    chunks: ['dict-fr', 'dict-es', 'dict-pt-BR'],
    reason:
      "un visiteur charge le dictionnaire de SA langue et d'aucune autre (`i18n/locales.loadDictionary`) ; l'anglais, lui, reste dans la clôture statique parce qu'il est le repli de `t()`.",
  },
  {
    chunks: ['catalogue-fr', 'catalogue-es', 'catalogue-pt-BR'],
    reason:
      "le TEXTE du catalogue (descriptions, noms, crédits, raisons) suit la même règle que le dictionnaire depuis le lot 20 : le bundle ne porte que l'anglais des fiches, et la langue active arrive dans sa propre carte (`config/catalogueText`, greffon `deriveRegistryText`). Avant cela, les quatre langues du registre étaient inlinées pour tout le monde, soit 50 263 octets payés par un anglophone qui ne les lit jamais.",
  },
];

/**
 * Ce qu'un groupe exclusif coûte au démarrage : son membre le plus lourd.
 *
 * Pur et testé, parce que c'est la seule règle du budget qui ne soit pas une somme : une version
 * qui additionnerait le groupe rendrait le budget faux dans le sens confortable (trop gros), et
 * une version qui l'ignorerait le rendrait faux dans le sens dangereux.
 */
export function exclusiveGroupCost(
  group: BootExclusiveGroup,
  bytesOf: (chunk: string) => number
): { readonly chunk: string; readonly bytes: number } {
  let worst = { chunk: '', bytes: -1 };
  for (const chunk of group.chunks) {
    const bytes = bytesOf(chunk);
    if (bytes > worst.bytes) worst = { chunk, bytes };
  }
  return worst;
}

/**
 * Les démarrages CONDITIONNELS (GAL-PERF-001A, REV1). Le chiffre officiel est celui d'un visiteur de
 * retour sur un navigateur sans VR : il ne compte pas les morceaux que d'autres démarrages chargent
 * AUSSI avant que la scène soit utilisable. Ces profils les nomment, `pnpm budget:startup` les
 * additionne à la mesure officielle et échoue si l'un d'eux dépasse le plafond : le plafond reste
 * UN seul nombre, et aucun profil ne le franchit en silence. Chaque morceau cité doit être dans
 * `NON_BOOT_CHUNKS` (un test le vérifie), donc jamais compté deux fois ni oublié.
 */
export interface ConditionalStartProfile {
  readonly id: string;
  readonly label: string;
  /**
   * Morceaux `NON_BOOT_CHUNKS` que CE démarrage demande en plus, noms sans empreinte. Ceux qu'ils importent sont ajoutés par le script, qui
   * les lit dans le build.
   */
  readonly chunks: readonly string[];
  /**
   * Préfixes de FAMILLES (`NON_BOOT_CHUNK_FAMILIES`) dont CE démarrage charge UN membre. Le budget
   * ne sait pas lequel (l'identifiant vient de l'adresse) : il compte le plus lourd, ce qui est le
   * seul plafond honnête.
   */
  readonly families?: readonly string[];
}

/**
 * Une FAMILLE de morceaux hors démarrage, reconnue par le préfixe de son nom (GAL-TOUR-SCALE-001).
 *
 * `NON_BOOT_CHUNKS` nomme chaque morceau, ce qui ne tient pas quand les morceaux sont des DONNÉES
 * qui se multiplient : une visite de plus est une fiche et une ligne dans `order.json`, jamais une
 * ligne de TypeScript. La famille classe tous ses membres d'un coup, et le script de budget
 * vérifie qu'il en existe exactement un par fiche déclarée (aucun manquant, aucun orphelin).
 */
export interface NonBootChunkFamily {
  /** Préfixe du nom SANS empreinte : `tour-` couvre `tour-seasons-AbCd1234.js`. */
  readonly prefix: string;
  readonly reason: string;
}

export const NON_BOOT_CHUNK_FAMILIES: readonly NonBootChunkFamily[] = [
  {
    prefix: 'tour-',
    reason:
      "les fiches de visites (GAL-TOUR-SCALE-001) : une fiche par visite, quatre langues comprises, téléchargée par `registry/tours/lazy` à l'ouverture de CETTE visite et d'aucune autre. Nommées `tour-<id>` par `chunkFileNames` de `vite.config.ts` ; ajouter une visite est une fiche et une ligne dans `order.json`, donc rien à déclarer ici.",
  },
  {
    prefix: 'tours-',
    reason:
      'les mêmes visites réunies par groupe du sélecteur (`src/build/tourPacks.ts`) : gardées dans la réserve hors ligne, lues par `registry/tours/lazy` seulement quand la fiche d’une visite n’arrive pas. Un groupe de plus est une ligne de `order.json`.',
  },
  {
    prefix: 'shelf-',
    reason:
      'les étagères des mondes tardifs (`core/lateShelf.ts`) : les chargeurs des paquets d’une famille, demandés par `config/lateWorlds` quand on choisit un de ses mondes.',
  },
  {
    prefix: 'late-',
    reason:
      'les mondes tardifs (`src/build/worldsPlugin.ts`), un paquet par monde `"startup": false` : fiche dans les quatre langues, rotation et fichier de positions, téléchargés par `config/lateWorlds` quand on le choisit. Ajouter un monde est une fiche, donc rien à déclarer ici.',
  },
];

export const CONDITIONAL_START_PROFILES: readonly ConditionalStartProfile[] = [
  {
    id: 'first-visit',
    label: 'premier passage : la découverte guidée démarre tout de suite',
    chunks: ['guidedTour'],
  },
  {
    id: 'tour-link',
    label:
      'ouverture directe par `?tour=` : le lecteur de visites démarre la visite, et la fiche de la visite demandée (la plus lourde de la famille) est téléchargée',
    chunks: ['tourPlayer', 'xrTourBridge'],
    families: ['tour-'],
  },
  {
    id: 'immersive-vr',
    label:
      'navigateur compatible `immersive-vr` : le cycle de session est demandé dès la détection',
    chunks: ['webxr', 'xrTourBridge'],
  },
  {
    id: 'body-link',
    label:
      "ouverture directe d'un corps modélisé (`/bennu/`, `?body=`) : le corps est ciblé dès le démarrage, donc son maillage et le lecteur des modèles de forme partent tout de suite",
    chunks: ['shapeGlb'],
  },
  {
    id: 'late-link',
    label:
      "ouverture directe d'un monde tardif (`/himalia/`, `?body=`) : l'index, l'étagère de sa famille et son paquet entrent au catalogue avant la scène",
    chunks: ['lateWorlds'],
    families: ['shelf-', 'late-'],
  },
  {
    id: 'worst-case-body',
    label:
      "pire cas cumulé hors visite : premier passage sur l'adresse d'un corps modélisé, sur un appareil VR",
    chunks: ['guidedTour', 'shapeGlb', 'webxr', 'xrTourBridge'],
  },
  {
    id: 'worst-case',
    label:
      'pire cas cumulé : premier passage avec `?tour=` inconnu (repli sur la découverte) sur un appareil VR',
    chunks: ['guidedTour', 'tourPlayer', 'webxr', 'xrTourBridge'],
  },
  {
    id: 'worst-case-all',
    label:
      "TOUT cumulé, adresse artificielle comprise : `?tour=` inconnu ET un corps modélisé dans l'adresse (`?tour=…&body=bennu`), premier passage, appareil VR. Le chargeur glTF était dans le démarrage ordinaire avant GAL-ENGINE-HEADROOM-001 : cette ligne est celle que le gain ne réduit PAS (elle a même perdu le code ajouté pour différer les maillages). Depuis GAL-ENGINE-CAPACITY-002, le maillage de l'adresse passe par le lecteur des modèles de forme au lieu du chargeur glTF complet",
    chunks: ['guidedTour', 'tourPlayer', 'webxr', 'shapeGlb', 'xrTourBridge'],
  },
];

export const BOOT_DYNAMIC_CHUNKS: readonly BootDynamicChunk[] = [
  {
    chunk: 'EffectComposer',
    reason:
      "la chaîne de post-traitement est montée par `SceneSystem` à l'initialisation.",
  },
  { chunk: 'RenderPass', reason: 'première passe de cette même chaîne.' },
  { chunk: 'OutputPass', reason: 'dernière passe de cette même chaîne.' },
  { chunk: 'Pass', reason: 'classe de base des passes ci-dessus.' },
  {
    chunk: 'GlowPass',
    reason:
      "la couronne solaire est visible dès la première image, donc sa passe l'est aussi.",
  },
];
