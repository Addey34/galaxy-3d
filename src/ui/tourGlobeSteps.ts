/**
 * LES ÉTAPES D'UNE VISITE QUI DESSINENT SUR UN GLOBE : chacune charge sa couche, la montre et y mène la caméra. Un morceau à part, demandé par
 * `ui/tourPlayer` à la première de ces étapes : le lecteur, lui, pèse sur chaque ouverture par lien direct.
 */
import { oceanPlace } from '@/core/oceanFloor';
import { redSpotSize } from '@/core/redSpot';
import { beltScene } from '@/core/beltGaps';
import { crowdScene } from '@/core/orbitCrowd';
import { ozoneMap } from '@/core/ozoneHole';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import type { TourRuntimeHost, TourSignal } from '@/core/tourEngine';
import type { setupPlaceDive } from './placeDive';
import type { QuakeLayer } from './quakeLayer';
import type { AncientEarthLayer } from './ancientEarthLayer';
import type { MoonFlashLayer } from './moonFlashLayer';
import type { NewCraterLayer } from './newCraterLayer';
import type { IceJetEnvironment, IceJetLayer } from './iceJetLayer';
import type { EruptionLayer } from './eruptionLayer';
import type { SeaLevelLayer } from './seaLevelLayer';
import type { LaunchLayer } from './launchLayer';
import type { DevilEnvironment, DevilLayer } from './dustDevilLayer';
import type { MoonHeatLayer } from './moonHeatLayer';
import type { WarmingLayer } from './warmingLayer';
import type { SeaIceLayer } from './seaIceLayer';
import type { MagneticLayer } from './magneticLayer';
import type { DriftLayer } from './driftLayer';
import type { GravityLayer } from './gravityLayer';
import type { TravellerLayer } from './travellerLayer';
import type { PeopleLayer } from './peopleLayer';
import type { RainLayer } from './rainLayer';
import type { OceanFloorLayer } from './oceanFloorLayer';
import type { RedSpotLayer } from './redSpotLayer';
import type { NightLightsLayer } from './nightLightsLayer';
import type { CrowdEnvironment, OrbitCrowdLayer } from './orbitCrowdLayer';
import type { OzoneLayer } from './ozoneLayer';
import type { ForestLayer } from './forestLayer';
import type { BeltEnvironment, BeltLayer } from './beltLayer';
import type { LightningLayer } from './lightningLayer';
import type { TsunamiLayer } from './tsunamiLayer';
import type { VolcanoLayer } from './volcanoLayer';

export type GlobeStepName =
  | 'showQuakes'
  | 'showVolcanoes'
  | 'showMoonFlashes'
  | 'showLightning'
  | 'showWarming'
  | 'showSeaIce'
  | 'showMagneticPole'
  | 'showDrift'
  | 'showGravity'
  | 'showTravellers'
  | 'showPeople'
  | 'showRain'
  | 'drainOcean'
  | 'showRedSpot'
  | 'showLights'
  | 'showCrowd'
  | 'showOzone'
  | 'showForest'
  | 'showBelt'
  | 'showMoonHeat'
  | 'showDustDevils'
  | 'showLaunches'
  | 'showSeaLevel'
  | 'showEruptions'
  | 'showTsunamis'
  | 'showIceJets'
  | 'showNewCraters'
  | 'showAncientEarth'
  | 'showPlates';
export type GlobeSteps = Pick<TourRuntimeHost, GlobeStepName> & {
  /** Efface tout ce que la visite a dessiné. */
  hide(): void;
};

