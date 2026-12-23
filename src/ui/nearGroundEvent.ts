/**
 * Émis sur `window` quand la caméra ARRIVE près du sol, au seuil de « Viser le ciel » (`ui/skyLook`), une fois par
 * approche. Le nom vit seul ici : l'émetteur se charge à la demande, et l'importer depuis la fiche du corps
 * (`ui/bodyInfo`, qui est du démarrage) l'y ferait entrer.
 */
export const NEAR_GROUND_EVENT = 'galaxy:near-ground';
