/**
 * LES SOURCES DES FAITS AFFICHÉS : qui publie chaque rayon, chaque masse, chaque période (`config/factSourceRegistry.ts` les expose).
 *
 * À part des sources de position (`./index.ts`) parce que la scène n'en lit aucune : elles partent avec la provenance des faits, à la
 * première fiche ouverte (`config/cardFacts.ts`). Ne pas importer ce module depuis le démarrage : `cardFacts.test.ts` le refuse.
 *
 * **L'ORDRE EST UNE DONNÉE.** `seo/sourcesPage.ts` parcourt `Object.entries(FACT_SOURCES)` pour
 * écrire le tableau des sources primaires de `/sources` : changer l'ordre ici change deux pages
 * publiées. Un fichier par fiche ne porte aucun ordre, il est donc déclaré explicitement dans le
 * littéral ci-dessous, et `providers.test.ts` vérifie qu'aucune fiche n'y manque.
 *
 * **Pourquoi un littéral plutôt qu'une boucle sur un glob.** Chaque import JSON garde le type
 * exact de son contenu (`journal` est présent ou absent, jamais « optionnel »), celui-là même que
 * `seo/sourcesPage.ts` teste par `'journal' in source`. Une projection générique le remplacerait
 * par un type large, et la page changerait.
 */
