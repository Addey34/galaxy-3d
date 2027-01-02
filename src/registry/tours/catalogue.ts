/**
 * LE CATALOGUE LÉGER DES VISITES (GAL-TOUR-SCALE-001) : ce que le sélecteur lit avant qu'aucune
 * visite ne soit ouverte, c'est-à-dire un identifiant et un titre dans les quatre langues, dans
 * l'ordre de `order.json`.
 *
 * Il est DÉRIVÉ des fiches, jamais recopié : le greffon `deriveRegistryText` de `vite.config.ts`
 * lit les fiches et `order.json`, appelle `buildTourCatalogue`, et sert le résultat comme module
 * virtuel `virtual:tour-catalogue`. Ajouter une visite reste une fiche et une ligne dans
 * `order.json` : le sélecteur la voit sans que personne ne touche une liste.
 *
 * Ce module est PUR et sans entrée/sortie : le greffon (Node) et les tests l'importent tels quels.
 * Imports relatifs seulement, car la configuration de Vite ne résout pas l'alias `@/`.
 */
import type { LocalizedText } from '../../types';

/**
 * Ce qu'une visite demande et qu'un casque ne reproduit pas, LU dans ses étapes (GAL-XR-TOUR-ENTRY-001) :
 * `craft` approche/inspection d'un engin, `view` point de vue `from`/`side` ou vue des frontières, `dive` plongée sur un lieu.
 * Même vocabulaire que le pont immersif (`ui/xrTourBridge`), qui y ajoute `place` (objet sans corps dans la
 * scène : se constate à l'exécution, pas dans la fiche).
 */
export type StaticXRLimit = 'craft' | 'view' | 'dive';

export function tourXRLimits(steps: readonly unknown[]): StaticXRLimit[] {
  const found = new Set<StaticXRLimit>();
  for (const raw of steps) {
    const step = raw as { kind?: string; from?: unknown; side?: unknown };
    if (step.kind === 'approachCraft' || step.kind === 'inspectCraft')
      found.add('craft');
    else if (
      (step.kind === 'flyTo' && (step.from || step.side)) ||
      step.kind === 'showFrontiers' ||
      step.kind === 'showFlares' ||
      step.kind === 'showTransit' ||
      step.kind === 'showStoneOrbit'
    )
      found.add('view');
    else if (
      step.kind === 'diveTo' ||
      step.kind === 'showRoute' ||
      step.kind === 'showQuakes' ||
      step.kind === 'showVolcanoes' ||
      step.kind === 'showMoonFlashes' ||
      step.kind === 'showNewCraters' ||
      step.kind === 'showIceJets' ||
      step.kind === 'showTsunamis' ||
      step.kind === 'showEruptions' ||
      step.kind === 'showSeaLevel' ||
      step.kind === 'showLaunches' ||
      step.kind === 'showDustDevils' ||
      step.kind === 'showMoonHeat' ||
      step.kind === 'showWarming' ||
      step.kind === 'showSeaIce' ||
      step.kind === 'showMagneticPole' ||
      step.kind === 'showDrift' ||
      step.kind === 'showGravity' ||
      step.kind === 'showTravellers' ||
      step.kind === 'showPeople' ||
      step.kind === 'showRain' ||
      step.kind === 'drainOcean' ||
      step.kind === 'showRedSpot' ||
      step.kind === 'showLights' ||
      step.kind === 'showCrowd' ||
      step.kind === 'showOzone' ||
      step.kind === 'showForest' ||
      step.kind === 'showBelt' ||
      step.kind === 'showLightning' ||
      step.kind === 'showAncientEarth' ||
      step.kind === 'showPlates' ||
      step.kind === 'showFireballs' ||
      step.kind === 'showMeteorites' ||
      step.kind === 'showCyclones' ||
      step.kind === 'showCraters'
    )
      found.add('dive');
  }
  return [...found];
}

export interface TourCatalogueEntry {
  readonly id: string;
  readonly title: LocalizedText;
  /**
   * Les corps que la visite REJOINT (cibles de ses `flyTo`, dans l'ordre, sans doublon) et les lieux où elle
   * PLONGE (`diveTo`, avec le corps du dernier `flyTo` qui précède) : LUS dans ses étapes, jamais écrits à
   * part. Ce sont les relations « ce corps, ce lieu → cette visite » de l'observation interconnectée
   * (GAL-OBSERVATION-001).
   */
  readonly bodies: readonly string[];
  readonly places: readonly { readonly body: string; readonly name: string }[];
  /** Les sondes que la visite met en scène (approche, inspection, événement de mission), lues dans ses étapes. */
  readonly crafts: readonly string[];
  /** Ce que la visite demande et que l'immersion ne reproduit pas (vide : elle se joue entière dans un casque). */
  readonly xrLimits: readonly StaticXRLimit[];
  /** Le titre du groupe que cette visite OUVRE dans le sélecteur ; absent pour les suivantes du groupe. */
  readonly section?: LocalizedText;
}

/** Un groupe du sélecteur, déclaré dans `order.json` : il commence à `from` et court jusqu'au groupe suivant. */
export interface TourSection {
  readonly from: string;
  readonly title: LocalizedText;
}

