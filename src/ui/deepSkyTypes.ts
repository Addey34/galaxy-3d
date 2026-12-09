/**
 * Le type OpenNGC → la clé de sa phrase (`dict-card-*`), partagé par la fiche du ciel profond et la vue de
 * l'espace profond : un petit module à part, pour que ni l'une ni l'autre n'embarque l'autre.
 */
/** Le type OpenNGC → la clé de sa phrase ; un type que le fichier ajouterait reste en son code. */
export const TYPE_KEYS: Readonly<Record<string, string>> = {
  G: 'deep.type.G',
  OCl: 'deep.type.OCl',
  'Cl+N': 'deep.type.ClN',
  GCl: 'deep.type.GCl',
  Neb: 'deep.type.Neb',
  HII: 'deep.type.HII',
  PN: 'deep.type.PN',
  RfN: 'deep.type.RfN',
  SNR: 'deep.type.SNR',
};
