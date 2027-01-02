/**
 * LES BLOCS DE LA FICHE QUI NE SERVENT QU'UNE FOIS UNE FICHE OUVERTE, en un seul morceau
 * chargé à la PREMIÈRE ouverture (lot 44).
 *
 * POURQUOI, MESURÉ : le lot 43 avait laissé le budget JavaScript du démarrage à 22 063 octets de
 * marge, et son handoff disait que le lot suivant ajoutant du code statique devait d'abord faire
 * de la place. Le bloc « Découverte » en coûtait environ huit kilo-octets. Or ces quatre blocs
 * n'agissent pas avant qu'une fiche existe : ils interrogent `bodyInfo.currentBody()` à la cadence
 * de l'interface et restent masqués tant qu'il rend `null`. Les payer au démarrage, c'était payer
 * pour rien la visite de quelqu'un qui n'ouvre aucune fiche.
 *
 * Ce qui RESTE au démarrage, délibérément : la fiche elle-même (`ui/bodyInfo.ts`). Le bloc de position
 * est venu ici le 2026-12-26 : la fiche ne reçoit plus que son texte (`PositionText`). Les chaînes anglaises restent aussi dans le
 * dictionnaire statique, qui est le repli de `t()` et dérive `MessageKey`.
 */
import type { PublicAPI } from '@/SolarSystemApp';
import type { BodyInfoPanel } from './bodyInfo';
import { setupAncientEarthBlock } from './ancientEarthBlock';
import { setupAtmosphereBlock } from './atmosphereBlock';
import { setupCitiesBlock } from './citiesBlock';
import { setupCometTailsBlock } from './cometTailsBlock';
import type { CraftApproach, CraftOpener } from './craftAccess';
import { setupCraftBlock } from './craftBlock';
import { setupDiscoveryBlock } from './discoveryBlock';
import { setupImaginedReliefBlock } from './imaginedReliefBlock';
import { setupInstrumentsBlock } from './instrumentsBlock';
import { setupInteriorBlock } from './interiorBlock';
import { setupLabBlock } from './labBlock';
import { setupLifespanBlock } from './lifespanBlock';
import { setupMarsDustBlock } from './marsDustBlock';
import { setupMissionJournalBlock } from './missionJournalBlock';
import { setupMissionsBlock } from './missionsBlock';
import { setupMoonShadowsBlock } from './moonShadowsBlock';
import { setupNotablePlacesBlock } from './notablePlacesBlock';
import type { ObservationActions } from './observationAccess';
import { setupObservationBlock } from './observationBlock';
import { setupPlacesBlock } from './placesBlock';
import { setupPositionProvenance } from './positionProvenance';
import { setupQuakesBlock } from './quakesBlock';
import { setupMoonFlashesBlock } from './moonFlashesBlock';
import { setupIceJetsBlock } from './iceJetsBlock';
import { setupEruptionsBlock } from './eruptionsBlock';
import { setupSeaLevelBlock } from './seaLevelBlock';
import { setupLaunchesBlock } from './launchesBlock';
import { setupDustDevilsBlock } from './dustDevilsBlock';
import { setupMoonHeatBlock } from './moonHeatBlock';
import { setupWarmingBlock } from './warmingBlock';
import { setupSeaIceBlock } from './seaIceBlock';
import { setupMagneticBlock } from './magneticBlock';
import { setupDriftBlock } from './driftBlock';
import { setupGravityBlock } from './gravityBlock';
import { setupTravellersBlock } from './travellersBlock';
import { setupPeopleBlock } from './peopleBlock';
import { setupRainBlock } from './rainBlock';
import { setupOceanFloorBlock } from './oceanFloorBlock';
import { setupNightLightsBlock } from './nightLightsBlock';
import { setupOrbitCrowdBlock } from './orbitCrowdBlock';
import { setupOzoneBlock } from './ozoneBlock';
import { setupForestBlock } from './forestBlock';
import { setupBeltBlock } from './beltBlock';
import { setupRedSpotBlock } from './redSpotBlock';
import { setupLightningBlock } from './lightningBlock';
import { setupTsunamisBlock } from './tsunamisBlock';
import { setupNewCratersBlock } from './newCratersBlock';
import { setupVolcanoesBlock } from './volcanoesBlock';
import { setupRingBlock } from './ringBlock';
import { setupSamplesBlock } from './samplesBlock';
import { setupShapeOriginBlock } from './shapeOriginBlock';
import { setupStonesBlock } from './stonesBlock';
import { setupSunFlaresBlock } from './sunFlaresBlock';
import { setupSunSpotsBlock } from './sunSpotsBlock';
import { setupSurfaceEditionsBlock } from './surfaceEditionsBlock';
import { setupSurfaceMeasureBlock } from './surfaceMeasureBlock';
import { setupTumbleBlock } from './tumbleBlock';

