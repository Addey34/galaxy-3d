/**
 * LE REGISTRE DES SOURCES DE FAITS, tel que la fiche, le laboratoire et les pages générées le lisent.
 *
 * Hors du démarrage : la fiche le reçoit avec la provenance des faits (`config/cardFacts.ts`), le laboratoire avec son propre morceau.
 */
import { FACT_SOURCE_PROVIDERS } from '@/registry/providers/facts';
import type { FactSource } from './factSources';

/**
 * Sources primaires des faits, DÉRIVÉES du registre `src/registry/providers/`, dans l'ordre
 * qu'il déclare. Cet ordre est une donnée publiée : `seo/sourcesPage.ts` écrit le tableau des
 * sources primaires de `/sources` en parcourant cet objet.
 */
export const FACT_SOURCES = FACT_SOURCE_PROVIDERS satisfies Record<
  string,
  FactSource
>;

export type FactSourceId = keyof typeof FACT_SOURCES;

/**
 * Hôtes des sources, dérivés du registre : la fiche ne crée un lien que vers l'un d'eux
 * (`utils/safeUrl.ts`), sans liste parallèle à tenir à jour.
 */
export const FACT_SOURCE_HOSTS: ReadonlySet<string> = new Set(
  Object.values(FACT_SOURCES).map((source) => new URL(source.url).hostname)
);

/** Source d'un identifiant, ou `undefined` si le registre ne la connaît pas. */
export function factSource(id: string): FactSource | undefined {
  return (FACT_SOURCES as Record<string, FactSource>)[id];
}
