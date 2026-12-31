/** Un monde qui n'existe pas à toute date : une comète brisée au Soleil, un astéroïde tombé sur Terre. */
export interface Lifespan {
  readonly fromMs: number;
  readonly toMs: number;
}

/** Vrai quand le monde existe à cette date ; ceux qui n'ont pas de bornes existent toujours. */
export const livesAt = (
  { lifespan }: { readonly lifespan?: Lifespan },
  date: Date
): boolean =>
  !lifespan ||
  (date.getTime() >= lifespan.fromMs && date.getTime() <= lifespan.toMs);

/** Les bornes d'une fiche ; celle qui manque est ouverte. */
export const lifespanOf = (bounds: {
  readonly from?: string;
  readonly to?: string;
}): Lifespan => ({
  fromMs: bounds.from ? Date.parse(bounds.from) : -Infinity,
  toMs: bounds.to ? Date.parse(bounds.to) : Infinity,
});
