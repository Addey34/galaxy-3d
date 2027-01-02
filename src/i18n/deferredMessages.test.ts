import { readFileSync, readdirSync, statSync } from 'fs';
import { join, relative, sep } from 'path';
import { describe, expect, it } from 'vitest';
import { BUILD_ONLY_DIRS } from '@/buildOnly';
import { cardEn } from './dict-card-en';
import { cardFr } from './dict-card-fr';
import { cardEs } from './dict-card-es';
import { cardPtBR } from './dict-card-pt-BR';
import { en } from './dict-en';
import { messages } from './allDictionaries';
import { LOCALES } from './locales';

/**
 * LES PHRASES DES BLOCS HORS DÉMARRAGE NE SONT LUES QUE PAR EUX (lot 52, piste C).
 *
 * `t()` ne connaît ces clés qu'une fois `loadDeferredMessages()` passé, et seuls les chargeurs de
 * ces morceaux l'attendent. Un module du DÉMARRAGE qui en lirait une afficherait la clé brute, sans
 * erreur : la liste ci-dessous est celle des modules hors démarrage autorisés, chacun avec le
 * morceau qui le charge.
 */
const DEFERRED_READERS: Record<string, string> = {
  'ui/atmosphereBlock.ts': 'cardBlocks',
  'ui/citiesBlock.ts': 'cardBlocks',
  'ui/craftBlock.ts': 'cardBlocks',
  // La table des satellites à modèle nomme les clés de leurs phrases ; ses lecteurs (couche et fiche des
  // satellites) attendent `loadDeferredMessages()` avant de les lire.
  'config/craftModels.ts': 'satelliteLayer',
  // Le choix de la phrase des dates (GAL-PRODUCT-MATURITY-002) : il NOMME les clés. Ses lecteurs les ont :
  // le journal et le moteur du bandeau de surface (`loadEngine`) attendent `loadDeferredMessages()`.
  'core/imageryProvenance.ts': 'imageryProvenance',
  'ui/craftInspector.ts': 'craftInspector',
  'ui/craftPresence.ts': 'craftPresence',
  'ui/satelliteLayer.ts': 'satelliteLayer',
  'ui/satelliteCard.ts': 'satelliteLayer',
  'ui/discoveryBlock.ts': 'cardBlocks',
  'ui/imaginedReliefBlock.ts': 'cardBlocks',
  'ui/instrumentsBlock.ts': 'cardBlocks',
  'ui/missionsBlock.ts': 'cardBlocks',
  'ui/notablePlacesBlock.ts': 'cardBlocks',
  'ui/observationBlock.ts': 'cardBlocks',
  'ui/marsDustBlock.ts': 'cardBlocks',
  'ui/stonesBlock.ts': 'cardBlocks',
  'ui/quakesBlock.ts': 'cardBlocks',
  'ui/quakeLayer.ts': 'quakeLayer',
  'ui/ancientEarthBlock.ts': 'cardBlocks',
  'ui/ancientEarthLayer.ts': 'ancientEarthLayer',
  'ui/moonFlashesBlock.ts': 'cardBlocks',
  'ui/moonFlashLayer.ts': 'moonFlashLayer',
  'ui/newCratersBlock.ts': 'cardBlocks',
  'ui/newCraterLayer.ts': 'newCraterLayer',
  'ui/iceJetsBlock.ts': 'cardBlocks',
  'ui/tsunamisBlock.ts': 'cardBlocks',
  'ui/travellersBlock.ts': 'cardBlocks',
  'ui/rainBlock.ts': 'cardBlocks',
  'ui/oceanFloorBlock.ts': 'cardBlocks',
  'ui/redSpotBlock.ts': 'cardBlocks',
  'ui/nightLightsBlock.ts': 'cardBlocks',
  // Une grande surface en toutes lettres : ses lecteurs (banquise, ozone) ont attendu `loadDeferredMessages()` dans leur `load`.
  'ui/heightText.ts': 'heightText',
  'ui/beltBlock.ts': 'cardBlocks',
  'ui/beltLayer.ts': 'beltLayer',
  'ui/forestBlock.ts': 'cardBlocks',
  'ui/ozoneBlock.ts': 'cardBlocks',
  'ui/ozoneLayer.ts': 'ozoneLayer',
  'ui/orbitCrowdBlock.ts': 'cardBlocks',
  'ui/orbitCrowdLayer.ts': 'orbitCrowdLayer',
  'ui/nightLightsLayer.ts': 'nightLightsLayer',
  'ui/redSpotLayer.ts': 'redSpotLayer',
  'ui/oceanFloorLayer.ts': 'oceanFloorLayer',
  'ui/peopleBlock.ts': 'cardBlocks',
  'ui/peopleLayer.ts': 'peopleLayer',
  'ui/gravityBlock.ts': 'cardBlocks',
  'ui/gravityLayer.ts': 'gravityLayer',
  'ui/driftBlock.ts': 'cardBlocks',
  'ui/driftLayer.ts': 'driftLayer',
  'ui/magneticBlock.ts': 'cardBlocks',
  'ui/magneticLayer.ts': 'magneticLayer',
  'ui/seaIceBlock.ts': 'cardBlocks',
  'ui/seaIceLayer.ts': 'seaIceLayer',
  'ui/warmingBlock.ts': 'cardBlocks',
  'ui/warmingLayer.ts': 'warmingLayer',
  'ui/moonHeatBlock.ts': 'cardBlocks',
  'ui/moonHeatLayer.ts': 'moonHeatLayer',
  'ui/dustDevilsBlock.ts': 'cardBlocks',
  'ui/dustDevilLayer.ts': 'dustDevilLayer',
  'ui/launchesBlock.ts': 'cardBlocks',
  'ui/launchLayer.ts': 'launchLayer',
  'ui/seaLevelBlock.ts': 'cardBlocks',
  'ui/seaLevelLayer.ts': 'seaLevelLayer',
  'ui/eruptionsBlock.ts': 'cardBlocks',
  'ui/eruptionLayer.ts': 'eruptionLayer',
  'ui/lightningBlock.ts': 'cardBlocks',
  'ui/volcanoesBlock.ts': 'cardBlocks',
  'ui/volcanoLayer.ts': 'volcanoLayer',
  'ui/stoneOrbitLayer.ts': 'stoneOrbitLayer',
  'ui/earthEvents.ts': 'earthEventsModule',
  'ui/sunSpotsBlock.ts': 'cardBlocks',
  'ui/sunFlaresBlock.ts': 'cardBlocks',
  'ui/cometTailsBlock.ts': 'cardBlocks',
  'ui/moonShadowsBlock.ts': 'cardBlocks',
  'ui/interiorBlock.ts': 'cardBlocks',
  'ui/samplesBlock.ts': 'cardBlocks',
  'core/returnedSamples.ts': 'cardBlocks',
  'core/interior.ts': 'cardBlocks',
  'ui/frontierLayer.ts': 'frontierLayer',
  // Les boules de feu (lot 42) : le lanceur des événements terrestres attend `loadDeferredMessages()` avec le module.
  'core/earthEventLayers.ts': 'earthEventsModule',
  'ui/earthEventVisit.ts': 'earthEventsModule',
  'ui/magneticShield.ts': 'frontierLayer',
  'ui/labSkyView.ts': 'labSkyView',
  'ui/labMarsAir.ts': 'labSkyView',
  'ui/labAnalemma.ts': 'labSkyView',
  'ui/morningLine.ts': 'cardBlocks',
  'ui/labTripView.ts': 'labTripView',
  'ui/labTransitView.ts': 'labTransitView',
  'ui/sunTransitView.ts': 'sunTransitView',
  'ui/surfaceEditionsBlock.ts': 'cardBlocks',
  'ui/tumbleBlock.ts': 'cardBlocks',
  'ui/lifespanBlock.ts': 'cardBlocks',
  // Le laboratoire scientifique (GAL-SCIENCE-LAB-001) : le bloc de la fiche part avec les blocs, la coque, ses
  // composants partagés et les trois expériences avec le laboratoire.
  'ui/labBlock.ts': 'cardBlocks',
  // Le journal de mission (GAL-INSTRUMENTAL-EXPLORATION-001) : son bouton part avec les blocs de fiche, sa
  // surface est un morceau à part, dont le lanceur attend `loadDeferredMessages()`.
  'ui/missionJournalBlock.ts': 'cardBlocks',
  'ui/missionJournal.ts': 'missionJournal',
  'ui/labPanel.ts': 'labPanel',
  'ui/labExperiments.ts': 'labPanel',
  'ui/labShared.ts':
    'labPanel, labGravityView, labScaleView, labOrbitView, labLightView, labEnergyView, labAtmosphereView',
  'ui/labGravityView.ts': 'labGravityView',
  'ui/labScaleView.ts': 'labScaleView',
  'ui/labOrbitView.ts': 'labOrbitView',
  'ui/labLightView.ts': 'labLightView',
  'ui/labEnergyView.ts': 'labEnergyView',
  // L'explorateur de profils atmosphériques (GAL-ATMOSPHERE-SCIENCE-002) : la vue et son dessin partent avec leur expérience.
  'ui/labAtmosphereView.ts': 'labAtmosphereView',
  'ui/labAtmosphereChart.ts': 'labAtmosphereView',
  'ui/placesBlock.ts': 'cardBlocks',
  'ui/positionProvenance.ts': 'cardBlocks',
  'ui/ringBlock.ts': 'cardBlocks',
  'ui/shapeOriginBlock.ts': 'cardBlocks',
  'ui/paletteSearch.ts': 'paletteSearch',
  'ui/exoplanetCard.ts': 'exoplanetCard',
  // Table des méthodes, partagée par la fiche du ciel et l'exploration d'un système : elle part avec eux.
  'ui/exoplanetMethods.ts': 'exoplanetCard, systemExplorer',
  'ui/deepSkyCard.ts': 'deepSkyCard',
  // La table des types OpenNGC, partagée par la fiche du ciel profond et l'espace profond (GAL-UNIVERSE-EXPANSION-001).
  'ui/deepSkyTypes.ts': 'deepSkyCard, deepSpaceView',
  'ui/deepSpaceView.ts': 'deepSpaceView',
  'ui/scaleLadder.ts': 'deepSpaceView, stellarView',
  'ui/neighbourCard.ts': 'neighbourCard',
  'ui/neighbourLayer.ts': 'neighbourLayer',
  'ui/stellarView.ts': 'stellarView',
  'ui/stellarVisit.ts': 'stellarVisit',
  'ui/systemExplorer.ts': 'systemExplorer',
  'ui/transitPanel.ts': 'transitPanel',
  'ui/systemView.ts': 'systemView',
  'ui/formationMarker.ts': 'formationMarker',
  'components/surface/compareCurtain.ts': 'compareCurtain',
  'ui/skyLook.ts': 'skyLook',
  // La navigation immersive (GAL-IMMERSIVE-EXPLORATION-003) : menu des destinations et légendes de visite.
  'ui/webxr.ts': 'webxr',
  'ui/webxrTourMenu.ts': 'webxr',
  'ui/webxrTime.ts': 'webxr',
  // La mesure du relief (GAL-SURFACE-SCIENCE-001) : le bloc de la fiche part avec les blocs, la carte avec son morceau.
  'ui/surfaceMeasureBlock.ts': 'cardBlocks',
  'ui/surfaceMeasure.ts': 'surfaceMeasure',
  'core/measureDisplay.ts': 'surfaceMeasure',
  // La couche des bâtiments 3D n'est importée par `surfacePanel` qu'une fois son moteur chargé, et
  // `loadEngine` attend les phrases (GAL-PRODUCT-MATURITY-002).
  'ui/buildingsOverlay.ts': 'buildingsOverlay',
  'ui/weatherInspector.ts': 'weatherInspector',
  'core/inspectDisplay.ts': 'weatherInspector',
};

