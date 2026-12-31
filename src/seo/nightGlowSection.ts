/**
 * `/methodology`, section « Les villes la nuit » : ce qui éclaire le sol quand le Soleil est couché (`core/nightGlow`). Les altitudes du
 * relais et l'image employée sont lues là où elles s'appliquent. Module PUR.
 */
import { SURFACE_VARIANTS } from '@/config/surfaceTilesets';
import { GLOW_RELAY_KM } from '@/core/nightGlow';
import { escapeHtml } from './bodyLandingPage';
import {
  type DocLocale,
  type DocText,
  docSection,
  formatQuantity,
} from './documentPage';

export function nightGlowSection(locale: DocLocale): string {
  const L = (text: DocText): string => text[locale];
  const night = SURFACE_VARIANTS.get('earth')?.get('night-lights')?.[0];
  if (!night) throw new Error('aucune carte des nuits de la Terre');
  const title = `<em>${escapeHtml(night.title)}</em>`;
  const low = formatQuantity(GLOW_RELAY_KM.low, locale);
  const high = formatQuantity(GLOW_RELAY_KM.high, locale);

  return docSection(
    'night-glow',
    L({
      en: 'Cities at night',
      fr: 'Les villes la nuit',
      es: 'Las ciudades de noche',
      'pt-BR': 'As cidades à noite',
    }),
    `<p>${L({
      en: `After sunset, the ground and the 3D buildings are lit by the light that cities gave off in a satellite image of the night: ${title}. Each surface returns its own colour under that light. Between ${high} and ${low} km of altitude, this lighting takes over from the image of city lights seen from orbit.`,
      fr: `Après le coucher du Soleil, le sol et les bâtiments 3D sont éclairés par la lumière que les villes émettaient sur une image de la nuit prise par satellite : ${title}. Chaque surface renvoie sa propre couleur sous cette lumière. Entre ${high} et ${low} km d’altitude, cet éclairage prend le relais de l’image des lumières vues de l’orbite.`,
      es: `Tras la puesta del Sol, el suelo y los edificios 3D se iluminan con la luz que las ciudades emitían en una imagen nocturna de satélite: ${title}. Cada superficie devuelve su propio color bajo esa luz. Entre ${high} y ${low} km de altitud, esta iluminación toma el relevo de la imagen de las luces vistas desde la órbita.`,
      'pt-BR': `Depois do pôr do Sol, o solo e os prédios em 3D são iluminados pela luz que as cidades emitiam em uma imagem noturna de satélite: ${title}. Cada superfície devolve a sua própria cor sob essa luz. Entre ${high} e ${low} km de altitude, essa iluminação substitui a imagem das luzes vistas da órbita.`,
    })}</p><p>${L({
      en: `What is measured is where the light is, not how strong it is: the published image is a picture, not a table of brightness. The strength of the glow, and the fact that the street lights the foot of the walls more than the roofs, are display choices. No street lamp and no window is drawn, because no source gives them. The image is the same whatever the date of the scene: a city shown a century ago keeps the lights of the satellite image.`,
      fr: `Ce qui est mesuré, c’est l’endroit de la lumière, pas sa force : l’image publiée est une photo, pas un tableau de luminosités. La force de la lueur, et le fait que la rue éclaire davantage le pied des murs que les toits, sont des choix d’affichage. Aucun lampadaire ni aucune fenêtre n’est dessiné, parce qu’aucune source ne les donne. L’image est la même quelle que soit la date de la scène : une ville montrée il y a un siècle garde les lumières de l’image satellite.`,
      es: `Lo que está medido es el lugar de la luz, no su fuerza: la imagen publicada es una foto, no una tabla de brillos. La fuerza del resplandor, y el hecho de que la calle ilumine más el pie de los muros que los tejados, son decisiones de visualización. No se dibuja ninguna farola ni ninguna ventana, porque ninguna fuente las da. La imagen es la misma sea cual sea la fecha de la escena: una ciudad mostrada hace un siglo conserva las luces de la imagen de satélite.`,
      'pt-BR': `O que está medido é o lugar da luz, não a sua força: a imagem publicada é uma foto, não uma tabela de brilhos. A força do brilho, e o fato de a rua iluminar mais o pé das paredes do que os telhados, são escolhas de exibição. Nenhum poste e nenhuma janela são desenhados, porque nenhuma fonte os fornece. A imagem é a mesma qualquer que seja a data da cena: uma cidade mostrada um século atrás mantém as luzes da imagem de satélite.`,
    })}</p>`
  );
}