export function createGlobeSteps({
  globeEnvironment,
  placeDive,
  signal,
}: {
  globeEnvironment: DevilEnvironment &
    IceJetEnvironment &
    CrowdEnvironment &
    BeltEnvironment;
  placeDive: ReturnType<typeof setupPlaceDive>;
  /** La visite en cours. */
  signal: () => TourSignal;
}): GlobeSteps {
  let quakes: QuakeLayer | undefined;
  let ancientEarth: AncientEarthLayer | undefined;
  let moonFlashes: MoonFlashLayer | undefined;
  let newCraters: NewCraterLayer | undefined;
  let iceJets: IceJetLayer | undefined;
  let eruptions: EruptionLayer | undefined;
  let seaLevel: SeaLevelLayer | undefined;
  let launches: LaunchLayer | undefined;
  let devils: DevilLayer | undefined;
  let moonHeat: MoonHeatLayer | undefined;
  let warming: WarmingLayer | undefined;
  let seaIce: SeaIceLayer | undefined;
  let magnetic: MagneticLayer | undefined;
  let drifting: DriftLayer | undefined;
  let gravity: GravityLayer | undefined;
  let travellers: TravellerLayer | undefined;
  let people: PeopleLayer | undefined;
  let rain: RainLayer | undefined;
  let ocean: OceanFloorLayer | undefined;
  let redSpot: RedSpotLayer | undefined;
  let lights: NightLightsLayer | undefined;
  let crowd: OrbitCrowdLayer | undefined;
  let ozone: OzoneLayer | undefined;
  let forest: ForestLayer | undefined;
  let belt: BeltLayer | undefined;
  let lightning: LightningLayer | undefined;
  let tsunamis: TsunamiLayer | undefined;
  let volcanoes: VolcanoLayer | undefined;

  return {
    showQuakes: async (world, quake) => {
      const run = signal();
      const chunk = await import('./quakeLayer').catch(() => null);
      quakes ??= chunk?.quakeLayer(globeEnvironment);
      const place = await quakes?.open(world, quake, () => !run.cancelled);
      return !!place && placeDive.dive(place);
    },
    showVolcanoes: async (name) => {
      const run = signal();
      const chunk = await import('./volcanoLayer').catch(() => null);
      volcanoes ??= chunk?.volcanoLayer(globeEnvironment);
      const file = await volcanoes?.load().catch(() => null);
      if (!chunk || !file || run.cancelled) return false;
      const volcano = volcanoes!.named(file, name);
      volcanoes!.show(file, volcano);
      return !!volcano && placeDive.dive(chunk.volcanoPlace(volcano));
    },
    showMoonFlashes: async (id) => {
      const run = signal();
      const chunk = await import('./moonFlashLayer').catch(() => null);
      moonFlashes ??= chunk?.moonFlashLayer(globeEnvironment);
      const file = await moonFlashes?.load().catch(() => null);
      if (!chunk || !file || run.cancelled) return false;
      const mark = chunk.pickMark(file, id);
      moonFlashes!.show(file, mark);
      return !!mark && placeDive.dive(chunk.flashPlace(mark));
    },
    showLightning: async ({ world, month = 0, place }) => {
      const run = signal();
      const chunk = await import('./lightningLayer').catch(() => null);
      lightning ??= chunk?.lightningLayer(globeEnvironment);
      if (!lightning) return false;
      if (world === 'jupiter') {
        const file = await lightning.load(world).catch(() => null);
        if (!file || run.cancelled) return false;
        lightning.showJupiter(file);
        return placeDive.dive(lightning.dive(world, null, true));
      }
      const file = await lightning.load(world).catch(() => null);
      if (!file || run.cancelled) return false;
      const picked = file.places.find(({ id }) => id === place) ?? null;
      const shown = await lightning
        .showEarth(file, month, picked)
        .catch(() => false);
      if (!shown || run.cancelled) return false;
      return placeDive.dive(lightning.dive(world, picked, true));
    },
    showBelt: async ({ view }, again) => {
      const run = signal();
      const chunk = await import('./beltLayer').catch(() => null);
      belt ??= chunk?.beltLayer(globeEnvironment);
      const file = await belt?.load().catch(() => null);
      const scene = beltScene(view);
      if (!file || !scene || run.cancelled) return false;
      if (!again) belt!.show(file, scene);
      await belt!.frame('caption');
      return !run.cancelled && belt!.isShown();
    },
    showForest: async ({ view }, again) => {
      const run = signal();
      const chunk = await import('./forestLayer').catch(() => null);
      forest ??= chunk?.forestLayer(globeEnvironment);
      const file = await forest?.load().catch(() => null);
      if (!chunk || !file || run.cancelled) return false;
      if (!again) forest!.show(file, null, view);
      return placeDive.dive(chunk.forestDive(view, 'caption'));
    },
    showOzone: async ({ view, play }, again) => {
      const run = signal();
      const chunk = await import('./ozoneLayer').catch(() => null);
      ozone ??= chunk?.ozoneLayer(globeEnvironment);
      const maps = await ozone?.load().catch(() => null);
      if (!maps || run.cancelled) return false;
      const map = ozoneMap(maps.file, view);
      if (!again) ozone!.show(maps, map, null);
      await ozone!.frame('caption');
      if (run.cancelled || !ozone!.isShown()) return false;
      // Les années ne défilent qu'une fois arrivé, sinon on les manquerait en route.
      if (play) ozone!.play(maps, map);
      return true;
    },
    showCrowd: async ({ view, play }, again) => {
      const run = signal();
      const chunk = await import('./orbitCrowdLayer').catch(() => null);
      crowd ??= chunk?.orbitCrowdLayer(globeEnvironment);
      const file = await crowd?.load().catch(() => null);
      const scene = crowdScene(view);
      if (!file || !scene || run.cancelled) return false;
      if (!again) crowd!.show(file, scene);
      await crowd!.frame('caption');
      if (run.cancelled || !crowd!.isShown()) return false;
      // Les mois ne défilent qu'une fois arrivé, sinon on les manquerait en route.
      if (play) crowd!.play();
      return true;
    },
    showLights: async ({ view, from, to, change }, again) => {
      const run = signal();
      const chunk = await import('./nightLightsLayer').catch(() => null);
      lights ??= chunk?.nightLightsLayer(globeEnvironment);
      const file = await lights?.load().catch(() => null);
      if (!chunk || !file || run.cancelled) return false;
      if (!again)
        lights!.show(file, change ? to : from, { since: change ? from : null });
      const arrived = await placeDive.dive(chunk.lightsDive(view, 'caption'));
      // Les années ne défilent qu'une fois arrivé, sinon on les manquerait en route.
      if (arrived && !run.cancelled && !change && to !== from) lights!.play(to);
      return arrived;
    },
    showRedSpot: async ({ size }) => {
      const run = signal();
      const [chunk] = await Promise.all([
        import('./redSpotLayer').catch(() => null),
        loadDeferredMessages(),
      ]);
      redSpot ??= chunk?.redSpotLayer(globeEnvironment);
      const wanted = redSpotSize(size);
      if (!redSpot || !wanted || run.cancelled) return false;
      redSpot.show(wanted);
      return placeDive.dive(redSpot.dive('caption'));
    },
    drainOcean: async ({ view, from, to }, again) => {
      const run = signal();
      const chunk = await import('./oceanFloorLayer').catch(() => null);
      ocean ??= chunk?.oceanFloorLayer(globeEnvironment);
      const file = await ocean?.load().catch(() => null);
      if (!chunk || !file || run.cancelled) return false;
      if (!again)
        ocean!.show(file, from, { place: oceanPlace(view), above: true });
      const arrived = await placeDive.dive(chunk.oceanDive(view, 'caption'));
      // La mer ne bouge qu'une fois arrivé, sinon on la manquerait en route.
      if (arrived && !run.cancelled) ocean!.drain(to);
      return arrived;
    },
    showRain: async ({ place }, again) => {
      const run = signal();
      const chunk = await import('./rainLayer').catch(() => null);
      rain ??= chunk?.rainLayer(globeEnvironment);
      const rivers = await rain?.load().catch(() => null);
      if (!chunk || !rivers || run.cancelled) return false;
      if (!again)
        rain!.show(rivers, place ? chunk.rainDrops(rivers, place) : []);
      const arrived = await placeDive.dive(
        chunk.rainDive(rain!.paths(), 'caption')
      );
      // Les gouttes partent une fois arrivé, sinon on les manquerait en route.
      if (arrived && !run.cancelled) rain!.replay();
      return arrived;
    },
    showPeople: async ({ view, year, until }, again) => {
      const run = signal();
      const chunk = await import('./peopleLayer').catch(() => null);
      people ??= chunk?.peopleLayer(globeEnvironment);
      const file = await people?.load().catch(() => null);
      if (!chunk || !file || run.cancelled) return false;
      if (!again)
        people!.show(file, file.years.indexOf(year), {
          half: view === 'half',
          americas: view === 'americas',
        });
      const arrived = await placeDive.dive(chunk.peopleDive(view));
      // Les siècles défilent une fois arrivé, sinon on les manquerait en route.
      if (arrived && until !== undefined && !run.cancelled)
        people!.play(file.years.indexOf(until));
      return arrived;
    },
    showTravellers: async ({ traveller = null, day = 0, play }, again) => {
      const run = signal();
      const chunk = await import('./travellerLayer').catch(() => null);
      travellers ??= chunk?.travellerLayer(globeEnvironment);
      const file = await travellers?.load().catch(() => null);
      if (!chunk || !file || run.cancelled) return false;
      if (!again) travellers!.show(file, traveller, day, !!play);
      return placeDive.dive(chunk.travellerDive(traveller));
    },
    showGravity: async ({ world, place }) => {
      const run = signal();
      const chunk = await import('./gravityLayer').catch(() => null);
      gravity ??= chunk?.gravityLayer(globeEnvironment);
      const map = await gravity?.load(world).catch(() => null);
      if (!chunk || !map || run.cancelled) return false;
      const spot = chunk.gravitySpot(map, place);
      gravity!.show(map, spot);
      return placeDive.dive(chunk.gravityDive(world, spot));
    },
    showDrift: async ({ place, months = 0, play }, again) => {
      const run = signal();
      const chunk = await import('./driftLayer').catch(() => null);
      drifting ??= chunk?.driftLayer(globeEnvironment);
      const drift = await drifting?.load().catch(() => null);
      const spot = drift && chunk?.driftSpot(drift.file, place);
      if (!chunk || !drift || !spot || run.cancelled) return false;
      if (!again)
        drifting!.cast(
          drift,
          spot,
          chunk.stepAfter(drift.file, months),
          !!play
        );
      return placeDive.dive(chunk.driftDive(spot));
    },
    showMagneticPole: async ({ year, place, play }, again) => {
      const run = signal();
      const chunk = await import('./magneticLayer').catch(() => null);
      magnetic ??= chunk?.magneticLayer(globeEnvironment);
      const file = await magnetic?.load().catch(() => null);
      if (!chunk || !file || run.cancelled) return false;
      const spot = chunk.compassSpot(file, place);
      if (!again) {
        magnetic!.show(file, { year, spot });
        if (play) magnetic!.play(file, year);
      }
      return placeDive.dive(chunk.compassDive(spot));
    },
    showSeaIce: async ({ pole, month, year, play }, again) => {
      const run = signal();
      const chunk = await import('./seaIceLayer').catch(() => null);
      seaIce ??= chunk?.seaIceLayer(globeEnvironment);
      const ice = await seaIce?.load().catch(() => null);
      if (!chunk || !ice || run.cancelled) return false;
      const view = { pole, month: month - 1, year };
      if (!again) {
        if (play) seaIce!.play(ice, view, play);
        else seaIce!.show(ice, view);
      }
      return placeDive.dive(chunk.iceDive(pole));
    },
    showWarming: async ({ year, place, play }, again) => {
      const run = signal();
      const chunk = await import('./warmingLayer').catch(() => null);
      warming ??= chunk?.warmingLayer(globeEnvironment);
      const map = await warming?.load().catch(() => null);
      if (!chunk || !map || run.cancelled) return false;
      const spot = chunk.warmingSpot(map.file, place);
      if (!again) {
        warming!.show(map, { year, spot });
        if (play) warming!.play(map, year);
      }
      return placeDive.dive(chunk.warmingDive(spot));
    },
    showMoonHeat: async (view) => {
      const run = signal();
      const chunk = await import('./moonHeatLayer').catch(() => null);
      moonHeat ??= chunk?.moonHeatLayer(globeEnvironment);
      const heat = await moonHeat?.load().catch(() => null);
      if (!chunk || !heat || run.cancelled) return false;
      const spot = chunk.spotOf(heat.file, view);
      moonHeat!.show(heat, spot);
      return placeDive.diveUntilReached(moonHeat!.dive(heat, spot, true));
    },
    showDustDevils: async (view) => {
      const run = signal();
      const chunk = await import('./dustDevilLayer').catch(() => null);
      devils ??= chunk?.dustDevilLayer(globeEnvironment);
      const file = await devils?.load().catch(() => null);
      if (!file || run.cancelled) return false;
      devils!.show(file, view);
      return placeDive.diveUntilReached(devils!.dive(file, view, true));
    },
    showLaunches: async ({ year, site: id, play }, again) => {
      const run = signal();
      const chunk = await import('./launchLayer').catch(() => null);
      launches ??= chunk?.launchLayer(globeEnvironment);
      const file = await launches?.load().catch(() => null);
      if (!chunk || !file || run.cancelled) return false;
      const site = file.sites.find((known) => known.id === id) ?? null;
      if (!again) {
        launches!.show(file, { year, site });
        if (play) launches!.play(file, year);
      }
      return placeDive.dive(site ? chunk.launchDive(site) : chunk.LAUNCH_GLOBE);
    },
    showSeaLevel: async ({ metres, place: id, playFrom }, again) => {
      const run = signal();
      const chunk = await import('./seaLevelLayer').catch(() => null);
      seaLevel ??= chunk?.seaLevelLayer(globeEnvironment);
      const file = await seaLevel?.load().catch(() => null);
      if (!chunk || !file || run.cancelled) return false;
      if (!again) {
        seaLevel!.show(
          file,
          { metres, kyr: playFrom ?? null },
          { glide: playFrom === undefined, above: true }
        );
        if (playFrom !== undefined) seaLevel!.play(file, playFrom, 0);
      }
      return placeDive.dive(chunk.seaView(id));
    },
    showEruptions: async (view) => {
      const run = signal();
      const chunk = await import('./eruptionLayer').catch(() => null);
      eruptions ??= chunk?.eruptionLayer(globeEnvironment);
      const index = await eruptions?.load().catch(() => null);
      if (!index || run.cancelled) return false;
      eruptions!.show(index, view);
      return placeDive.diveUntilReached(eruptions!.dive(index, view, true));
    },
    showTsunamis: async (view) => {
      const run = signal();
      const chunk = await import('./tsunamiLayer').catch(() => null);
      tsunamis ??= chunk?.tsunamiLayer(globeEnvironment);
      const index = await tsunamis?.load().catch(() => null);
      if (!index || run.cancelled) return false;
      const shown = await tsunamis!.show(index, view).catch(() => false);
      if (!shown || run.cancelled) return false;
      const place = tsunamis!.dive(index, view, true);
      return !!place && placeDive.dive(place);
    },
    showIceJets: async (world, id) => {
      const run = signal();
      const chunk = await import('./iceJetLayer').catch(() => null);
      iceJets ??= chunk?.iceJetLayer(globeEnvironment);
      const file = await iceJets?.load().catch(() => null);
      if (!chunk || !file || run.cancelled) return false;
      iceJets!.show(file, world, chunk.jetPlaceNamed(file, world, id));
      const view = id && iceJets!.view(file, world, id, true);
      return !!view && placeDive.dive(view);
    },
    showNewCraters: async (id) => {
      const run = signal();
      const chunk = await import('./newCraterLayer').catch(() => null);
      newCraters ??= chunk?.newCraterLayer(globeEnvironment);
      const file = await newCraters?.load().catch(() => null);
      if (!chunk || !file || run.cancelled) return false;
      const crater = chunk.pickNewCrater(file, id);
      newCraters!.show(file, crater);
      return !!crater && placeDive.dive(chunk.newCraterPlace(crater));
    },
    showAncientEarth: async (view, again) => {
      const run = signal();
      const chunk = await import('./ancientEarthLayer').catch(() => null);
      ancientEarth ??= chunk?.ancientEarthLayer(globeEnvironment);
      const file = await ancientEarth?.load().catch(() => null);
      if (!chunk || !file || run.cancelled) return false;
      if (!again) {
        const city = file.cities.find(({ name }) => name === view.city);
        ancientEarth!.show(file, view.age, city ?? null, true);
        if (view.playTo !== undefined)
          ancientEarth!.play(file, view.age, view.playTo);
      }
      return placeDive.dive(chunk.globeView(view.lat, view.lon));
    },
    showPlates: async (id) => {
      const run = signal();
      const chunk = await import('./ancientEarthLayer').catch(() => null);
      ancientEarth ??= chunk?.ancientEarthLayer(globeEnvironment);
      const file = await ancientEarth?.loadPlates().catch(() => null);
      const place = chunk?.pickPlate(id);
      if (!chunk || !file || !place || run.cancelled) return false;
      ancientEarth!.hide();
      ancientEarth!.showPlates(file, place);
      return placeDive.dive(chunk.platePlace(place));
    },
    hide() {
      for (const layer of [
        quakes,
        ancientEarth,
        moonFlashes,
        newCraters,
        iceJets,
        eruptions,
        seaLevel,
        launches,
        devils,
        moonHeat,
        warming,
        seaIce,
        magnetic,
        drifting,
        gravity,
        travellers,
        people,
        rain,
        ocean,
        redSpot,
        lights,
        crowd,
        ozone,
        forest,
        belt,
        lightning,
        tsunamis,
        volcanoes,
      ])
        layer?.hide();
      ancientEarth?.hidePlates();
    },
  };
}
