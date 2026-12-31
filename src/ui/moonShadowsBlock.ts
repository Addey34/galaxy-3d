/**
 * LE BLOC « LES OMBRES DE SES LUNES » DE LA FICHE DES PLANÈTES GÉANTES (lot 34), et l'ombre elle-même : il lit la direction du Soleil
 * et la place des lunes dans les éphémérides, à chaque image, et les donne au nuanceur (`components/celestial/moonShadows`). L'ombre
 * reste quand le visiteur choisit une lune de la planète : c'est de là qu'on la voit le mieux.
 *
 * Chargé avec `cardBlocks`, donc hors démarrage. Rien ne se mémorise.
 */
import * as THREE from 'three';
import { MoonShadows } from '@/components/celestial/moonShadows';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import {
  MIN_SHADOWING_RADIUS,
  nextShadowPassage,
  shadowingMoons,
  type ShadowMoon,
} from '@/core/moonShadows';
import { formatIsoDay } from '@/core/dateText';
import { viewAnglesFromDirection } from '@/core/viewAngles';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import type { PublicAPI } from '@/SolarSystemApp';
import { getAnnouncer } from './announcer';
import type { BodyInfoPanel } from './bodyInfo';

/** Les planètes sans sol, au-delà de ce rayon. Le sol des autres arrive par carreaux, qui ne reçoivent pas ces ombres. */
const GIANT_RADIUS_KM = 20_000;
const AU_KM = 149_597_870.7;
const SUN_RADIUS_AU = 696_000 / AU_KM;
const LIGHT_MINUTES_PER_AU = 499.004784 / 60;
const DAY_MS = 86_400_000;
const SEARCH_DAYS = 60;

/**
 * Un jour où l'ombre a été vue de la Terre et photographiée : heure de la SCÈNE, la lumière met ensuite 36 et 76 minutes à arriver.
 * Jupiter : trois ombres de 06:28 à 06:52 UT le 24 janvier 2015. Saturne : Titan de 07:00 à 12:05 UT le 18 juillet 2025.
 */
const SEEN: Readonly<
  Record<string, { at: string; key: 'shadow.three' | 'shadow.titan' }>
> = {
  jupiter: { at: '2015-01-24T06:05:00Z', key: 'shadow.three' },
  saturn: { at: '2025-07-18T08:15:00Z', key: 'shadow.titan' },
};
const SOURCES: Readonly<Record<string, [string, string]>> = {
  jupiter: [
    'Astronomy Now',
    'https://astronomynow.com/2015/01/23/24th-jan-griffith-observatory-live-webcast-of-rare-triple-moon-shadows-on-jupiter/',
  ],
  saturn: [
    'J. Stieber (WAS)',
    'https://www.wasociety.us/docs/Titan-Shadow-Transits_2025.pdf',
  ],
};

interface NamedMoon extends ShadowMoon {
  readonly name: string;
}

interface Geometry {
  readonly toSun: THREE.Vector3;
  readonly sunAngle: number;
  readonly moons: NamedMoon[];
}

