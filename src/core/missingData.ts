/**
 * L'ABSENCE N'EST PAS DU NOIR (2026-12-23). Pur.
 *
 * Une image satellite quotidienne écrit l'absence de mesure en NOIR : là où le satellite n'est pas encore
 * passé, dans une orbite perdue, dans la nuit polaire. Le sol peint tel quel montre alors un trou noir au bord
 * en escalier, alors que le globe a une texture dessous. Le fragment est donc abandonné, et le globe paraît :
 * rien n'est inventé dans l'image du jour, elle s'arrête où elle s'arrête.
 *
 * Mesuré sur VIIRS NOAA-21 (toute la Terre au niveau 4, le 2026-12-21, et 90 tuiles des niveaux 7 et 8 le
 * 2026-11-20) : l'absence, zone connexe d'au moins 64 pixels à 0 ou 1 sur 255, couvre 22 % des pixels en
 * décembre ; en dehors d'elle, 0,02 % seulement des pixels passent sous {@link MISSING_BLACK_SRGB}. Le seuil
 * est au-dessus de 1 à cause du JPEG, dont les blocs débordent de quelques niveaux au bord d'une fauchée.
 */

/** Plus grand canal (sRGB, 0 à 255) en dessous duquel un pixel est une absence. */
export const MISSING_BLACK_SRGB = 8;

/** Le même seuil dans la radiance LINÉAIRE que lit le shader (branche linéaire du décodage sRGB). */
export const MISSING_BLACK_LINEAR = MISSING_BLACK_SRGB / 255 / 12.92;

/** Seuil d'un jeu dont le noir est une couleur comme une autre : aucun pixel n'est en dessous. */
export const NOTHING_MISSING = -1;

export const MISSING_DATA_PARS_GLSL = `
	uniform float uMissingBlack;`;

/**
 * Juste après `map_fragment` : la couleur PUBLIÉE du pixel, avant toute retouche (le recalage de l'océan
 * teinterait l'absence en eau). `discard` et non l'opacité : un carreau au repos est opaque, son alpha est ignoré.
 */
export const MISSING_DATA_GLSL = `
	#ifdef USE_MAP
		if ( max( sampledDiffuseColor.r, max( sampledDiffuseColor.g, sampledDiffuseColor.b ) ) <= uMissingBlack ) discard;
	#endif`;