/** Les corps rejoints et les lieux visités par une fiche, lus dans ses étapes. */
export function tourReach(steps: readonly unknown[]): {
  bodies: string[];
  places: { body: string; name: string }[];
} {
  const bodies: string[] = [];
  const places: { body: string; name: string }[] = [];
  let current: string | null = null;
  for (const raw of steps) {
    const step = raw as {
      kind?: string;
      body?: unknown;
      place?: unknown;
      view?: unknown;
    };
    // Les points de Lagrange se regardent autour d'une planète : `earthPoints`, `jupiterPoints` ; un bouclier aussi.
    if (step.kind === 'showFrontiers') {
      const planet = /^(\w+)(?:Points|Shield)$/.exec(String(step.view))?.[1];
      if (planet && !bodies.includes(planet)) bodies.push(planet);
    } else if (step.kind === 'flyTo' && typeof step.body === 'string') {
      current = step.body;
      if (!bodies.includes(step.body)) bodies.push(step.body);
    } else if (
      step.kind === 'diveTo' &&
      typeof step.place === 'string' &&
      current &&
      !places.some((p) => p.body === current && p.name === step.place)
    )
      places.push({ body: current, name: step.place });
  }
  return { bodies, places };
}

/**
 * Les sondes qu'une visite met en scène : `approachCraft`, `inspectCraft` (par `craft`) et
 * `jumpToMissionEvent` (par `craft`). Lues dans les étapes, jamais écrites à part.
 */
export function tourCrafts(steps: readonly unknown[]): string[] {
  const crafts = new Set<string>();
  for (const raw of steps) {
    const step = raw as { kind?: string; craft?: unknown };
    if (
      (step.kind === 'approachCraft' ||
        step.kind === 'inspectCraft' ||
        step.kind === 'jumpToMissionEvent') &&
      typeof step.craft === 'string'
    )
      crafts.add(step.craft);
  }
  return [...crafts];
}

/**
 * Les fiches dans l'ordre déclaré. Refuse un ordre qui ne recouvre pas exactement les fiches :
 * une fiche oubliée dans `order.json` serait une visite invisible, et un identifiant en trop une
 * entrée de sélecteur qui ne lance rien.
 */
export function orderTourRecords<T extends { readonly id: string }>(
  records: readonly T[],
  order: readonly string[]
): T[] {
  const byId = new Map(records.map((record) => [record.id, record]));
  if (
    byId.size !== records.length ||
    order.length !== records.length ||
    new Set(order).size !== order.length ||
    order.some((id) => !byId.has(id))
  )
    throw new Error('registre des visites : ordre, doublon ou fiche manquante');
  return order.map((id) => byId.get(id)!);
}

/**
 * Les groupes du sélecteur, par visite d'ouverture. Refuse un groupe qui ne commence nulle part, deux groupes au
 * même endroit, des groupes hors de l'ordre des visites, ou des visites avant le premier groupe.
 */
function sectionStarts(
  sections: readonly TourSection[],
  order: readonly string[]
): Map<string, LocalizedText> {
  const positions = sections.map((section) => order.indexOf(section.from));
  if (
    sections.length > 0 &&
    (positions[0] !== 0 ||
      positions.some((at, i) => i > 0 && at <= positions[i - 1]!))
  )
    throw new Error('registre des visites : groupes du sélecteur incohérents');
  return new Map(sections.map(({ from, title }) => [from, title]));
}

export function buildTourCatalogue(
  records: readonly {
    readonly id: string;
    readonly title: LocalizedText;
    readonly steps?: readonly unknown[];
  }[],
  order: readonly string[],
  sections: readonly TourSection[] = []
): TourCatalogueEntry[] {
  const starts = sectionStarts(sections, order);
  return orderTourRecords(records, order).map(({ id, title, steps }) => {
    const section = starts.get(id);
    return {
      id,
      title,
      ...tourReach(steps ?? []),
      crafts: tourCrafts(steps ?? []),
      xrLimits: tourXRLimits(steps ?? []),
      ...(section ? { section } : {}),
    };
  });
}

/**
 * Le catalogue tel qu'il voyage : une ligne par visite, sans répéter le nom des champs ni le corps d'une suite de lieux. Il pèse sur
 * l'ouverture par `?tour=`, et chaque visite l'allonge ; le module rend les mêmes `TourCatalogueEntry` (`catalogue.test.ts`).
 */
export function tourCatalogueModule(
  entries: readonly TourCatalogueEntry[]
): string {
  const rows = entries.map((entry) => {
    const places: string[][] = [];
    for (const { body, name } of entry.places) {
      const last = places.at(-1);
      if (last?.[0] === body) last.push(name);
      else places.push([body, name]);
    }
    const row: unknown[] = [
      entry.id,
      entry.title,
      entry.bodies.join(' '),
      entry.xrLimits.join(' '),
      entry.crafts.join(' '),
      places.map((group) => group.join('|')).join('/'),
      entry.section ?? '',
    ];
    while (row.at(-1) === '') row.pop();
    return row;
  });
  return `const words=(s)=>s?s.split(' '):[];
const rows = ${JSON.stringify(rows)};
const entries=rows.map(([id,title,bodies,xr,crafts,places,section])=>({id,title,bodies:words(bodies),places:places?places.split('/').flatMap((group)=>{const [body,...names]=group.split('|');return names.map((name)=>({body,name}))}):[],crafts:words(crafts),xrLimits:words(xr),...(section?{section}:{})}));
export{entries as default};`;
}