import type { FactSourceProvider } from '../schema/provider';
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
import naifEurybatesPck from './naif-eurybates-pck.json';
import naifPolymelePck from './naif-polymele-pck.json';
import mottola2020Leucus from './mottola-2020-leucus.json';
import brown2021Queta from './brown-2021-queta.json';
import nasaDactyl from './nasa-dactyl.json';
import mottola2023EurybatesOrus from './mottola-2023-eurybates-orus.json';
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
import morgado2021Chariklo from './morgado-2021-chariklo.json';
import bragaRibas2023Chiron from './braga-ribas-2023-chiron.json';
import collyer2025Salacia from './collyer-2025-salacia.json';
import lellouch2017Varuna from './lellouch-2017-varuna.json';
import fernandezValenzuela2019Varuna from './fernandez-valenzuela-2019-varuna.json';
import kilic2026Ixion from './kilic-2026-ixion.json';
import hanus2020Interamnia from './hanus-2020-interamnia.json';
import carry2019Daphne from './carry-2019-daphne.json';
import scheirich2019Moshup from './scheirich-2019-moshup.json';
import rivkin2025Yr4 from './rivkin-2025-yr4.json';
import nssdcaShoemakerLevy9 from './nssdca-shoemaker-levy-9.json';
import liu2025TsuchinshanAtlas from './liu-2025-tsuchinshan-atlas.json';
import sekaninaKracht2015Ison from './sekanina-kracht-2015-ison.json';
import huiLi2018SidingSpring from './hui-li-2018-siding-spring.json';
import li2016SidingSpring from './li-2016-siding-spring.json';
import okoth2026Mcnaught from './okoth-2026-mcnaught.json';
import sekaninaChodas2012Lovejoy from './sekanina-chodas-2012-lovejoy.json';
import ye2020PonsBrooks from './ye-2020-pons-brooks.json';
import jewitt2018311p from './jewitt-2018-311p.json';
import moskovitz2020Duende from './moskovitz-2020-duende.json';
import lamy2025Uranus from './lamy-2025-uranus.json';
import cneos2008Tc3 from './cneos-2008-tc3.json';
import esaIso from './esa-iso.json';
import sheppard2018Chiminigagua from './sheppard-2018-chiminigagua.json';
import pal2012Dziewanna from './pal-2012-dziewanna.json';
import rommel2023Mani from './rommel-2023-mani.json';
import diasOliveira2017Achlys from './dias-oliveira-2017-achlys.json';
import santosSanz2022Huya from './santos-sanz-2022-huya.json';
import rommel2025Huya from './rommel-2025-huya.json';
import vilenius2012Chaos from './vilenius-2012-chaos.json';
import buie2020Leleakuhonua from './buie-2020-leleakuhonua.json';
import grundy2019Gkunhomdima from './grundy-2019-gkunhomdima.json';
import nasaNeowise from './nasa-neowise.json';
import souami2020Varda from './souami-2020-varda.json';
import pereira2025ChironRings from './pereira-2025-chiron-rings.json';
import proudfoot2026Varda from './proudfoot-2026-varda.json';
import sharkey2026Kamooalewa from './sharkey-2026-kamooalewa.json';
import marchis2021Kleopatra from './marchis-2021-kleopatra.json';
import broz2021Kleopatra from './broz-2021-kleopatra.json';
import broz2022Kleopatra from './broz-2022-kleopatra.json';
import descamps2011Kleopatra from './descamps-2011-kleopatra.json';
import berthier2014Sylvia from './berthier-2014-sylvia.json';
import marchis2010Eugenia from './marchis-2010-eugenia.json';
import marchis2008Binaries from './marchis-2008-binaries.json';
import broz2023Kalliope from './broz-2023-kalliope.json';
import pajuelo2018Camilla from './pajuelo-2018-camilla.json';
import marchis2014Hektor from './marchis-2014-hektor.json';
import jplRadarToutatis from './jpl-radar-toutatis.json';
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
  'naif-eurybates-pck': asFactSource(naifEurybatesPck),
  'naif-polymele-pck': asFactSource(naifPolymelePck),
  'mottola-2020-leucus': asFactSource(mottola2020Leucus),
  'brown-2021-queta': asFactSource(brown2021Queta),
  'nasa-dactyl': asFactSource(nasaDactyl),
  'mottola-2023-eurybates-orus': asFactSource(mottola2023EurybatesOrus),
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
  'morgado-2021-chariklo': asFactSource(morgado2021Chariklo),
  'braga-ribas-2023-chiron': asFactSource(bragaRibas2023Chiron),
  'collyer-2025-salacia': asFactSource(collyer2025Salacia),
  'lellouch-2017-varuna': asFactSource(lellouch2017Varuna),
  'fernandez-valenzuela-2019-varuna': asFactSource(
    fernandezValenzuela2019Varuna
  ),
  'kilic-2026-ixion': asFactSource(kilic2026Ixion),
  'hanus-2020-interamnia': asFactSource(hanus2020Interamnia),
  'carry-2019-daphne': asFactSource(carry2019Daphne),
  'scheirich-2019-moshup': asFactSource(scheirich2019Moshup),
  'rivkin-2025-yr4': asFactSource(rivkin2025Yr4),
  'nssdca-shoemaker-levy-9': asFactSource(nssdcaShoemakerLevy9),
  'liu-2025-tsuchinshan-atlas': asFactSource(liu2025TsuchinshanAtlas),
  'sekanina-kracht-2015-ison': asFactSource(sekaninaKracht2015Ison),
  'hui-li-2018-siding-spring': asFactSource(huiLi2018SidingSpring),
  'li-2016-siding-spring': asFactSource(li2016SidingSpring),
  'okoth-2026-mcnaught': asFactSource(okoth2026Mcnaught),
  'sekanina-chodas-2012-lovejoy': asFactSource(sekaninaChodas2012Lovejoy),
  'ye-2020-pons-brooks': asFactSource(ye2020PonsBrooks),
  'jewitt-2018-311p': asFactSource(jewitt2018311p),
  'moskovitz-2020-duende': asFactSource(moskovitz2020Duende),
  'cneos-2008-tc3': asFactSource(cneos2008Tc3),
  'lamy-2025-uranus': asFactSource(lamy2025Uranus),
  'esa-iso': asFactSource(esaIso),
  'sheppard-2018-chiminigagua': asFactSource(sheppard2018Chiminigagua),
  'pal-2012-dziewanna': asFactSource(pal2012Dziewanna),
  'rommel-2023-mani': asFactSource(rommel2023Mani),
  'dias-oliveira-2017-achlys': asFactSource(diasOliveira2017Achlys),
  'santos-sanz-2022-huya': asFactSource(santosSanz2022Huya),
  'rommel-2025-huya': asFactSource(rommel2025Huya),
  'vilenius-2012-chaos': asFactSource(vilenius2012Chaos),
  'buie-2020-leleakuhonua': asFactSource(buie2020Leleakuhonua),
  'grundy-2019-gkunhomdima': asFactSource(grundy2019Gkunhomdima),
  'nasa-neowise': asFactSource(nasaNeowise),
  'souami-2020-varda': asFactSource(souami2020Varda),
  'pereira-2025-chiron-rings': asFactSource(pereira2025ChironRings),
  'proudfoot-2026-varda': asFactSource(proudfoot2026Varda),
  'sharkey-2026-kamooalewa': asFactSource(sharkey2026Kamooalewa),
  'marchis-2021-kleopatra': asFactSource(marchis2021Kleopatra),
  'broz-2021-kleopatra': asFactSource(broz2021Kleopatra),
  'broz-2022-kleopatra': asFactSource(broz2022Kleopatra),
  'descamps-2011-kleopatra': asFactSource(descamps2011Kleopatra),
  'berthier-2014-sylvia': asFactSource(berthier2014Sylvia),
  'marchis-2010-eugenia': asFactSource(marchis2010Eugenia),
  'marchis-2008-binaries': asFactSource(marchis2008Binaries),
  'broz-2023-kalliope': asFactSource(broz2023Kalliope),
  'pajuelo-2018-camilla': asFactSource(pajuelo2018Camilla),
  'marchis-2014-hektor': asFactSource(marchis2014Hektor),
  'jpl-radar-toutatis': asFactSource(jplRadarToutatis),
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
