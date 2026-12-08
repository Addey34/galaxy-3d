/**
 * LA POLITIQUE DE BLOCAGE PAR L'ENVELOPPE : APPROUVÉE par le propriétaire (GAL-RELEASE-RELIABILITY-001, #631, lot clos).
 *
 * Ce qui est ACQUIS (décision existante) : alerte à 24 min, garde-fou de 30 min qui rend l'étape rouge, donc la
 * publication refusée. Ce qui est APPROUVÉ ici (statut confirmé par le propriétaire à la clôture du lot, sans changement de seuil
 * ni de logique) : refuser aussi la publication quand un shard VERT dépasse `ENVELOPE_BLOCK_MINUTES` (27 min). Une réserve
 * ponctuelle entre 24 et 27 min acceptée pour UNE campagne (24,5 min, 2026-12-08) n'est PAS une autorisation
 * permanente : la porte l'affiche en alerte à chaque fois.
 *
 * Pour retirer ce blocage sans toucher à la porte : `ENVELOPE_BLOCK_ENABLED = false` (l'alerte à 24 min et le
 * garde-fou de 30 min restent).
 */
export const ENVELOPE_BLOCK_MINUTES = 27;
export const ENVELOPE_BLOCK_ENABLED = true;
export const ENVELOPE_BLOCK_STATUS =
  'politique APPROUVÉE par le propriétaire (GAL-RELEASE-RELIABILITY-001)';

/**
 * Fichiers dont TOUS les tests sont volontairement ignorés (`test.skip`) : un fichier planifié qui ne joue rien
 * est une absence de couverture, SAUF s'il est listé ici avec sa raison. Vide : aucun fichier n'est ignoré en
 * entier aujourd'hui.
 */
export const INTENTIONAL_SKIP_FILES = Object.freeze({});
