/**
 * LE BLOC « VIDER LES OCÉANS » DE LA FICHE DE LA TERRE (lot 82) : un curseur baisse la mer jusqu'au fond des fosses, et l'endroit touché dit sa
 * profondeur. Le dessin est `ui/oceanFloorLayer`, le calcul `core/oceanFloor`. Rien ne se charge avant l'ouverture du bloc.
 */
import { formatIsoDay } from '@/core/dateText';
import {
  OCEAN_PLACES,
  oceanPlace,
  shareAt,
  towers,
  type OceanFloorFile,
} from '@/core/oceanFloor';
import { onUnitSystemChange } from '@/core/units';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import { onGlobeTap } from './globeTap';
import { metresName } from './heightText';
import {
  FLOOR_INKS,
  levelText,
  OCEAN_WORLD,
  oceanDive,
  oceanFloorLayer,
  roundMetres,
} from './oceanFloorLayer';
import { requestPlaceDive } from './placeDive';
import './quakesBlock.css';
import './launchesBlock.css';
import './moonHeatBlock.css';
import './oceanFloorBlock.css';

export function setupOceanFloorBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = oceanFloorLayer({
    camera: api.cameraSystem.camera,
    target: () => api.cameraSystem.targetName,
    body: (name) => api.sceneSystem.getBody(name),
    onFrame: (cb) => api.animationSystem.onFrame(cb),
  });
  const make = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className = ''
  ): HTMLElementTagNameMap[K] => {
    const element = document.createElement(tag);
    element.className = className;
    return element;
  };
  const block = make('details', 'bi-measured bi-ocean');
  block.id = 'ocean-floor';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const shown = make('label', 'bi-ring-assisted');
  const box = make('input');
  box.type = 'checkbox';
  box.id = 'ocean-shown';
  const shownText = make('span');
  shown.append(box, shownText);
  const drain = make('button', 'bi-notable-place');
  drain.type = 'button';
  drain.id = 'ocean-drain';
  const field = make('label', 'bi-launches-year');
  const fieldText = make('span');
  const slider = make('input');
  slider.type = 'range';
  slider.id = 'ocean-level';
  slider.min = '0';
  field.append(fieldText, slider);
  const line = make('p', 'bi-heat-now');
  line.id = 'ocean-now';
  const scale = make('div', 'bi-ocean-scale');
  const scaleText = make('span');
  const bar = make('div', 'bi-ocean-bar');
  bar.setAttribute('aria-hidden', 'true');
  const ends = make('div', 'bi-ocean-ends');
  const [shallow, deep] = [make('span'), make('span')];
  ends.append(shallow, deep);
  scale.append(scaleText, bar, ends);
  const places = make('label', 'bi-quakes-pick');
  const placesText = make('span');
  const pick = make('select');
  pick.id = 'ocean-place';
  places.append(placesText, pick);
  const touch = make('p');
  touch.id = 'ocean-touched';
  const note = make('p', 'bi-notable-hint');
  const sources = make('p', 'bi-ring-sources');
  block.append(
    summary,
    lead,
    shown,
    field,
    line,
    drain,
    scale,
    places,
    touch,
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let file: OceanFloorFile | null = null;
  let failed = false;
  let touched: { lat: number; lon: number } | null = null;

  const option = (value: string, text: string): HTMLOptionElement => {
    const o = make('option');
    o.value = value;
    o.textContent = text;
    return o;
  };
  const link = (href: string, text: string): HTMLAnchorElement => {
    const a = make('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = text;
    return a;
  };
  /** Une part, sans jamais dire « 0 » ou « 100 » quand il en reste. */
  const percent = (share: number): string => {
    if (share > 0 && share < 0.1) return t('ocean.trace');
    const shownShare =
      share > 0 && share < 1
        ? Number(share.toPrecision(1))
        : share < 100
          ? Math.min(99, Math.round(share))
          : 100;
    return (shownShare / 100).toLocaleString(intlLocale(), {
      style: 'percent',
      maximumFractionDigits: 1,
    });
  };

  const tellTouched = (): void => {
    const metres = touched && layer.depthAt(touched.lat, touched.lon);
    const said =
      metres === null
        ? t(touched ? 'ocean.land' : 'ocean.touch')
        : t('ocean.depth', { depth: metresName(roundMetres(metres)) });
    const high = metres === null ? 0 : towers(metres);
    touch.textContent =
      high > 1 ? `${said} ${t('ocean.towers', { count: String(high) })}` : said;
  };

  const tell = (): void => {
    if (!file) return;
    const on = layer.isShown();
    box.checked = on;
    for (const part of [drain, field, line, scale, places, touch])
      part.toggleAttribute('hidden', !on);
    if (!on) return;
    const metres = layer.metres();
    if (document.activeElement !== slider || layer.isMoving())
      slider.value = String(metres);
    const text =
      metres < 1
        ? t('ocean.now.full')
        : t('ocean.now', {
            level: levelText(metres),
            // L'arrondi du fichier atteint 100 avant que la dernière fosse soit vide.
            dry: percent(
              Math.min(
                shareAt(file, file.dry, metres),
                shareAt(file, file.left, metres) > 0 ? 99 : 100
              )
            ),
            left: percent(shareAt(file, file.left, metres)),
          });
    if (line.textContent !== text) {
      line.textContent = text;
      slider.setAttribute('aria-valuetext', levelText(metres));
    }
    const label = t(
      layer.isMoving()
        ? 'launches.pause'
        : metres < file.scaleM
          ? 'ocean.drain'
          : 'ocean.fill'
    );
    if (drain.textContent !== label) drain.textContent = label;
  };

  const write = (): void => {
    summary.textContent = t('ocean.label');
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        part.toggleAttribute('hidden', !file);
    if (!file) {
      lead.textContent = t(failed ? 'quakes.failed' : 'quakes.reading');
      return;
    }
    const { scaleM, stepM, pages } = file;
    lead.textContent = t('ocean.lead');
    shownText.textContent = t('ocean.show');
    fieldText.textContent = t('ocean.slider');
    slider.max = String(scaleM);
    slider.step = String(stepM);
    scaleText.textContent = t('ocean.scale');
    bar.style.background = `linear-gradient(to right, ${FLOOR_INKS.map(
      ([km, ink]) => `${ink} ${((km * 1000) / scaleM) * 100}%`
    ).join(', ')})`;
    shallow.textContent = metresName(0);
    deep.textContent = metresName(scaleM);
    placesText.textContent = t('ocean.places');
    const was = pick.value;
    pick.replaceChildren(
      option('', t('ocean.choose')),
      ...OCEAN_PLACES.map(({ id }) => option(id, t(`ocean.place.${id}`)))
    );
    pick.value = was;
    note.textContent = t('ocean.note');
    sources.replaceChildren(
      link(file.relief, 'ETOPO1 (NOAA)'),
      ...Object.values(pages).flatMap((page) => [
        ' · ',
        link(page, new URL(page).hostname.replace(/^www\./, '')),
      ]),
      ` · ${t('interior.read', {
        day: formatIsoDay(file.retrieved, getLocale(), intlLocale()),
      })}`
    );
    line.textContent = '';
    tellTouched();
    tell();
  };

  const open = async (): Promise<void> => {
    if (file) return;
    try {
      file = await layer.load();
      failed = false;
    } catch (error) {
      failed = true;
      Logger.warn('[Ocean] fonds des mers illisibles', error);
    }
    write();
  };
  const forget = (): void => {
    touched = null;
    layer.mark(null);
    tellTouched();
  };
  block.addEventListener('toggle', () => {
    if (block.open) void open();
  });
  box.addEventListener('change', () => {
    if (!file) return;
    pick.value = '';
    if (box.checked) {
      layer.show(file, 0);
      requestPlaceDive(oceanDive('world', 'card'));
    } else layer.hide();
    forget();
    tell();
  });
  drain.addEventListener('click', () => {
    if (layer.isMoving()) layer.hold();
    else layer.drain(layer.metres() < file!.scaleM ? file!.scaleM : 0, true);
    tell();
  });
  slider.addEventListener('input', () => {
    layer.seek(Number(slider.value));
    tell();
  });
  pick.addEventListener('change', () => {
    const place = oceanPlace(pick.value);
    if (!place) return;
    const from = layer.metres();
    layer.show(file!, from, { place });
    forget();
    layer.drain(place.metres, true);
    requestPlaceDive(oceanDive(place.id, 'card'));
  });
  onGlobeTap(
    api,
    OCEAN_WORLD,
    () => file !== null && layer.isShown() && !block.hidden,
    (lat, lon) => {
      touched = { lat, lon };
      layer.mark(touched);
      tellTouched();
    }
  );

  onLocaleChange(write);
  onUnitSystemChange(write);
  write();
  let lastText = -Infinity;
  let here = false;
  api.animationSystem.onFrame(() => {
    const was = here;
    here = bodyInfo.currentBody() === OCEAN_WORLD;
    block.hidden = !here;
    // En partant, pas en arrivant : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (was && !here && layer.isShown()) layer.hide();
    const at = performance.now();
    if (!here || !block.open || at - lastText < 100) return;
    lastText = at;
    tell();
  });
}
