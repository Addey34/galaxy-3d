import { defineRegistryTours } from './tourPlayerSupport';

/**
 * Chaque visite du registre se lance et se ferme : moitié des positions impaires (le fichier `tourPlayer.spec.ts`
 * portait les deux et pesait 24,5 min à lui seul, plus qu'un shard sain ; GAL-ICE-GIANTS-001, durcissement).
 */
defineRegistryTours(1);
