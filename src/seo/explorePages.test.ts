import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TOUR_SCRIPTS } from '@/config/tourScripts';
import { parsePermalink } from '@/core/permalink';
import {
  parseDeepSpaceAddress,
  parseStellarAddress,
  parseSystemAddress,
} from '@/core/stellarPermalink';
import { messages } from '@/i18n/allDictionaries';
import { LOCALES } from '@/i18n/locales';
import { PRESETS } from '@/registry/presets';
import { EXPERIMENTS } from '@/ui/labExperiments';
import { escapeHtml } from './bodyLandingPage';
import { docPath, EXPLORE_SLUG } from './documentPage';
import { EXPLORE_VIEWS, exploreHref, explorePage } from './explorePages';

/** Comme l'application, qui n'accepte que les noms de son catalogue. */
const BODIES = new Set(['earth', 'moon', 'mars', 'pluto']);
const permalink = (search: string) => parsePermalink(search, BODIES);

/**
 * LA PORTE D'ENTRÉE (GAL-PRODUCT-MATURITY-002). Ce qu'elle promet se confronte au code : chaque adresse est
 * relue par l'analyseur de l'application qui la sert, chaque visite et chaque expérience vient de son registre.
 */
const inputs = {
  origin: 'https://galaxy.adrianguichard.dev',
  updated: '2026-12-11',
  tours: TOUR_SCRIPTS,
  experiments: EXPERIMENTS,
};

const ROOT = resolve(__dirname, '../..');

describe.each(LOCALES)('page « découvrir » en %s', (locale) => {
  const page = explorePage(inputs, locale);

  it('porte le chemin de sa langue', () => {
    expect(page.slug).toBe(EXPLORE_SLUG);
    expect(page.canonical).toBe(
      `${inputs.origin}${docPath(EXPLORE_SLUG, locale)}`
    );
  });

  it('ne laisse aucun emplacement vide ni tiret cadratin', () => {
    expect(page.body).not.toMatch(/\{[a-zA-Z]+\}/);
    expect(page.body + page.title + page.description).not.toMatch(/[—–]/);
  });

  it('liste chaque visite du registre, avec son adresse et son compte', () => {
    for (const tour of TOUR_SCRIPTS) {
      const href = exploreHref(
        { body: 'earth', query: `tour=${tour.id}` },
        locale
      );
      expect(page.body, tour.id).toContain(
        `<a href="${href}">${escapeHtml(tour.title[locale])}</a>`
      );
      expect(permalink(new URL(href, inputs.origin).search).tour).toBe(tour.id);
    }
    expect(page.body).toContain(`(${TOUR_SCRIPTS.length})`);
  });

  it('nomme chaque expérience du laboratoire et les boutons par leur libellé', () => {
    for (const e of EXPERIMENTS)
      expect(page.body).toContain(escapeHtml(messages[locale][e.titleKey]));
    for (const key of [
      'weather.trigger.aria',
      'earthEvents.trigger.aria',
      'journal.openButton',
      'measure.trigger',
      'lab.open',
    ] as const)
      expect(page.body, key).toContain(escapeHtml(messages[locale][key]));
  });

  it('propose des adresses que l’application lit', () => {
    for (const view of Object.values(EXPLORE_VIEWS))
      expect(page.body).toContain(
        `href="${escapeHtml(exploreHref(view, locale))}"`
      );
  });
});

describe('les adresses proposées', () => {
  const search = (id: keyof typeof EXPLORE_VIEWS) =>
    `?${EXPLORE_VIEWS[id].query}`;

  it('sont comprises par les analyseurs de l’application', () => {
    const preset = permalink(search('weather')).preset;
    expect(PRESETS.map((p) => p.id)).toContain(preset);
    expect(permalink(search('trueScale')).mode).toBe('explo');
    const moonPlace = permalink(search('moonPlace'));
    expect(moonPlace.place).toBe('Tycho');
    expect(moonPlace.mode).toBe('explo');
    expect(moonPlace.date).not.toBeNull();
    expect(parseStellarAddress(search('neighbourhood'))).not.toBeNull();
    expect(parseSystemAddress(search('system'))?.host).toBe('trappist-1');
    expect(parseDeepSpaceAddress(search('deepSpace'))).not.toBeNull();
  });

  it('nomment un lieu et un hôte livrés', () => {
    const moon = JSON.parse(
      readFileSync(resolve(ROOT, 'public/assets/gazetteer/moon.json'), 'utf-8')
    ) as { name: string }[];
    expect(moon.map((f) => f.name)).toContain('Tycho');
    const systems = JSON.parse(
      readFileSync(resolve(ROOT, 'public/assets/sky/exoplanets.json'), 'utf-8')
    ) as { systems: unknown[] };
    expect(JSON.stringify(systems.systems)).toContain('TRAPPIST-1');
  });
});
