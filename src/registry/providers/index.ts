/**
 * REGISTRE DES FOURNISSEURS : qui publie ce que Galaxy affiche, et qui place les corps.
 *
 * Une fiche par fournisseur, en JSON (`src/registry/providers/*.json`), validée par le schéma
 * Zod de `../schema/provider.ts` — en `devDependency`, jamais livrée : ce module n'en prend que
 * le TYPE, par `import type`, qui s'efface à la compilation.
 *
 * Ce module ABSORBE deux tables qui vivaient ailleurs, sans qu'aucun de leurs lecteurs change :
 *   - les 19 entrées de `config/factSources.ts`, qui continue d'exporter `FACT_SOURCES`,
 *     `FACT_SOURCE_HOSTS` et `factSource()` en les DÉRIVANT d'ici ;
 *   - `SUMMARY_PROVIDER` de `core/positionProvenance.ts`, devenue le champ
 *     `validationProviderId` de la fiche de chaque source de position.
 *
 * **L'ORDRE EST UNE DONNÉE.** `seo/sourcesPage.ts` parcourt `Object.entries(FACT_SOURCES)` pour
 * écrire le tableau des sources primaires de `/sources` : changer l'ordre ici change deux pages
 * publiées. Un fichier par fiche ne porte aucun ordre, il est donc déclaré explicitement dans le
 * littéral ci-dessous, et `providers.test.ts` vérifie qu'aucune fiche n'y manque.
 *
 * **Les fiches d'ÉVÉNEMENTS TERRESTRES vivent à part**, dans `./events.ts`, et ce module ne les
 * réexporte pas : l'application importe celui-ci, et tout ce qu'il importe part dans le bundle
 * de chaque visiteur. Rien à l'exécution ne lit ces deux fiches — une couche ne connaît que
 * l'identifiant de son fournisseur — et leur prose bilingue s'y retrouvait mot pour mot.
 *
 * **Pourquoi un littéral plutôt qu'une boucle sur un glob.** Chaque import JSON garde le type
 * exact de son contenu (`journal` est présent ou absent, jamais « optionnel »), celui-là même que
 * `seo/sourcesPage.ts` teste par `'journal' in source`. Une projection générique le remplacerait
 * par un type large, et la page changerait.
 */
import type {
  FactSourceProvider,
  PositionSourceProvider,
} from '../schema/provider';

import nssdcaFactSheets from './nssdca-fact-sheets.json';
import nssdcaMasterCatalog from './nssdca-master-catalog.json';
import pdsHuygensHasi from './pds-huygens-hasi.json';
import jplSsdSatellitePhysicalParameters from './jpl-ssd-satellite-physical-parameters.json';
import jplSsdSatelliteMeanElements from './jpl-ssd-satellite-mean-elements.json';
import jplSbdb from './jpl-sbdb.json';
import jplHorizons from './jpl-horizons.json';
import jplHorizonsObjectData from './jpl-horizons-object-data.json';
import naifPck from './naif-pck.json';
import naifLucyPck from './naif-lucy-pck.json';
import naifRosettaPck from './naif-rosetta-pck.json';
import naifNewHorizonsPck from './naif-new-horizons-pck.json';
import damit from './damit.json';
import esa67pAttitude from './esa-67p-attitude.json';
import nasaScienceJupiterMoons from './nasa-science-jupiter-moons.json';
import nasaScienceSaturnMoons from './nasa-science-saturn-moons.json';
import nasaScienceUranusMoons from './nasa-science-uranus-moons.json';
import nasaScienceNeptuneMoons from './nasa-science-neptune-moons.json';
import nasaScienceMarsMoons from './nasa-science-mars-moons.json';
import nasaScienceBodies from './nasa-science-bodies.json';
import sicardy2011Eris from './sicardy-2011-eris.json';
import szakats2023Eris from './szakats-2023-eris.json';
import dunham2019Haumea from './dunham-2019-haumea.json';
import fernandezValenzuela2025Hiiaka from './fernandez-valenzuela-2025-hiiaka.json';
import proudfoot2024Haumea from './proudfoot-2024-haumea.json';
import brown2013Makemake from './brown-2013-makemake.json';
import brownButler2018 from './brown-butler-2018.json';
import brownButler2023 from './brown-butler-2023.json';
import holler2021Dysnomia from './holler-2021-dysnomia.json';
import bamberger2025Mk2 from './bamberger-2025-mk2.json';
import proudfoot2025Weywot from './proudfoot-2025-weywot.json';
import collyer2026Weywot from './collyer-2026-weywot.json';
import margoti2026QuaoarShape from './margoti-2026-quaoar-shape.json';
import levison2024Dinkinesh from './levison-2024-dinkinesh.json';
import weaver2016PlutoMoons from './weaver-2016-pluto-moons.json';
import sickafoose2019Vanth from './sickafoose-2019-vanth.json';
import kiss2019Gonggong from './kiss-2019-gonggong.json';
import pal2012Sedna from './pal-2012-sedna.json';
import kiss2016Nereid from './kiss-2016-nereid.json';
import brown2010Orcus from './brown-2010-orcus.json';
import grundy2018Patroclus from './grundy-2018-patroclus.json';
import buie2015Patroclus from './buie-2015-patroclus.json';
import richardson2024Didymos from './richardson-2024-didymos.json';
import farnhamThomas2013Hartley2 from './farnham-thomas-2013-hartley2.json';
import marchi2026Donaldjohanson from './marchi-2026-donaldjohanson.json';
import vernazza2020Hygiea from './vernazza-2020-hygiea.json';
import porter2026Arrokoth from './porter-2026-arrokoth.json';
import pdsTempel1Shape from './pds-tempel1-shape.json';
import pdsWild2Shape from './pds-wild2-shape.json';
import pds67pShape from './pds-67p-shape.json';
import pdsStookeShapes from './pds-stooke-shapes.json';
import jaxa2026Torifune from './jaxa-2026-torifune.json';
import popescu2025Torifune from './popescu-2025-torifune.json';

