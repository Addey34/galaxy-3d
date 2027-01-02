/**
 * LE BLOC « LE CHAUD ET LE FROID » DE LA FICHE DE LA LUNE (lot 73) : la température du sol sur le globe, et celle d'un lieu choisi ou touché, à
 * l'heure de la scène et tout au long de la journée lunaire. Le dessin est `ui/moonHeatLayer`, le calcul `core/moonHeat`. Rien ne se charge
 * avant l'ouverture du bloc.
 */
import * as THREE from 'three';
import { nextMoonHour } from '@/config/moonHour';
import { formatIsoDay } from '@/core/dateText';
import {
  HEAT_INKS,
  heatAt,
  heatDay,
  warmerThanBand,
  type MoonHeat,
} from '@/core/moonHeat';
import { pickGeographic } from '@/core/surfacePick';
import { onUnitSystemChange } from '@/core/units';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import {
  HEAT_WORLD,
  heatGapText,
  heatSpotName,
  heatText,
  moonHeatLayer,
  spotOf,
  type HeatSpot,
} from './moonHeatLayer';
import { requestPlaceDive } from './placeDive';
import './quakesBlock.css';
import './moonHeatBlock.css';

const SVG = 'http://www.w3.org/2000/svg';
const CURVE = { width: 240, height: 80, from: 20, to: 410 } as const;
/** Au-delà, le doigt a tourné la Lune : il n'a rien touché. */
const TAP_PX = 6;
/** L'option d'un endroit touché, qui n'est pas dans la liste. */
const TOUCHED = 'touched';
/** La fin de la nuit : l'heure la plus froide, à peu près. */
const BEFORE_DAWN = 5;