export function setupMoonShadowsBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document
    .getElementById('body-info')
    ?.querySelector<HTMLElement>('.bi-notable');
  if (!anchor) return;
  const om = api.orbitalMechanics;

  const isGiant = (name: string): boolean => {
    const cfg = CELESTIAL_CONFIG.bodies[name];
    return (
      cfg?.kind === 'planet' &&
      (cfg.realData?.radiusKm ?? 0) > GIANT_RADIUS_KM &&
      !!cfg.satellites
    );
  };
  /** La planète géante choisie, ou celle dont la lune choisie dépend. */
  const planetOf = (body: string | null): string | null => {
    if (!body) return null;
    if (isGiant(body)) return body;
    return (
      Object.keys(CELESTIAL_CONFIG.bodies).find(
        (id) => CELESTIAL_CONFIG.bodies[id]!.satellites?.[body] && isGiant(id)
      ) ?? null
    );
  };

  /** Les lunes assez grosses pour que leur ombre se voie : relues quand la planète change ou qu'un monde tardif arrive. */
  const casters = (planet: string): { name: string; radius: number }[] => {
    const cfg = CELESTIAL_CONFIG.bodies[planet]!;
    return Object.entries(cfg.satellites ?? {}).flatMap(([name, moon]) => {
      const radius = (moon.realData?.radiusKm ?? 0) / cfg.realData!.radiusKm!;
      return radius >= MIN_SHADOWING_RADIUS ? [{ name, radius }] : [];
    });
  };
  const geometryAt = (planet: string, date: Date): Geometry | null => {
    const at = om.heliocentricAU(planet, date);
    if (!at) return null;
    const radiusAU =
      CELESTIAL_CONFIG.bodies[planet]!.realData!.radiusKm! / AU_KM;
    const moons = casters(planet).flatMap(({ name, radius }) => {
      const p = om.heliocentricAU(name, date)?.sub(at).divideScalar(radiusAU);
      return p ? [{ name, radius, x: p.x, y: p.y, z: p.z }] : [];
    });
    const distance = at.length();
    return {
      toSun: at.negate().divideScalar(distance),
      sunAngle: Math.asin(SUN_RADIUS_AU / distance),
      moons,
    };
  };
  /** Les lunes dont le centre de l'ombre est SUR le disque, et qui y cachent le Soleil entièrement. */
  const onDisc = ({ toSun, sunAngle, moons }: Geometry): NamedMoon[] =>
    shadowingMoons(toSun, sunAngle, moons).filter((moon) => {
      const p = new THREE.Vector3(moon.x, moon.y, moon.z);
      const along = p.dot(toSun);
      return (
        p.addScaledVector(toSun, -along).length() < 1 &&
        moon.radius > along * sunAngle
      );
    });

  const block = document.createElement('details');
  block.className = 'bi-measured bi-moon-shadows';
  block.id = 'moon-shadows';
  block.hidden = true;
  const summary = document.createElement('summary');
  const now = document.createElement('p');
  now.className = 'bi-shadow-now';
  const delay = document.createElement('p');
  delay.className = 'bi-shadow-basis';
  const button = (id: string, act: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'bi-notable-place';
    b.dataset['shadow'] = id;
    b.addEventListener('click', act);
    return b;
  };
  const look = button('look', () => face());
  const next = button('next', () => {
    if (!shown) return;
    const planet = shown;
    const found = nextShadowPassage(
      om.simulationDate.getTime(),
      SEARCH_DAYS * DAY_MS,
      (ms) => {
        const g = geometryAt(planet, new Date(ms));
        return !!g && onDisc(g).length > 0;
      }
    );
    if (found) travel(found.middle, next);
    else {
      nothing.hidden = false;
      getAnnouncer().announce(nothing.textContent ?? '');
    }
  });
  const seen = button('seen', () => travel(Date.parse(SEEN[shown!]!.at), seen));
  const nothing = document.createElement('p');
  nothing.className = 'bi-shadow-basis';
  nothing.hidden = true;
  const note = document.createElement('p');
  note.className = 'bi-notable-hint';
  const sources = document.createElement('p');
  sources.className = 'bi-ring-sources';
  block.append(summary, now, delay, look, next, seen, nothing, note, sources);
  anchor.insertAdjacentElement('afterend', block);

  /** La planète de la fiche ouverte (le bloc), et celle qui reçoit les ombres (une lune choisie garde la sienne). */
  let shown: string | null = null;
  let lit: string | null = null;
  let geometry: Geometry | null = null;
  let falling: NamedMoon[] = [];
  let asked: number | null = null;
  let written = '';
  const painted = new Map<
    string,
    { material: THREE.Material; shadows: MoonShadows }
  >();

  const travel = (ms: number, from: HTMLButtonElement): void => {
    asked = ms;
    nothing.hidden = true;
    getAnnouncer().announce(from.textContent ?? '');
    om.jumpToDate(new Date(ms));
  };

  /** À l'aplomb de l'ombre (la plus grosse), un peu de côté pour que le globe garde son relief de lumière. */
  const face = (): void => {
    const moon = falling[0];
    const body = shown && api.sceneSystem.getBody(shown);
    if (!moon || !geometry || !body) return;
    const { toSun } = geometry;
    const p = new THREE.Vector3(moon.x, moon.y, moon.z);
    p.addScaledVector(toSun, -p.dot(toSun));
    p.addScaledVector(toSun, Math.sqrt(Math.max(0, 1 - p.lengthSq())));
    const angles = viewAnglesFromDirection(p);
    if (!angles) return;
    const { camera } = api.cameraSystem;
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const radius = body.group.userData['radius'] as number;
    api.cameraSystem.applyViewAngles(
      angles.azimuthDeg,
      angles.polarDeg,
      (radius * 1.45) / (half * Math.min(camera.aspect, 1))
    );
  };

  /** Le nuanceur suit le matériau : une carte qui arrive peut le remplacer. */
  const paint = (): void => {
    if (!lit || !geometry) return;
    const surface = api.sceneSystem
      .getBody(lit)
      ?.group.getObjectByName(`${lit}_surface`) as THREE.Mesh | undefined;
    if (!(surface?.material instanceof THREE.MeshStandardMaterial)) return;
    let entry = painted.get(lit);
    if (entry?.material !== surface.material) {
      entry = {
        material: surface.material,
        shadows: new MoonShadows(surface, CELESTIAL_CONFIG.bodies[lit]!.radius),
      };
      painted.set(lit, entry);
    }
    entry.shadows.update(
      geometry.toSun,
      geometry.sunAngle,
      shadowingMoons(geometry.toSun, geometry.sunAngle, geometry.moons)
    );
  };

  const write = (): void => {
    const names = falling.map(({ name }) => bodyDisplayName(name));
    const distance =
      shown &&
      om
        .heliocentricAU(shown, om.simulationDate)
        ?.distanceTo(om.heliocentricAU('earth', om.simulationDate)!);
    const minutes = Math.round((distance || 0) * LIGHT_MINUTES_PER_AU);
    const key = [getLocale(), shown, names.join(), minutes].join(' ');
    if (!shown || key === written) return;
    written = key;
    summary.textContent = t('shadow.label');
    now.textContent = names.length
      ? t('shadow.now', {
          moons: new Intl.ListFormat(intlLocale()).format(names),
        })
      : t('shadow.none');
    delay.hidden = look.hidden = !names.length;
    delay.textContent = t('shadow.delay', { minutes: String(minutes) });
    look.textContent = t('shadow.look');
    next.textContent = t('shadow.next');
    nothing.textContent = t('shadow.nothing', { days: String(SEARCH_DAYS) });
    const day = SEEN[shown];
    seen.hidden = !day;
    if (day)
      seen.textContent = t(day.key, {
        day: formatIsoDay(day.at.slice(0, 10), getLocale(), intlLocale()),
      });
    note.textContent = t('shadow.note');
    sources.replaceChildren();
    const source = SOURCES[shown];
    if (source) {
      const a = document.createElement('a');
      [a.textContent, a.href] = source;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      sources.append(a);
    }
  };

  const follow = (): void => {
    const current = bodyInfo.currentBody();
    const planet = current && isGiant(current) ? current : null;
    if (planet !== shown) {
      shown = planet;
      nothing.hidden = true;
      written = '';
    }
    block.hidden = !shown;
    write();
    if (
      asked !== null &&
      Math.abs(om.simulationDate.getTime() - asked) < 60_000
    ) {
      asked = null;
      face();
    }
  };

  onLocaleChange(follow);
  let lastCheck = -Infinity;
  api.animationSystem.onFrame(() => {
    lit = planetOf(api.cameraSystem.targetName ?? bodyInfo.currentBody());
    geometry = lit ? geometryAt(lit, om.simulationDate) : null;
    falling = geometry ? onDisc(geometry) : [];
    paint();
    const at = performance.now();
    if (at - lastCheck < 250) return;
    lastCheck = at;
    const canvas = document.querySelector('canvas');
    if (canvas)
      canvas.dataset['moonShadows'] =
        falling.map(({ name }) => name).join(' ') || 'none';
    follow();
  });
}