import horizonsBinary from './horizons-binary.json';
import spkKernel from './spk.json';
import astronomyEngine from './astronomy-engine.json';
import keplerElements from './kepler.json';

/**
 * TypeScript ÉLARGIT les chaînes d'un module JSON : `"role": "fact-source"` arrive typé `string`,
 * jamais `'fact-source'`. Ces deux fonctions rendent les littéraux attendus, et rien d'autre :
 * la contrainte générique vérifie à la compilation tout le reste de la forme, et ce que le
 * compilateur ne peut plus voir — que la chaîne est bien l'une des valeurs permises — est
 * vérifié à l'exécution, sur CHAQUE fichier, par le schéma Zod (`provider.schema.test.ts`).
 */
const asFactSource = <
  T extends Omit<FactSourceProvider, 'kind' | 'role'> & {
    kind: string;
    role: string;
  },
>(
  record: T
): T & Pick<FactSourceProvider, 'kind' | 'role'> =>
  record as T & Pick<FactSourceProvider, 'kind' | 'role'>;

const asPositionSource = <
  T extends Omit<PositionSourceProvider, 'kind' | 'role' | 'positionSource'> & {
    kind: string;
    role: string;
    positionSource: string;
  },
>(
  record: T
): T & Pick<PositionSourceProvider, 'kind' | 'role' | 'positionSource'> =>
  record as T &
    Pick<PositionSourceProvider, 'kind' | 'role' | 'positionSource'>;

/**
 * Sources primaires des FAITS affichés, dans l'ordre publié par `/sources`. La clé est
 * l'identifiant cité par le catalogue (`realData.sources[champ].source`).
 */