export function setupMoonHeatBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const { camera, renderer } = api.cameraSystem;
  const om = api.orbitalMechanics;
  const layer = moonHeatLayer({
    camera,
    target: () => api.cameraSystem.targetName,
    body: (name) => api.sceneSystem.getBody(name),
    onFrame: (cb) => api.animationSystem.onFrame(cb),
    now: () => om.simulationDate,
    recentre: () => api.cameraSystem.setLensShift(0, 0),
  });
  const make = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className = ''
  ): HTMLElementTagNameMap[K] => {
    const element = document.createElement(tag);
    element.className = className;
    return element;
  };
  const button = (id: string): HTMLButtonElement => {
    const b = make('button', 'bi-notable-place');
    b.type = 'button';
    b.id = id;
    return b;
  };
  const block = make('details', 'bi-measured bi-heat');
  block.id = 'moon-heat';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const shown = make('label', 'bi-ring-assisted');
  const box = make('input');
  box.type = 'checkbox';
  box.id = 'moon-heat-shown';
  const shownText = make('span');
  shown.append(box, shownText);
  const scale = make('div', 'bi-heat-scale');
  const field = make('label', 'bi-quakes-pick');
  const fieldText = make('span');
  const pick = make('select');
  pick.id = 'moon-heat-place';
  field.append(fieldText, pick);
  const now = make('p', 'bi-heat-now');
  const story = make('p');
  story.setAttribute('role', 'status');
  const curve = document.createElementNS(SVG, 'svg');
  curve.setAttribute('class', 'bi-heat-curve');
  curve.setAttribute('viewBox', `0 0 ${CURVE.width} ${CURVE.height}`);
  curve.setAttribute('preserveAspectRatio', 'none');
  curve.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS(SVG, 'path');
  line.setAttribute('class', 'bi-heat-line');
  const freezing = document.createElementNS(SVG, 'line');
  freezing.setAttribute('class', 'bi-heat-freezing');
  const cursor = document.createElementNS(SVG, 'line');
  cursor.setAttribute('class', 'bi-heat-cursor');
  curve.append(freezing, line, cursor);
  const hoursLine = make('div', 'bi-heat-hours');
  hoursLine.setAttribute('aria-hidden', 'true');
  const range = make('p');
  const noon = button('moon-heat-noon');
  const dawn = button('moon-heat-dawn');
  const note = make('p', 'bi-notable-hint');
  const sources = make('p', 'bi-ring-sources');
  block.append(
    summary,
    lead,
    shown,
    scale,
    field,
    now,
    story,
    curve,
    hoursLine,
    range,
    noon,
    dawn,
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let heat: MoonHeat | null = null;
  let failed = false;
  /** Le lieu dont la fiche parle déjà. */
  let told: HeatSpot | null = null;

  const y = (kelvin: number): number =>
    CURVE.height * (1 - (kelvin - CURVE.from) / (CURVE.to - CURVE.from));

  /** Ce qui ne change qu'avec le lieu : son histoire, sa journée, ses extrêmes. */
  const tellSpot = (): void => {
    const spot = layer.spot();
    told = spot;
    for (const part of [now, story, curve, hoursLine, range, noon, dawn])
      part.toggleAttribute('hidden', !spot);
    pick.value = spot ? (spot.id ?? TOUCHED) : '';
    if (!spot || !heat) return;
    story.hidden = !spot.id;
    if (spot.id) {
      const { pitC, recordC } = heat.file;
      story.textContent = t(`moonheat.story.${spot.id}`, {
        pit: heatText(pitC + 273.15),
        record: heatText(recordC + 273.15),
        more: heatGapText(
          warmerThanBand(heat, spot.lat, spot.lon, BEFORE_DAWN)
        ),
      });
    }
    const { day, low, high } = heatDay(heat, spot.lat, spot.lon);
    line.setAttribute(
      'd',
      day
        .map(
          (kelvin, i) =>
            `${i ? 'L' : 'M'}${((i / 96) * CURVE.width).toPrecision(4)} ${y(kelvin).toPrecision(4)}`
        )
        .join('')
    );
    const zero = y(273.15).toPrecision(4);
    freezing.setAttribute('x1', '0');
    freezing.setAttribute('x2', String(CURVE.width));
    freezing.setAttribute('y1', zero);
    freezing.setAttribute('y2', zero);
    range.textContent = t('moonheat.range', {
      low: heatText(low),
      high: heatText(high),
      zero: heatText(273.15),
    });
  };

  /** Ce qui suit la date de la scène. */
  const tell = (): void => {
    if (!heat) return;
    box.checked = layer.isShown();
    const spot = layer.spot();
    if (spot !== told) tellSpot();
    const hour = layer.hour();
    if (!spot || hour === null) return;
    const minutes = Math.floor(hour * 60);
    const text = t('moonheat.now', {
      heat: heatText(heatAt(heat, spot.lat, spot.lon, hour)),
      time: t('devils.time', {
        hours: String(Math.floor(minutes / 60)),
        minutes: String(minutes % 60).padStart(2, '0'),
      }),
    });
    if (now.textContent !== text) now.textContent = text;
    const x = ((hour / 24) * CURVE.width).toPrecision(4);
    for (const [name, value] of [
      ['x1', x],
      ['x2', x],
      ['y1', '0'],
      ['y2', String(CURVE.height)],
    ] as const)
      cursor.setAttribute(name, value);
  };

  const link = (href: string, text: string): HTMLAnchorElement => {
    const a = make('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = text;
    return a;
  };
  const option = (value: string, text: string): HTMLOptionElement => {
    const o = make('option');
    o.value = value;
    o.textContent = text;
    return o;
  };

  const write = (): void => {
    summary.textContent = t('moonheat.label');
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        part.toggleAttribute('hidden', !heat);
    if (!heat) {
      lead.textContent = t(failed ? 'quakes.failed' : 'quakes.reading');
      return;
    }
    const { file } = heat;
    const near = spotOf(file, 'apollo-11')!;
    const equator = heatDay(heat, near.lat, near.lon);
    lead.textContent = t('moonheat.lead', {
      high: heatText(equator.high),
      low: heatText(equator.low),
    });
    shownText.textContent = t('moonheat.show');
    fieldText.textContent = t('moonheat.pick');
    pick.replaceChildren(
      option('', t('moonheat.pick.none')),
      ...file.places.map(({ id }) => option(id, heatSpotName(id)))
    );
    const touched = option(TOUCHED, heatSpotName(null));
    touched.disabled = true;
    pick.append(touched);
    const bar = make('div', 'bi-heat-bar');
    const [first, last] = [HEAT_INKS[0][0], HEAT_INKS.at(-1)![0]];
    const part = (kelvin: number): number =>
      (100 * (kelvin - first)) / (last - first);
    bar.style.background = `linear-gradient(to right, ${HEAT_INKS.map(
      ([kelvin, ink]) => `${ink} ${part(kelvin).toPrecision(3)}%`
    ).join(', ')})`;
    const ticks = make('div', 'bi-heat-ticks');
    ticks.append(
      ...[first, 273.15, last].map((kelvin) => {
        const tick = make('span');
        tick.style.left = `${part(kelvin).toPrecision(3)}%`;
        tick.textContent = heatText(kelvin);
        return tick;
      })
    );
    scale.replaceChildren(bar, ticks);
    hoursLine.replaceChildren(
      ...(['midnight', 'noon', 'midnight'] as const).map((name) => {
        const word = make('span');
        word.textContent = t(`moonheat.axis.${name}`);
        return word;
      })
    );
    noon.textContent = t('moonheat.go.noon');
    dawn.textContent = t('moonheat.go.dawn');
    note.textContent = t('moonheat.note', {
      from: String(file.from),
      to: String(file.to),
    });
    sources.replaceChildren(
      link(file.source, 'NASA PDS, LRO Diviner (GCP)'),
      ' · ',
      link(file.team, 'Diviner, UCLA'),
      ...file.places.flatMap(({ id, page }) =>
        page
          ? [
              ' · ',
              link(
                page,
                id === 'haworth' ? 'CU Boulder' : `NASA, ${heatSpotName(id)}`
              ),
            ]
          : []
      ),
      ` · ${t('interior.read', {
        day: formatIsoDay(file.retrieved, getLocale(), intlLocale()),
      })}`
    );
    tellSpot();
    tell();
  };

  const open = async (): Promise<void> => {
    if (heat) return;
    try {
      heat = await layer.load();
      failed = false;
    } catch (error) {
      failed = true;
      Logger.warn('[MoonHeat] carte illisible', error);
    }
    write();
  };
  block.addEventListener('toggle', () => {
    if (block.open) void open();
  });
  box.addEventListener('change', () => {
    if (!heat) return;
    if (box.checked) layer.show(heat, null);
    else layer.hide();
    tell();
  });
  pick.addEventListener('change', () => {
    if (!heat) return;
    const spot = spotOf(heat.file, pick.value);
    layer.show(heat, spot);
    requestPlaceDive(layer.dive(heat, spot));
    tell();
  });
  for (const [b, hour] of [
    [noon, 12],
    [dawn, BEFORE_DAWN],
  ] as const)
    b.addEventListener('click', () => {
      const spot = layer.spot();
      if (!spot || !heat) return;
      om.jumpToDate(nextMoonHour(om.simulationDate, spot.lon, hour));
      // La Lune a tourné sous la caméra : on revient au-dessus du lieu.
      requestPlaceDive(layer.dive(heat, spot));
    });

  // Toucher la Lune : le lieu sous le doigt, sans bouger la caméra.
  let pressed: { id: number; x: number; y: number } | null = null;
  const canvas = renderer.domElement;
  canvas.addEventListener(
    'pointerdown',
    ({ isPrimary, pointerId, clientX, clientY }) => {
      pressed = isPrimary ? { id: pointerId, x: clientX, y: clientY } : null;
    }
  );
  canvas.addEventListener('pointerup', ({ pointerId, clientX, clientY }) => {
    const start = pressed;
    pressed = null;
    const moon = api.sceneSystem.getBody(HEAT_WORLD);
    if (
      !start ||
      start.id !== pointerId ||
      Math.hypot(clientX - start.x, clientY - start.y) > TAP_PX ||
      !heat ||
      !moon ||
      !layer.isShown() ||
      block.hidden
    )
      return;
    const rect = canvas.getBoundingClientRect();
    const origin = camera.getWorldPosition(new THREE.Vector3());
    const direction = new THREE.Vector3(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((clientY - rect.top) / rect.height) * 2,
      0.5
    )
      .unproject(camera)
      .sub(origin)
      .normalize();
    const hit = pickGeographic(origin, direction, moon);
    if (!hit) return;
    layer.show(heat, {
      lat: hit.latitudeDeg,
      lon: hit.longitudeDeg,
      id: null,
    });
    tell();
  });

  onLocaleChange(write);
  onUnitSystemChange(write);
  write();
  let lastText = -Infinity;
  let here = false;
  api.animationSystem.onFrame(() => {
    const was = here;
    here = bodyInfo.currentBody() === HEAT_WORLD;
    block.hidden = !here;
    // En partant, pas en arrivant : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (was && !here && layer.isShown()) layer.hide();
    const at = performance.now();
    if (!here || !block.open || at - lastText < 200) return;
    lastText = at;
    tell();
  });
}
