/**
 * `/methodology`, section « Les ombres au sol » : la règle de `core/groundShadow` et ses sources. Aucun nombre n'est écrit ici, chacun est
 * lu dans le module qui l'applique. Module PUR.
 */
import {
  CLEAR_SKY_DIFFUSE,
  GROUND_REFLECTANCE,
  MARS_CLEAR_OPTICAL_DEPTH,
  MARS_SKY_DIFFUSE,
  MAX_SHADOW_ALTITUDE_KM,
} from '@/core/groundShadow';
import {
  type DocLocale,
  type DocText,
  docSection,
  formatExact,
} from './documentPage';

const SKY_SOURCE =
  'https://bigladdersoftware.com/epx/docs/9-0/engineering-reference/climate-calculations.html';
const GROUND_SOURCE =
  'https://bigladdersoftware.com/epx/docs/9-0/input-output-reference/group-location-climate-weather-file-access.html';
const MARS_SOURCE = 'https://ntrs.nasa.gov/citations/19910005804';

export function shadowSection(locale: DocLocale): string {
  const L = (text: DocText): string => text[locale];
  const percent = (share: number): string =>
    formatExact(Math.round(share * 100), locale);
  const km = formatExact(MAX_SHADOW_ALTITUDE_KM, locale);
  const earth = percent(CLEAR_SKY_DIFFUSE);
  const mars = percent(MARS_SKY_DIFFUSE);
  const ground = percent(GROUND_REFLECTANCE);
  const depth = formatExact(MARS_CLEAR_OPTICAL_DEPTH, locale);
  const link = (href: string, label: string): string =>
    `<a href="${href}">${label}</a>`;
  const ashrae = link(SKY_SOURCE, 'ASHRAE, EnergyPlus');
  const plus = link(GROUND_SOURCE, 'EnergyPlus');
  const nasa = link(MARS_SOURCE, 'Appelbaum, Flood 1990, NASA TM-103623');

  return docSection(
    'ground-shadows',
    L({
      en: 'Shadows on the ground',
      fr: 'Les ombres au sol',
      es: 'Las sombras en el suelo',
      'pt-BR': 'As sombras no solo',
    }),
    `<p>${L({
      en: `Below ${km} km of altitude, mountains and 3D buildings cast their shadow at the date and time of the scene. The shadow is computed from the measured relief and the building heights that are on screen, seen from the Sun: nothing is painted by hand. The satellite image keeps its own shadows, those of the moment it was taken, and Galaxy does not remove them. A device without a graphics card does not draw these shadows.`,
      fr: `Sous ${km} km d’altitude, les montagnes et les bâtiments 3D portent leur ombre à la date et à l’heure de la scène. L’ombre est calculée depuis le relief mesuré et les hauteurs des bâtiments affichés, vus du Soleil : rien n’est peint à la main. L’image satellite garde ses propres ombres, celles du moment de la prise de vue, et Galaxy ne les efface pas. Un appareil sans carte graphique ne dessine pas ces ombres.`,
      es: `Por debajo de ${km} km de altitud, las montañas y los edificios 3D proyectan su sombra en la fecha y la hora de la escena. La sombra se calcula a partir del relieve medido y de las alturas de los edificios en pantalla, vistos desde el Sol: nada se pinta a mano. La imagen de satélite conserva sus propias sombras, las del momento en que se tomó, y Galaxy no las borra. Un dispositivo sin tarjeta gráfica no dibuja estas sombras.`,
      'pt-BR': `Abaixo de ${km} km de altitude, as montanhas e os prédios em 3D projetam a sua sombra na data e na hora da cena. A sombra é calculada a partir do relevo medido e das alturas dos prédios na tela, vistos do Sol: nada é pintado à mão. A imagem de satélite mantém as suas próprias sombras, as do momento em que foi feita, e a Galaxy não as apaga. Um aparelho sem placa de vídeo não desenha essas sombras.`,
    })}</p><p>${L({
      en: `A shadow is not black where there is air. On the Earth, a clear sky sends ${earth} % of the direct sunlight, the mean of the twelve monthly values of the clear-sky model (${ashrae}), and the surrounding ground returns ${ground} % of what it receives (${plus}). On Mars, dust scatters more: ${mars} %, for a clear sky of optical depth ${depth} (${nasa}). The clouds of the day do not change these shares. A world without air has black shadows. Venus and Titan have none: their clouds and haze hide the Sun.`,
      fr: `Une ombre n’est pas noire là où il y a de l’air. Sur la Terre, un ciel clair envoie ${earth} % de la lumière directe du Soleil, moyenne des douze valeurs mensuelles du modèle de ciel clair (${ashrae}), et le sol alentour renvoie ${ground} % de ce qu’il reçoit (${plus}). Sur Mars, la poussière diffuse davantage : ${mars} %, pour un ciel clair d’épaisseur optique ${depth} (${nasa}). Les nuages du jour ne changent pas ces parts. Un monde sans air a des ombres noires. Vénus et Titan n’en ont pas : leurs nuages et leur brume cachent le Soleil.`,
      es: `Una sombra no es negra donde hay aire. En la Tierra, un cielo despejado envía el ${earth} % de la luz directa del Sol, media de los doce valores mensuales del modelo de cielo despejado (${ashrae}), y el suelo de alrededor devuelve el ${ground} % de lo que recibe (${plus}). En Marte, el polvo dispersa más: el ${mars} %, para un cielo despejado de espesor óptico ${depth} (${nasa}). Las nubes del día no cambian estas proporciones. Un mundo sin aire tiene sombras negras. Venus y Titán no tienen ninguna: sus nubes y su bruma ocultan el Sol.`,
      'pt-BR': `Uma sombra não é preta onde há ar. Na Terra, um céu limpo envia ${earth} % da luz direta do Sol, média dos doze valores mensais do modelo de céu limpo (${ashrae}), e o solo ao redor devolve ${ground} % do que recebe (${plus}). Em Marte, a poeira espalha mais: ${mars} %, para um céu limpo de espessura óptica ${depth} (${nasa}). As nuvens do dia não mudam essas parcelas. Um mundo sem ar tem sombras pretas. Vênus e Titã não têm nenhuma: as suas nuvens e a sua névoa escondem o Sol.`,
    })}</p><p>${L({
      en: `Near the ground and under a low Sun, the scene is also brightened, as an eye or a camera adapts. This is a display choice, not a measurement: at noon nothing changes.`,
      fr: `Près du sol et sous un Soleil bas, la scène est aussi éclaircie, comme un œil ou un appareil photo s’adapte. C’est un choix d’affichage, pas une mesure : en plein midi rien ne change.`,
      es: `Cerca del suelo y con el Sol bajo, la escena también se aclara, como se adapta un ojo o una cámara. Es una decisión de visualización, no una medición: a mediodía nada cambia.`,
      'pt-BR': `Perto do solo e com o Sol baixo, a cena também é clareada, como um olho ou uma câmera se adapta. É uma escolha de exibição, não uma medição: ao meio-dia nada muda.`,
    })}</p>`
  );
}
