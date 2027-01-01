/**
 * LE BLOC « SÉISMES » DE LA FICHE DE LA LUNE ET DE MARS (lot 54) : ce que les instruments y ont senti, ce qu'on a su placer, et une secousse à
 * la fois, avec sa date et sa marge. Le dessin est `ui/quakeLayer`, le calcul `core/quakes`. Rien ne se charge avant l'ouverture du bloc.
 */
import { isMoonFile, placedQuakes, type PlacedQuake } from '@/core/quakes';
import type { QuakeFile, QuakeKind } from '@/core/quakes';
import { intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import { createMorningLine } from './morningLine';
import { requestPlaceDive } from './placeDive';
import {
  isQuakeWorld,
  quakeDay,
  quakeKm,
  quakeLayer,
  quakeName,
  quakeSize,
  type QuakeWorld,
} from './quakeLayer';
import './quakesBlock.css';

/** L'ordre des familles dans la liste, et celles d'un monde sont les seules qu'il montre. */
const FAMILIES: readonly QuakeKind[] = [
  'quake',
  'impact',
  'shallow',
  'crash',
  'nest',
];
const KM_PER_DEG: Record<QuakeWorld, number> = { moon: 30.3, mars: 59.2 };

const number = (n: number): string => n.toLocaleString(intlLocale());

function lasted(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  return hours
    ? t('quakes.hours', {
        hours: String(hours),
        minutes: String(minutes % 60),
      })
    : t('quakes.minutes', { minutes: String(minutes) });
}

/** Ce qu'on sait de cette secousse, et ce qu'on en sait mal. */
function story(quake: PlacedQuake, world: QuakeWorld): string {
  const parts: string[] = [];
  const day = quake.at ? quakeDay(quake.at) : '';
  const magnitude =
    quake.magnitude === undefined ? '' : quakeSize(quake.magnitude);
  if (quake.kind === 'nest') {
    parts.push(
      t(quake.assumed ? 'quakes.nest.assumed' : 'quakes.nest', {
        depth: quakeKm(quake.depthKm!),
        error: quakeKm(quake.depthErrorKm!),
        count: number(quake.quakes!),
      })
    );
    const spread = quake.errorDeg! * KM_PER_DEG[world];
    parts.push(t('quakes.nest.place', { error: quakeKm(spread) }));
    return parts.join(' ');
  }
  parts.push(t(`quakes.story.${quake.kind}`, { day }));
  if (magnitude)
    parts.push(
      t(world === 'moon' ? 'quakes.size.moon' : 'quakes.size.mars', {
        magnitude,
      })
    );
  if (quake.minutes)
    parts.push(t('quakes.lasted', { time: lasted(quake.minutes) }));
  if (quake.missKm)
    parts.push(t('quakes.missed', { distance: quakeKm(quake.missKm) }));
  if (quake.doubtful) parts.push(t('quakes.doubtful'));
  return parts.join(' ');
}

export function setupQuakesBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('samples');
  if (!anchor) return;
  const layer = quakeLayer({
    camera: api.cameraSystem.camera,
    target: () => api.cameraSystem.targetName,
    body: (name) => api.sceneSystem.getBody(name),
    onFrame: (cb) => api.animationSystem.onFrame(cb),
  });
  const block = document.createElement('details');
  block.className = 'bi-measured bi-quakes';
  block.id = 'quakes';
  block.hidden = true;
  const paragraph = (className = ''): HTMLParagraphElement => {
    const p = document.createElement('p');
    p.className = className;
    return p;
  };
  const summary = document.createElement('summary');
  const lead = paragraph();
  const place = paragraph();
  const toggle = document.createElement('label');
  toggle.className = 'bi-ring-assisted';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'quakes-shown';
  const toggleText = document.createElement('span');
  toggle.append(box, toggleText);
  const legend = paragraph('bi-notable-hint');
  const field = document.createElement('label');
  field.className = 'bi-quakes-pick';
  const fieldText = document.createElement('span');
  const pick = document.createElement('select');
  field.append(fieldText, pick);
  const about = paragraph();
  about.setAttribute('role', 'status');
  const jump = document.createElement('button');
  jump.type = 'button';
  jump.className = 'bi-notable-place';
  const margin = paragraph('bi-notable-hint');
  const sources = paragraph('bi-ring-sources');
  block.append(
    summary,
    lead,
    place,
    toggle,
    legend,
    field,
    about,
    jump,
    margin,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let world: QuakeWorld | null = null;
  let file: QuakeFile | null = null;
  let quakes: readonly PlacedQuake[] = [];
  const chosen = (): PlacedQuake | undefined =>
    quakes.find(({ id }) => id === pick.value);

  const dive = (): void => {
    const quake = chosen();
    if (quake && world)
      void layer
        .locate(world, quake.id)
        .then((spot) => spot && requestPlaceDive(spot));
  };
  const morning = createMorningLine(
    api,
    () => {
      const quake = chosen();
      return quake && world ? { body: world, ...quake } : null;
    },
    dive
  );
  jump.after(morning.night, morning.button);

  const describe = (): void => {
    const quake = chosen();
    about.hidden = !quake;
    about.textContent = quake ? story(quake, world!) : '';
    jump.hidden = !quake?.at;
    morning.refresh();
  };

  const write = (): void => {
    summary.textContent = t('quakes.label');
    toggleText.textContent = t('quakes.show');
    fieldText.textContent = t('quakes.pick');
    jump.textContent = t('quakes.jump');
    for (const part of [place, toggle, legend, field, margin, sources])
      part.hidden = !file;
    if (!file || !world) {
      about.hidden = jump.hidden = true;
      morning.refresh();
      return;
    }
    const years = {
      from: file.from.slice(0, 4),
      to: file.to.slice(0, 4),
      all: number(file.counts.all),
    };
    if (isMoonFile(file)) {
      const { all, deep, impacts, shallow, dropped } = file.counts;
      lead.textContent = t('quakes.moon.lead', {
        ...years,
        deep: number(deep),
        impacts: number(impacts),
        shallow: number(shallow),
        others: number(all - deep - impacts - shallow - dropped),
      });
      place.textContent = t('quakes.moon.place', {
        shallow: number(file.shallow.length),
        nests: number(file.nests.length),
        crashes: number(file.crashes.length),
      });
      margin.textContent = t('quakes.moon.margin', {
        degree: quakeKm(KM_PER_DEG.moon),
        depth: quakeKm(file.shallowDepthKm),
      });
    } else {
      const { region } = file;
      lead.textContent = t('quakes.mars.lead', {
        ...years,
        quakes: number(file.counts.quakes),
        crackles: number(file.counts.crackles),
        placed: number(file.quakes.length),
      });
      place.textContent = t('quakes.mars.place', {
        near: number(region.quakes),
        of: number(region.of),
        distance: quakeKm(region.withinKm),
        region: region.name,
      });
      const misses = file.quakes.flatMap(({ missKm }) => missKm ?? []);
      margin.textContent = t('quakes.mars.margin', {
        least: quakeKm(Math.min(...misses)),
        most: quakeKm(Math.max(...misses)),
      });
    }
    legend.textContent = t(`quakes.${world}.legend`);
    const was = pick.value;
    const none = document.createElement('option');
    none.value = '';
    none.textContent = t('quakes.none');
    pick.replaceChildren(
      none,
      ...FAMILIES.flatMap((kind) => {
        const family = quakes.filter((quake) => quake.kind === kind);
        if (!family.length) return [];
        const group = document.createElement('optgroup');
        group.label = t(`quakes.family.${kind}`);
        group.append(
          ...family.map((quake) => {
            const option = document.createElement('option');
            option.value = quake.id;
            option.textContent = quakeName(quake);
            return option;
          })
        );
        return [group];
      })
    );
    pick.value = was;
    const link = document.createElement('a');
    link.href = file.source.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = file.source.title;
    sources.replaceChildren(
      link,
      ` · ${file.source.publisher} · ${t('interior.read', { day: quakeDay(file.retrieved) })}`
    );
    describe();
  };

  const draw = (): void => {
    if (world && box.checked) layer.show(world, pick.value || null);
    else layer.hide();
  };
  const read = (): void => {
    const asked = world;
    if (!asked || file) return;
    lead.textContent = t('quakes.reading');
    layer.load(asked).then(
      (next) => {
        if (world !== asked) return;
        file = next;
        quakes = placedQuakes(next);
        write();
      },
      (error: unknown) => {
        Logger.warn('[quakesBlock] relevé illisible', error);
        if (world === asked) lead.textContent = t('quakes.failed');
      }
    );
  };
  block.addEventListener('toggle', () => {
    if (block.open) read();
  });
  box.addEventListener('change', draw);
  pick.addEventListener('change', () => {
    morning.forget();
    describe();
    if (chosen()) box.checked = true;
    draw();
    dive();
  });
  jump.addEventListener('click', () => {
    const at = chosen()?.at;
    if (at) api.orbitalMechanics.jumpToDate(new Date(at));
  });

  onLocaleChange(write);
  let shown: string | null = null;
  let lastCheck = -Infinity;
  api.animationSystem.onFrame(() => {
    const now = performance.now();
    if (now - lastCheck < 250) return;
    lastCheck = now;
    // Une visite allume et éteint la même couche.
    box.checked = layer.isShown();
    if (block.open && file) morning.refresh();
    const current = bodyInfo.currentBody();
    if (current === shown) return;
    shown = current;
    // Quitter un monde rend son globe nu ; fermer la fiche, non : le dessin se regarde sans elle.
    if (current === null) return;
    const next = isQuakeWorld(current) ? current : null;
    block.hidden = !next;
    if (next === world) return;
    // En arrivant, non : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (world) layer.hide();
    world = next;
    file = null;
    quakes = [];
    block.open = false;
    box.checked = false;
    pick.replaceChildren();
    write();
  });
}