/**
 * LES LIBELLÉS DES FAITS (GAL-PRODUCT-MATURITY-002). `stat.*`, `fact.*` et `detail.*` sont dans les
 * dictionnaires des fiches, et des modules du DÉMARRAGE les nomment : c'est permis pour ces seuls
 * préfixes, parce que rien n'en traduit avant `config/cardFacts.ts`, qui attend leur arrivée avec la
 * provenance (`factProvenancePending`). Un module de cette table qui lirait une autre clé des fiches
 * rougit ; un témoin vérifie que chacun en nomme bien une.
 */
const GATED_BY_FACT_PROVENANCE: Record<string, string> = {
  'config/factSources.ts':
    'nomme les précisions et la raison « pas encore sourcée »',
  'core/bodyFacts.ts': 'compare une clé de libellé',
  'core/factQuantity.ts': 'choisit la clé du libellé d’une grandeur',
  'core/labFacts.ts':
    'choisit des précisions pour le laboratoire (hors démarrage)',
  'ui/bodyInfo.ts':
    'traduit les faits et leurs sources, listes vides tant que la provenance est attendue',
};

const FACT_PREFIXES = /^(stat|fact|detail)\./;

const SRC = join(__dirname, '..');

function shippedModules(dir = SRC): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = relative(SRC, full).split(sep).join('/');
    if (statSync(full).isDirectory()) {
      if (!BUILD_ONLY_DIRS.some((d) => rel === d || rel.startsWith(`${d}/`)))
        out.push(...shippedModules(full));
    } else if (/\.ts$/.test(name) && !/\.(test|d)\.ts$/.test(name))
      out.push(rel);
  }
  return out;
}

