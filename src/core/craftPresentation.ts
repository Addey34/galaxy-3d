/**
 * LA PRÉSENTATION DES MODÈLES D'ENGINS SOUS LA SEULE LUMIÈRE DU SOLEIL (GAL-SPACECRAFT-TARGET-EXCELLENCE-001).
 *
 * Maths pures, sans three : ce qu'on décide ici est un nombre, mesuré, et gardé par un test.
 *
 * LE CONSTAT. Les fichiers de la NASA décrivent des matériaux PBR : une feuille d'or ou d'argent y est un MÉTAL
 * (`metalness` 1). Un métal n'a pas de couleur diffuse : il ne montre que ce qu'il reflète. L'inspection 3D lui
 * donne un environnement de studio (`RoomEnvironment`), donc l'or y est de l'or. La scène astronomique n'a pas
 * d'environnement (le ciel est noir, une seule lumière ponctuelle, le Soleil) : un métal y est presque NOIR, sauf
 * au creux étroit où il renvoie le disque du Soleil. Mesuré dans un navigateur réel (GPU matériel, lumière du
 * Soleil telle que `config/engine.ts` la pose, luminance moyenne des pixels du modèle, moyenne de quatre vues
 * éclairées) : New Horizons 0,206 avec ses feuilles d'or à `metalness` 1, 0,460 avec le plafond ci-dessous.
 *
 * LA CORRECTION. Sous le Soleil seul, la `metalness` d'un matériau est plafonnée à `SUN_ONLY_METALNESS_CAP`. Ce
 * n'est PAS de la physique : un vrai film métallisé (Kapton doré) reflète aussi la Terre, la planète visitée et les
 * autres faces de l'engin, que la scène ne calcule pas. C'est une aide à la lecture, du même ordre que l'éclairage de
 * lecture (`CraftPresenceController`) et elle est nommée comme telle. L'inspection, qui a son environnement, rend
 * les valeurs d'origine du fichier (`restorePhysicalMaterials`, `components/craft/craftLoader`).
 *
 * LE CHOIX DU NOMBRE. Balayage mesuré de la luminance moyenne sous le Soleil seul (même banc), plafond ->
 * New Horizons / ExoMars TGO / Parker : aucun plafond 0,206 / 0,085 / 0,342 ; 0,60 -> 0,394 / 0,109 / 0,351 ;
 * 0,45 -> 0,437 / 0,114 / 0,352 ; 0,35 -> 0,460 / 0,118 / 0,353 ; 0,25 -> 0,480 / 0,122 / 0,354 ; 0 -> 0,521 /
 * 0,130 / 0,356. Au-delà de 0,35 le gain devient petit pour une perte nette de ce qui distingue un métal (la tache
 * brillante) d'un plastique : 0,35 garde un tiers de métal. Les modèles dont les matériaux n'ont aucun métal
 * (ISS, JWST, Juno, Voyager, Hubble, Terra, Aqua, OSIRIS-REx) ne changent pas d'un octet.
 */

/** Plafond de `metalness` d'un matériau d'engin posé dans la scène astronomique (lumière du Soleil seule). */
export const SUN_ONLY_METALNESS_CAP = 0.35;

/** La `metalness` à utiliser sous le Soleil seul pour un matériau qui en déclare `declared` (jamais augmentée). */
export function sunOnlyMetalness(declared: number): number {
  if (!Number.isFinite(declared)) return 0;
  return Math.min(Math.max(declared, 0), SUN_ONLY_METALNESS_CAP);
}
