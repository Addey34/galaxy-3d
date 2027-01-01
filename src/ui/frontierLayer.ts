/**
 * LES FRONTIÈRES DU SYSTÈME SOLAIRE (lot 36) : les points de Lagrange de la Terre et de Jupiter, la bulle du vent solaire là où
 * les deux Voyager l'ont traversée, le nuage d'Oort que personne n'a vu, et les boucliers magnétiques des planètes (lot 40, dessinés
 * par `magneticShield`, à vraie échelle seulement : les choisir en Éducatif passe en Explo).
 *
 * Couche d'instrument 2D, jamais un mesh : un point de Lagrange est un lieu vide, et la bulle n'a pas de paroi. Les positions
 * suivent la règle qui place les corps et les sondes (vraie échelle en Explo, distances comprimées en Éducatif). Une bulle est
 * dessinée ronde à la distance mesurée parce que sa forme est inconnue ; la carte le dit. Rien n'est dessiné quand la bulle
 * tiendrait dans un point, ni quand la caméra est dedans.
 */
import * as THREE from 'three';
import type { CameraSystem } from '@/components/systems/CameraSystem';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import {
  FRONTIER_CROSSINGS,
  FRONTIER_SOURCES,
  HELIOPAUSE_AU,
  OORT_INNER_AU,
  OORT_OUTER_AU,
  SHOCK_AU,
} from '@/config/frontiers';
import { formatIsoDay } from '@/core/dateText';
import { eclipticToScene } from '@/core/frames';
import {
  FRONTIER_VIEWS,
  shieldPlanet,
  type FrontierView,
  type ShieldPlanet,
} from '@/core/frontierView';
import { MAGNETIC_SHIELDS } from '@/config/magneticShields';
import { placeInstrument } from '@/core/instrumentPlacement';
import {
  MARKER_LABEL_HEIGHT,
  markerLabelCandidates,
  overlayLabelBounds,
  type LabelSpace,
} from '@/core/labelSpace';
import { lagrangePosition, type LagrangePoint } from '@/core/lagrange';
import { morphedSceneRadius, scaleToScene } from '@/core/overlayScale';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import type { MessageKey } from '@/i18n/locales';
import { drawShield, shieldReach, type OverlayText } from './magneticShield';
import './frontierLayer.css';

export interface FrontierEnvironment {
  camera: CameraSystem;
  /** La commande de sélection de l'application : `overview` pour la vue globale. */
  select(name: string): void;
  /** Position héliocentrique d'une planète (UA, repère scène), la règle même qui la dessine. */
  helioAU(name: string, date: Date): THREE.Vector3 | null;
  simulationDate(): Date;
  /** Avancement du changement de mode : 0 en Éducatif, 1 en Explo. */
  morph(): number;
  /** Passe en Explo : un bouclier n'a de sens qu'à vraie échelle. */
  requestExplo(): void;
  /** Le monde sélectionné : un bouclier s'efface dès qu'on en choisit un autre. */
  selected(): string | null;
  /** Range la fiche : sur un téléphone, elle et la carte cachaient tout le dessin. */
  foldCard(): void;
  /** L'orientation d'une planète telle qu'elle est dessinée. */
  spin(name: string, out: THREE.Quaternion): THREE.Quaternion | null;
}

export interface FrontierLayer {
  setActive(on: boolean, card: boolean): void;
  view(view: FrontierView): Promise<void>;
  update(date: Date, morph: number, space: LabelSpace | null): void;
}

type PlainView = Exclude<FrontierView, `${string}Shield`>;
const DAY_MS = 86_400_000;
/** Sous cette taille à l'écran (px), un ensemble tient dans un point : ses repères ne diraient rien. */
const READABLE_PX = 34;
const RING_STEPS = 96;

const mass = (name: string): number => {
  const { bodies } = CELESTIAL_CONFIG;
  const config = bodies[name] ?? bodies['earth']!.satellites![name]!;
  return Number(config.realData!.massKg);
};
/** La Terre et la Lune pèsent ensemble sur L1 et L2 : c'est leur masse commune qui les place. */
const PLANETS = [
  {
    name: 'earth',
    mass: mass('earth') + mass('moon'),
    points: ['L1', 'L2', 'L3', 'L4', 'L5'],
  },
  // Seuls les deux où quelque chose se tient : les astéroïdes troyens.
  { name: 'jupiter', mass: mass('jupiter'), points: ['L4', 'L5'] },
].map((p) => ({
  ...p,
  points: p.points as LagrangePoint[],
  ratio: p.mass / (p.mass + mass('sun')),
}));