export const FACT_SOURCE_PROVIDERS = {
  'nssdca-fact-sheets': asFactSource(nssdcaFactSheets),
  'nssdca-master-catalog': asFactSource(nssdcaMasterCatalog),
  'pds-huygens-hasi': asFactSource(pdsHuygensHasi),
  'jpl-horizons-object-data': asFactSource(jplHorizonsObjectData),
  'jpl-ssd-satellite-physical-parameters': asFactSource(
    jplSsdSatellitePhysicalParameters
  ),
  'jpl-ssd-satellite-mean-elements': asFactSource(jplSsdSatelliteMeanElements),
  'jpl-sbdb': asFactSource(jplSbdb),
  'jpl-horizons': asFactSource(jplHorizons),
  'naif-pck': asFactSource(naifPck),
  'naif-lucy-pck': asFactSource(naifLucyPck),
  'naif-rosetta-pck': asFactSource(naifRosettaPck),
  'naif-new-horizons-pck': asFactSource(naifNewHorizonsPck),
  damit: asFactSource(damit),
  'esa-67p-attitude': asFactSource(esa67pAttitude),
  'nasa-science-jupiter-moons': asFactSource(nasaScienceJupiterMoons),
  'nasa-science-saturn-moons': asFactSource(nasaScienceSaturnMoons),
  'nasa-science-uranus-moons': asFactSource(nasaScienceUranusMoons),
  'nasa-science-neptune-moons': asFactSource(nasaScienceNeptuneMoons),
  'nasa-science-mars-moons': asFactSource(nasaScienceMarsMoons),
  'nasa-science-bodies': asFactSource(nasaScienceBodies),
  'sicardy-2011-eris': asFactSource(sicardy2011Eris),
  'szakats-2023-eris': asFactSource(szakats2023Eris),
  'dunham-2019-haumea': asFactSource(dunham2019Haumea),
  'fernandez-valenzuela-2025-hiiaka': asFactSource(
    fernandezValenzuela2025Hiiaka
  ),
  'proudfoot-2024-haumea': asFactSource(proudfoot2024Haumea),
  'brown-2013-makemake': asFactSource(brown2013Makemake),
  'brown-butler-2018': asFactSource(brownButler2018),
  'brown-butler-2023': asFactSource(brownButler2023),
  'holler-2021-dysnomia': asFactSource(holler2021Dysnomia),
  'bamberger-2025-mk2': asFactSource(bamberger2025Mk2),
  'proudfoot-2025-weywot': asFactSource(proudfoot2025Weywot),
  'collyer-2026-weywot': asFactSource(collyer2026Weywot),
  'margoti-2026-quaoar-shape': asFactSource(margoti2026QuaoarShape),
  'levison-2024-dinkinesh': asFactSource(levison2024Dinkinesh),
  'weaver-2016-pluto-moons': asFactSource(weaver2016PlutoMoons),
  'sickafoose-2019-vanth': asFactSource(sickafoose2019Vanth),
  'kiss-2019-gonggong': asFactSource(kiss2019Gonggong),
  'pal-2012-sedna': asFactSource(pal2012Sedna),
  'kiss-2016-nereid': asFactSource(kiss2016Nereid),
  'brown-2010-orcus': asFactSource(brown2010Orcus),
  'grundy-2018-patroclus': asFactSource(grundy2018Patroclus),
  'buie-2015-patroclus': asFactSource(buie2015Patroclus),
  'richardson-2024-didymos': asFactSource(richardson2024Didymos),
  'farnham-thomas-2013-hartley2': asFactSource(farnhamThomas2013Hartley2),
  'marchi-2026-donaldjohanson': asFactSource(marchi2026Donaldjohanson),
  'vernazza-2020-hygiea': asFactSource(vernazza2020Hygiea),
  'porter-2026-arrokoth': asFactSource(porter2026Arrokoth),
  'pds-tempel1-shape': asFactSource(pdsTempel1Shape),
  'pds-wild2-shape': asFactSource(pdsWild2Shape),
  'pds-67p-shape': asFactSource(pds67pShape),
  'pds-stooke-shapes': asFactSource(pdsStookeShapes),
  'jaxa-2026-torifune': asFactSource(jaxa2026Torifune),
  'popescu-2025-torifune': asFactSource(popescu2025Torifune),
};

/**
 * Sources qui PLACENT un corps à une date, indexées par la clé que renvoie
 * `BodyPositionResolver.resolveSource` (`PositionSource`). `providers.test.ts` refuse une clé qui
 * ne serait pas le `positionSource` de la fiche.
 */
export const POSITION_PROVIDERS = {
  horizons: asPositionSource(horizonsBinary),
  spk: asPositionSource(spkKernel),
  'astronomy-engine': asPositionSource(astronomyEngine),
  kepler: asPositionSource(keplerElements),
};

/** Toutes les fiches, pour les tests et la validation de schéma. */
export const ALL_PROVIDERS: readonly (
  FactSourceProvider | PositionSourceProvider
)[] = [
  ...Object.values(FACT_SOURCE_PROVIDERS),
  ...Object.values(POSITION_PROVIDERS),
];

/**
 * « Cette source répond-elle à n'importe quelle date ? » lue dans la fiche plutôt qu'écrite en
 * dur : au sens STAC, des bornes nulles des deux côtés veulent dire « pas de borne », et c'est
 * exactement la propriété dont `core/positionProvenance.ts` a besoin pour décider qu'une position
 * hors fenêtre mesurée est extrapolée.
 *
 * Une fiche SANS `extent` n'est pas illimitée : elle ne déclare rien à ce niveau (un noyau SPK
 * porte la couverture de chaque segment dans ses propres données).
 */
export function answersAnyDate(provider: {
  // `id` n'est pas décoratif : sans une propriété requise, TypeScript traiterait le paramètre
  // comme un « type faible » et refuserait la fiche du SPK, qui ne porte justement pas d'extent.
  id: string;
  extent?: PositionSourceProvider['extent'];
}): boolean {
  const interval = provider.extent?.temporal.interval;
  if (!interval) return false;
  return interval.some(([from, to]) => from === null && to === null);
}
