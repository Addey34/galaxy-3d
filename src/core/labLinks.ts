/**
 * LABORATOIRE -> VISITE (GAL-PRODUCT-COHERENCE-001). Module PUR : depuis les mondes qu'une expérience montre, les
 * visites guidées qui les REJOIGNENT réellement. La relation est lue dans les étapes des visites (`bodies` du
 * catalogue, cibles de leurs `flyTo`), jamais écrite à part : une visite ajoutée à `order.json` apparaît d'elle-même.
 */
export interface TourReach {
  readonly id: string;
  readonly bodies: readonly string[];
}

/**
 * Au plus `max` visites, les plus recouvrantes d'abord (nombre de mondes de l'expérience qu'elles rejoignent),
 * à égalité l'ordre du catalogue ; aucune visite sans recouvrement n'est proposée.
 */
export function toursForWorlds(
  catalogue: readonly TourReach[],
  worlds: readonly string[],
  max = 2
): string[] {
  const wanted = new Set(worlds);
  return catalogue
    .map((tour, order) => ({
      id: tour.id,
      order,
      overlap: tour.bodies.filter((body) => wanted.has(body)).length,
    }))
    .filter((entry) => entry.overlap > 0)
    .sort((a, b) => b.overlap - a.overlap || a.order - b.order)
    .slice(0, max)
    .map((entry) => entry.id);
}
