/**
 * L'ÉLISION FRANÇAISE dans un gabarit rempli : « Survol de {body} » donnait « Survol de Uranus »,
 * « Mise en orbite de ExoMars » (2026-12-24, quatre pages déjà en ligne avant Europa Clipper et
 * Eurybate). La règle ne vise que « de » et « que » devant un mot qui commence par une VOYELLE
 * MAJUSCULE, donc un nom propre inséré : le reste du texte est écrit à la main, déjà élidé. Un H
 * n'est pas une voyelle ici : « de Hayabusa2 », « de Hera » restent. Sauf quatre noms que les textes écrivent déjà « d'Hauméa »,
 * « d'Hector », « d'Hygie » et « d'Hypérion ».
 *
 * Pas d'assertion arrière (`(?<!…)`) : Safari ne la lit que depuis la version 16.4.
 */
const BEFORE_VOWEL =
  /(^|[^\p{L}])([Dd]|[Qq]u)e (?=[AÀÂEÉÈÊIÎOÔU][\p{L}’]|H(?:auméa|ector|ygie|ypérion))/gu;

export const elideFrench = (text: string): string =>
  text.replace(BEFORE_VOWEL, '$1$2’');
