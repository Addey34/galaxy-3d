import { defineRegistryTours } from './tourPlayerSupport';

/**
 * Chaque visite du registre se lance et se ferme : le quart n° 1, une visite sur quatre. Un fichier entier tient sur une seule machine de la
 * CI : en deux moitiés, chacune remplissait la sienne (29,8 min sur un processeur lent, run 53158489211).
 */
defineRegistryTours(1);