export function setupCardBlocks(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel,
  openCraft: CraftOpener,
  observation: ObservationActions,
  approachCraft: CraftApproach
): void {
  setupPositionProvenance(api, bodyInfo);
  setupLifespanBlock(api, bodyInfo);
  setupDiscoveryBlock(api, bodyInfo);
  setupAtmosphereBlock(api, bodyInfo);
  setupCitiesBlock(api, bodyInfo, observation);
  setupNotablePlacesBlock(api, bodyInfo, observation);
  setupRingBlock(api, bodyInfo);
  setupSunSpotsBlock(api, bodyInfo);
  setupSunFlaresBlock(api, bodyInfo);
  setupMarsDustBlock(api, bodyInfo, observation);
  setupCometTailsBlock(api, bodyInfo);
  setupMoonShadowsBlock(api, bodyInfo);
  setupInteriorBlock(api, bodyInfo);
  setupSamplesBlock(api, bodyInfo);
  setupStonesBlock(api, bodyInfo, observation);
  setupQuakesBlock(api, bodyInfo);
  setupMoonFlashesBlock(api, bodyInfo);
  setupNewCratersBlock(api, bodyInfo);
  setupIceJetsBlock(api, bodyInfo);
  setupAncientEarthBlock(api, bodyInfo);
  setupLightningBlock(api, bodyInfo);
  setupLaunchesBlock(api, bodyInfo);
  setupDustDevilsBlock(api, bodyInfo, observation);
  setupMoonHeatBlock(api, bodyInfo);
  setupWarmingBlock(api, bodyInfo);
  setupSeaIceBlock(api, bodyInfo);
  setupMagneticBlock(api, bodyInfo);
  setupDriftBlock(api, bodyInfo);
  setupGravityBlock(api, bodyInfo);
  setupTravellersBlock(api, bodyInfo);
  setupPeopleBlock(api, bodyInfo);
  setupRainBlock(api, bodyInfo);
  setupOceanFloorBlock(api, bodyInfo);
  setupNightLightsBlock(api, bodyInfo);
  setupOrbitCrowdBlock(api, bodyInfo);
  setupOzoneBlock(api, bodyInfo);
  setupForestBlock(api, bodyInfo);
  setupBeltBlock(api, bodyInfo, observation.playback);
  setupRedSpotBlock(api, bodyInfo);
  setupSeaLevelBlock(api, bodyInfo);
  setupEruptionsBlock(api, bodyInfo, observation);
  setupTsunamisBlock(api, bodyInfo, observation.playback);
  setupVolcanoesBlock(api, bodyInfo);
  setupMissionsBlock(api, bodyInfo);
  setupInstrumentsBlock(api, bodyInfo);
  setupCraftBlock(api, bodyInfo, openCraft, approachCraft);
  setupLabBlock(api, bodyInfo, observation);
  setupMissionJournalBlock(api, bodyInfo, observation);
  setupPlacesBlock(api, bodyInfo);
  setupObservationBlock(api, bodyInfo, openCraft, observation);
  setupSurfaceEditionsBlock(api, bodyInfo);
  setupImaginedReliefBlock(api, bodyInfo);
  setupShapeOriginBlock(api, bodyInfo);
  setupTumbleBlock(api, bodyInfo);
  setupSurfaceMeasureBlock(api, bodyInfo, observation);
}