const BUBBLES: readonly {
  key: MessageKey;
  au: number;
  colour: string;
  fill?: string;
}[] = [
  {
    key: 'frontiers.oortOuter',
    au: OORT_OUTER_AU,
    colour: '176, 190, 214',
    fill: '0.05',
  },
  { key: 'frontiers.oortInner', au: OORT_INNER_AU, colour: '176, 190, 214' },
  {
    key: 'frontiers.heliopause',
    au: HELIOPAUSE_AU,
    colour: '120, 190, 255',
    fill: '0.06',
  },
  { key: 'frontiers.shock', au: SHOCK_AU, colour: '255, 190, 120' },
];

const CROSSINGS = FRONTIER_CROSSINGS.map((crossing) => ({
  ...crossing,
  scene: eclipticToScene(...crossing.at),
}));

export async function setupFrontierLayer(
  env: FrontierEnvironment,
  onClose: () => void
): Promise<FrontierLayer> {
  await loadDeferredMessages();
  const three = env.camera.camera;
  const canvas = document.createElement('canvas');
  canvas.id = 'frontier-overlay';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  const resize = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize, { passive: true });

  // ---- la carte : quatre vues, et ce que la vue choisie montre
  const card = document.createElement('section');
  card.id = 'frontier-card';
  card.hidden = true;
  card.setAttribute('aria-labelledby', 'frontier-title');
  const title = document.createElement('h2');
  title.id = 'frontier-title';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'frontier-close';
  close.textContent = '×';
  close.addEventListener('click', () => {
    onClose();
    document.getElementById('settings-trigger')?.focus();
  });
  const views = document.createElement('div');
  views.className = 'frontier-views';
  const shields = document.createElement('div');
  shields.className = 'frontier-views';
  shields.setAttribute('role', 'group');
  shields.setAttribute('aria-labelledby', 'frontier-shields');
  const shieldsTitle = document.createElement('h3');
  shieldsTitle.id = 'frontier-shields';
  const note = document.createElement('p');
  const about = document.createElement('p');
  about.setAttribute('role', 'status');
  const sources = document.createElement('p');
  sources.className = 'frontier-sources';
  let active = false;
  let shown: FrontierView | null = null;
  let shownMorph = 0;
  const buttons = FRONTIER_VIEWS.map((view) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset['view'] = view;
    button.addEventListener('click', () => void show(view));
    (shieldPlanet(view) ? shields : views).append(button);
    return { view, button };
  });
  card.append(title, close, views, shieldsTitle, shields, about, note, sources);
  document.body.append(card);
  const render = (): void => {
    title.textContent = t('settings.frontiers');
    close.setAttribute('aria-label', t('frontiers.close'));
    for (const { view, button } of buttons) {
      const planet = shieldPlanet(view);
      button.textContent = planet
        ? bodyDisplayName(planet)
        : t(`frontiers.view.${view as PlainView}`);
      button.setAttribute('aria-pressed', String(view === shown));
    }
    about.textContent = t(shown ? `frontiers.about.${shown}` : 'frontiers.ask');
    shieldsTitle.textContent = t('shield.title');
    const planet = shieldPlanet(shown);
    note.hidden = !planet;
    if (planet)
      note.textContent = t(
        MAGNETIC_SHIELDS[planet].ownShape
          ? 'shield.note.own'
          : 'shield.note.borrowed'
      );
    const read = shown ? FRONTIER_SOURCES[shown] : [];
    sources.hidden = !read.length;
    sources.replaceChildren(
      ...read.flatMap(({ publisher, title: name, url }, index) => {
        const link = document.createElement('a');
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.href = url;
        link.textContent = `${publisher}, ${name}`;
        return index ? [' · ', link] : [link];
      })
    );
  };
  onLocaleChange(render);

  // ---- où sont les points de Lagrange, dans la scène
  const at = new THREE.Vector3();
  const place = (
    out: THREE.Vector3,
    planet: (typeof PLANETS)[number],
    point: LagrangePoint | null,
    date: Date,
    morph: number
  ): boolean => {
    const here = env.helioAU(planet.name, date);
    const next = env.helioAU(
      planet.name,
      new Date(date.getTime() + DAY_MS / 24)
    );
    if (!here || !next) return false;
    if (point) lagrangePosition(at, point, here, next.sub(here), planet.ratio);
    else at.copy(here);
    // L1 et L2 suivent la planète comme une sonde qui l'accompagne ; les trois autres vont autour du Soleil.
    const near = point === 'L1' || point === 'L2';
    placeInstrument(
      out,
      at,
      near
        ? {
            parent: CELESTIAL_CONFIG.bodies[planet.name]!,
            parentHelioAU: here,
          }
        : null,
      morph
    );
    return true;
  };

  // ---- cadrer un bouclier : la planète au milieu de ce que la carte, ou la légende d'une visite, laisse libre
  const frameShield = (planet: ShieldPlanet, date: Date): void => {
    const here = env.helioAU(planet, date);
    if (!here) return;
    const { innerWidth: width, innerHeight: height } = window;
    const narrow = width <= 640;
    if (narrow) env.foldCard();
    const below = card.hidden
      ? document.querySelector('.stour-card')
      : narrow
        ? card
        : null;
    const top = 56;
    const bottom = below?.getBoundingClientRect().top || height;
    const bar = narrow ? 56 : 0;
    env.camera.setLensShift(-bar / 2, below ? (top + bottom - height) / 2 : 0);
    const free = Math.min(below ? bottom - top : height, width - bar) / 2;
    const half = Math.tan(THREE.MathUtils.degToRad(three.fov) / 2);
    env.camera.viewWide({
      // De profil, un peu d'en haut : le vent arrive d'un bord de l'écran, la queue part vers l'autre.
      direction: new THREE.Vector3(-here.z, 0, here.x)
        .normalize()
        .setY(0.45)
        .normalize(),
      distance: (shieldReach(planet) * 2.7 * height) / 2 / free / half,
    });
  };
  /** Rend l'objectif et la carte quand le bouclier n'est plus ce qu'on regarde. */
  const leaveShield = (): void => {
    env.camera.setLensShift(0, 0);
    shown = null;
    render();
  };

  // ---- cadrer une vue : la même règle pour la carte et pour une visite
  const show = async (view: FrontierView): Promise<void> => {
    if (shieldPlanet(shown)) env.camera.setLensShift(0, 0);
    shown = view;
    shownMorph = Math.round(env.morph());
    render();
    const { camera } = env;
    const date = env.simulationDate();
    const shield = shieldPlanet(view);
    env.select(shield ?? (view === 'earthPoints' ? 'earth' : 'overview'));
    // Le changement de mode recadre la vue une fois fini (cf. `update`).
    if (shield && env.morph() < 1) {
      env.requestExplo();
      return;
    }
    if (shield) {
      frameShield(shield, date);
      await new Promise<void>((done) => camera.whenSettled(done));
      return;
    }
    const earth = new THREE.Vector3();
    const direction = new THREE.Vector3(0.35, 0.62, 0.7);
    let radius: number;
    if (view === 'earthPoints') {
      const far = new THREE.Vector3();
      place(earth, PLANETS[0]!, null, date, shownMorph);
      place(far, PLANETS[0]!, 'L2', date, shownMorph);
      radius = far.distanceTo(earth);
      // De côté et d'en haut : le Soleil, L1, la Terre et L2 s'alignent d'un bord à l'autre de l'écran.
      direction.set(-earth.z, 0, earth.x).normalize().setY(0.7);
    } else
      radius = morphedSceneRadius(
        view === 'jupiterPoints'
          ? 5.5
          : view === 'heliosphere'
            ? HELIOPAUSE_AU
            : OORT_OUTER_AU,
        shownMorph
      );
    const half = THREE.MathUtils.degToRad(three.fov) / 2;
    const narrow = Math.min(half, Math.atan(Math.tan(half) * three.aspect));
    direction.normalize();
    // Sur un téléphone la carte prend le bas de l'écran, et pendant une visite sa légende aussi : viser plus bas remonte la scène.
    const lift = three.aspect < 1 ? 0.45 : card.hidden ? 0.4 : 0;
    const centre = new THREE.Vector3();
    if (lift)
      centre
        .copy(direction)
        .multiplyScalar(direction.y)
        .sub(THREE.Object3D.DEFAULT_UP)
        .normalize()
        .multiplyScalar(radius * lift);
    camera.viewWide({
      direction,
      centre,
      // De quoi dégager la carte et, autour de la Terre, sa fiche ouverte à côté.
      distance:
        (radius *
          (view === 'earthPoints'
            ? 1.9
            : three.aspect < 1
              ? 1.35
              : card.hidden
                ? 1.7
                : 1.2)) /
        Math.sin(narrow),
    });
    await new Promise<void>((done) => camera.whenSettled(done));
  };

  // ---- le dessin
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  const screen = { x: 0, y: 0 };
  /** Projette un point de la scène ; `false` derrière la caméra. Le plan lointain ne compte pas : rien ici n'est un mesh. */
  const project = (v: THREE.Vector3): boolean => {
    q.copy(v).applyMatrix4(three.matrixWorldInverse);
    if (q.z >= 0) return false;
    q.applyMatrix4(three.projectionMatrix);
    screen.x = (q.x * 0.5 + 0.5) * window.innerWidth;
    screen.y = (-q.y * 0.5 + 0.5) * window.innerHeight;
    return true;
  };

  const update: FrontierLayer['update'] = (date, morph, space) => {
    if (!active || !ctx) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    ctx.clearRect(0, 0, width, height);
    // Changer de mode change toutes les distances : la vue choisie se recadre une fois les corps arrivés.
    if (shown && (morph === 0 || morph === 1) && morph !== shownMorph) {
      const again = shown;
      shownMorph = morph;
      if (morph === 0 && shieldPlanet(shown)) {
        leaveShield();
        env.camera.viewWide(null);
      } else if (!card.hidden) void show(again);
    }
    three.updateMatrixWorld();
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const bounds = overlayLabelBounds(width, height);
    const names: string[] = [];
    const label = (
      text: string,
      x: number,
      y: number,
      ink: string,
      above = false
    ): void => {
      const w = ctx.measureText(text).width;
      const around = markerLabelCandidates(w);
      if (above) around.unshift([0, -MARKER_LABEL_HEIGHT / 2]);
      for (const [dx, dy] of around) {
        const rect = {
          left: x + dx - w / 2,
          right: x + dx + w / 2,
          top: y + dy - MARKER_LABEL_HEIGHT / 2,
          bottom: y + dy + MARKER_LABEL_HEIGHT / 2,
        };
        if (
          rect.left < bounds.side ||
          rect.right > width - bounds.side ||
          rect.top < bounds.top ||
          rect.bottom > height - bounds.bottom ||
          space?.collides(rect)
        )
          continue;
        space?.add(rect);
        ctx.fillStyle = ink;
        ctx.fillText(text, x + dx, y + dy);
        names.push(text);
        return;
      }
    };

    const eye = three.position;
    const eyeDistance = eye.length();
    const au = (n: number): string =>
      new Intl.NumberFormat(intlLocale()).format(n < 1000 ? Math.round(n) : n);
    const shield = shieldPlanet(shown);
    if (shield && env.selected() !== shield) leaveShield();
    const texts: OverlayText[] =
      shield && morph === 1
        ? drawShield(shield, {
            ctx,
            eye,
            project: (v) => (project(v) ? { ...screen } : null),
            helioAU: (name) => env.helioAU(name, date),
            spin: env.spin,
            date,
          })
        : [];
    let bubbles = 0;
    let voyagers = false;
    if (!shield && project(p.set(0, 0, 0))) {
      const sun = { ...screen };
      for (const { key, au: size, colour, fill } of BUBBLES) {
        const radius = morphedSceneRadius(size, morph);
        if (eyeDistance < radius * 1.02) continue;
        // Le contour d'une sphère vue de près n'est pas son grand cercle : il est plus près de l'œil, et plus petit.
        const nearer = (radius * radius) / eyeDistance;
        const rim = radius * Math.sqrt(1 - (radius / eyeDistance) ** 2);
        side.set(0, 1, 0).cross(eye).normalize();
        up.copy(eye).cross(side).normalize();
        ctx.beginPath();
        let top = { x: 0, y: Infinity };
        let widest = 0;
        for (let i = 0; i <= RING_STEPS; i++) {
          const angle = (i / RING_STEPS) * Math.PI * 2;
          p.copy(eye)
            .multiplyScalar(nearer / eyeDistance)
            .addScaledVector(side, rim * Math.cos(angle))
            .addScaledVector(up, rim * Math.sin(angle));
          if (!project(p)) continue;
          if (i) ctx.lineTo(screen.x, screen.y);
          else ctx.moveTo(screen.x, screen.y);
          if (screen.y < top.y) top = { ...screen };
          widest = Math.max(
            widest,
            Math.hypot(screen.x - sun.x, screen.y - sun.y)
          );
        }
        if (widest < READABLE_PX) continue;
        bubbles++;
        voyagers ||= size === HELIOPAUSE_AU;
        if (fill) {
          ctx.fillStyle = `rgba(${colour}, ${fill})`;
          ctx.fill();
        }
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = `rgba(${colour}, 0.8)`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.setLineDash([]);
        // Vu de si loin, tout ce qu'on connaît tient dans ce point.
        if (size === OORT_OUTER_AU) {
          ctx.fillStyle = 'rgb(255, 224, 150)';
          ctx.beginPath();
          ctx.arc(sun.x, sun.y, 2.5, 0, Math.PI * 2);
          ctx.fill();
          texts.push([
            t('frontiers.centre'),
            sun.x,
            sun.y,
            'rgb(255, 224, 150)',
          ]);
        }
        texts.push([
          t(key, { au: au(size) }),
          top.x,
          top.y - 4,
          `rgb(${colour})`,
          true,
        ]);
      }
      // Les quatre passages des Voyager, mesurés, avec leur trait depuis le Soleil.
      for (const { craft, boundary, date: day, scene } of voyagers
        ? CROSSINGS
        : []) {
        scaleToScene(p, scene.x, scene.y, scene.z, morph);
        if (!project(p)) continue;
        if (Math.hypot(screen.x - sun.x, screen.y - sun.y) < READABLE_PX)
          continue;
        const ink =
          boundary === 'shock' ? 'rgb(255, 190, 120)' : 'rgb(120, 190, 255)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sun.x, sun.y);
        ctx.lineTo(screen.x, screen.y);
        ctx.stroke();
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(screen.x, screen.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
        texts.push([
          // L'année seule quand la place manque.
          `${craft === 'voyager1' ? 'Voyager 1' : 'Voyager 2'}, ${width < 640 ? day.slice(0, 4) : formatIsoDay(day, getLocale(), intlLocale())}`,
          screen.x,
          screen.y,
          ink,
        ]);
      }
    }

    let points = 0;
    // Dès qu'une bulle se voit, on est trop loin pour lire les points des planètes.
    for (const planet of shield || bubbles ? [] : PLANETS) {
      if (!place(p, planet, null, date, morph) || !project(p)) continue;
      const home = { ...screen };
      if (shown === 'earthPoints' && planet.name === 'earth' && morph === 1) {
        // À vraie échelle la Terre tient dans un pixel : sans ce repère, il manquerait le milieu de l'image.
        ctx.fillStyle = 'rgb(140, 190, 255)';
        ctx.beginPath();
        ctx.arc(home.x, home.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        texts.push([
          bodyDisplayName('earth'),
          home.x,
          home.y,
          'rgb(140, 190, 255)',
        ]);
      }
      for (const point of planet.points) {
        if (!place(p, planet, point, date, morph) || !project(p)) continue;
        if (Math.hypot(screen.x - home.x, screen.y - home.y) < READABLE_PX)
          continue;
        const { x, y } = screen;
        if (x < 0 || x > width || y < 0 || y > height) continue;
        points++;
        ctx.strokeStyle = 'rgba(170, 255, 190, 0.95)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x - 5, y);
        ctx.lineTo(x + 5, y);
        ctx.moveTo(x, y - 5);
        ctx.lineTo(x, y + 5);
        ctx.stroke();
        texts.push([
          t(`frontiers.point.${planet.name as 'earth' | 'jupiter'}`, { point }),
          x,
          y,
          'rgb(170, 255, 190)',
        ]);
      }
    }
    // Les noms en dernier : aucun trait ne les barre.
    for (const text of texts) label(...text);
    canvas.dataset['bubbles'] = String(bubbles);
    canvas.dataset['points'] = String(points);
    canvas.dataset['shield'] = texts.length && shield ? shield : '';
    canvas.dataset['names'] = names.join(' | ');
  };

  render();
  return {
    setActive(on, withCard) {
      active = on;
      canvas.hidden = !on;
      card.hidden = !withCard;
      if (on) return;
      if (shieldPlanet(shown)) env.camera.setLensShift(0, 0);
      shown = null;
      render();
      env.camera.viewWide(null);
    },
    view: show,
    update,
  };
}
