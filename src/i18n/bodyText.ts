/**
 * Accès localisé au contenu documentaire du catalogue (nom d'affichage + description).
 *
 * Le catalogue reste la source unique : ce module ne fait que choisir la bonne langue.
 * Nom : `displayName[locale]` sinon la clé capitalisée (correcte en anglais pour tous les
 * corps actuels). Description : `description[locale]` sinon repli anglais, sinon vide.
 */
import { NAVIGABLE_BODIES } from '@/config/navigable';
import type { CelestialBodyConfig, LocalizedText } from '@/types';
import { getLocale } from './index';

// Corps du catalogue ET objets d'instrument (sondes, interstellaires) : un nom s'affiche de
// la même façon des deux côtés, sinon une sonde sélectionnée n'aurait pas de nom (cf.
// `config/navigable.ts`).
const CONFIGS = NAVIGABLE_BODIES;

/** Les noms des mondes tardifs, posés par leur index (`config/lateWorlds.ts`) : une liste les nomme avant leur arrivée. */
const LATE_NAMES = new Map<string, LocalizedText>();

export function nameLateWorlds(
  rows: readonly { readonly id: string; readonly displayName: LocalizedText }[]
): void {
  for (const { id, displayName } of rows) LATE_NAMES.set(id, displayName);
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Nom d'affichage localisé d'un corps (clé du catalogue → nom). */
export function bodyDisplayName(name: string): string {
  const names = CONFIGS.get(name)?.displayName ?? LATE_NAMES.get(name);
  return names?.[getLocale()] ?? capitalize(name);
}

/** Description localisée d'un corps (chaîne vide si absente). Accepte la config directement. */
export function bodyDescription(cfg: CelestialBodyConfig): string {
  const d = cfg.realData?.description;
  if (!d) return '';
  // Texte différé pas encore arrivé (`config/cardText.ts`) : chaîne vide, la fiche se re-rend.
  return d[getLocale()] ?? d.en ?? '';
}
