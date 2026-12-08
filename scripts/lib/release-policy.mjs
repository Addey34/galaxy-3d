/**
 * LA POLITIQUE DE BLOCAGE PAR L'ENVELOPPE : PROPOSÉE, PAS APPROUVÉE (GAL-RELEASE-RELIABILITY-001, correction CTO AC4).
 *
 * Ce qui est ACQUIS (décision existante) : alerte à 24 min, garde-fou de 30 min qui rend l'étape rouge, donc la
 * publication refusée. Ce qui est PROPOSÉ ici, et attend la validation du propriétaire avant toute activation sur
 * `main` : refuser aussi la publication quand un shard VERT dépasse `PROPOSED_BLOCK_MINUTES` (27 min). Une réserve
 * ponctuelle entre 24 et 27 min acceptée pour UNE campagne (24,5 min, 2026-12-08) n'est PAS une autorisation
 * permanente : la porte l'affiche en alerte à chaque fois.
 *
 * Pour retirer la proposition sans toucher à la porte : `PROPOSED_BLOCK_ENABLED = false` (l'alerte à 24 min et le
 * garde-fou de 30 min restent).
 */
export const PROPOSED_BLOCK_MINUTES = 27;
export const PROPOSED_BLOCK_ENABLED = true;
export const PROPOSED_POLICY_STATUS =
  'politique PROPOSÉE, en attente du GO du propriétaire';

/**
 * Fichiers dont TOUS les tests sont volontairement ignorés (`test.skip`) : un fichier planifié qui ne joue rien
 * est une absence de couverture, SAUF s'il est listé ici avec sa raison. Vide : aucun fichier n'est ignoré en
 * entier aujourd'hui.
 */
export const INTENTIONAL_SKIP_FILES = Object.freeze({});