describe('phrases des blocs hors démarrage (lot 52, piste C)', () => {
  it('aucun module du démarrage ne lit une de ces clés', () => {
    const keys = Object.keys(cardEn);
    const readers = new Set<string>();
    const gated = new Set<string>();
    for (const rel of shippedModules()) {
      if (/^i18n\/dict-/.test(rel)) continue;
      const code = readFileSync(join(SRC, rel), 'utf8');
      const read = keys.filter(
        (k) => code.includes(`'${k}'`) || code.includes(`"${k}"`)
      );
      if (rel in GATED_BY_FACT_PROVENANCE) {
        expect(
          read.filter((k) => !FACT_PREFIXES.test(k)),
          `${rel} lit une clé des fiches que la provenance ne garde pas`
        ).toEqual([]);
        if (read.length > 0) gated.add(rel);
      } else if (read.length > 0) readers.add(rel);
    }
    // LE TÉMOIN : chaque lecteur autorisé lit bien au moins une clé.
    expect([...readers].sort()).toEqual(Object.keys(DEFERRED_READERS).sort());
    expect([...gated].sort()).toEqual(
      Object.keys(GATED_BY_FACT_PROVENANCE).sort()
    );
  });

  it('aucune clé n’est dans les deux dictionnaires d’une langue', () => {
    for (const key of Object.keys(cardEn))
      expect(en, key).not.toHaveProperty(key);
  });

  it('les quatre langues ont les mêmes clés, et les pages générées les voient toutes', () => {
    const keys = Object.keys(cardEn).sort();
    for (const dict of [cardFr, cardEs, cardPtBR])
      expect(Object.keys(dict).sort()).toEqual(keys);
    for (const locale of LOCALES)
      for (const key of keys)
        expect(messages[locale], `${locale} ${key}`).toHaveProperty(key);
  });
});
