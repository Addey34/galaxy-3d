/**
 * LE BLOC « LABORATOIRE » DE LA FICHE (GAL-SCIENCE-LAB-001). Dans le morceau des blocs de fiche : il n'agit pas
 * avant qu'une fiche existe.
 *
 * Il offre l'entrée du laboratoire depuis le corps montré, avec ce corps déjà dans la comparaison. Le choix de
 * l'expérience suit les FAITS du catalogue, jamais le nom : la gravité si masse et rayon sont publiés, les
 * échelles si seul le rayon l'est, et rien d'autre que la raison dite sinon. Les objets d'instrument (sondes,
 * interstellaires) et le fond d'étoiles n'ont pas ce bloc. Une fiche de la résonance de Laplace offre aussi
 * l'expérience orbitale. Le bouton passe par la commande que la racine prête (`ObservationActions.openLab`).
 */
import './labBlock.css';
import { hasAtmosphereProfile } from '@/config/atmosphereProfiles';
import { labFact } from '@/core/labFacts';
import { isGravityEligible } from '@/core/labGravityModel';
import { LAPLACE_SYSTEM } from '@/core/labOrbitModel';
import { onLocaleChange, t } from '@/i18n';
import { allBodies } from '@/config/catalog';
import { perCatalogue } from '@/config/worldsOnDemand';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import type { PublicAPI } from '@/SolarSystemApp';
import type { BodyInfoPanel } from './bodyInfo';
import { shieldView } from '@/core/frontierView';
import type { TransitPlanet } from '@/config/sunTransits';
import type { ObservationActions } from './observationAccess';

const KINDS = perCatalogue(
  () =>
    new Map(
      allBodies(CELESTIAL_CONFIG).map(({ name, config }) => [name, config])
    )
);

/** De la fiche d'un monde à la planète qui passe devant le Soleil. */
const CROSSING: Readonly<Record<string, TransitPlanet>> = {
  sun: 'venus',
  venus: 'venus',
  mercury: 'mercury',
  mars: 'earth',
};

export function setupLabBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel,
  observation: ObservationActions
): void {
  const panel = document.getElementById('body-info');
  const anchor = panel?.querySelector('.bi-instruments');
  if (!panel || !anchor) return;
  const box = document.createElement('div');
  box.className = 'bi-lab';
  box.hidden = true;
  const buttons = document.createElement('div');
  buttons.className = 'bi-lab-buttons';
  const compare = document.createElement('button');
  compare.type = 'button';
  compare.className = 'bi-lab-button';
  compare.id = 'lab-compare';
  const orbit = document.createElement('button');
  orbit.type = 'button';
  orbit.className = 'bi-lab-button';
  orbit.id = 'lab-orbit';
  // Le profil atmosphérique mesuré (Galileo, Huygens) : le bouton n'existe que pour un monde dont l'index livre un profil.
  const atmosphere = document.createElement('button');
  atmosphere.type = 'button';
  atmosphere.className = 'bi-lab-button';
  atmosphere.id = 'lab-atmosphere';
  atmosphere.hidden = true;
  // Le bouclier magnétique (lot 40) : les six planètes qui en ont un à elles.
  const shield = document.createElement('button');
  shield.type = 'button';
  shield.className = 'bi-lab-button';
  shield.id = 'see-shield';
  // Les passages devant le Soleil (lot 65) : sur la fiche du Soleil et des mondes qui passent devant lui, ou d'où on les voit.
  const transits = document.createElement('button');
  transits.type = 'button';
  transits.className = 'bi-lab-button';
  transits.id = 'lab-transits';
  const note = document.createElement('p');
  note.className = 'bi-lab-note';
  buttons.append(compare, orbit, atmosphere, shield, transits);
  box.append(buttons, note);
  anchor.before(box);

  let shown: string | null = null;
  const render = (current: string | null): void => {
    shown = current;
    const cfg = current ? KINDS().get(current) : undefined;
    if (
      !current ||
      !cfg ||
      cfg.kind === 'spacecraft' ||
      cfg.kind === 'interstellar' ||
      cfg.kind === 'skybox'
    ) {
      box.hidden = true;
      return;
    }
    const gravity = isGravityEligible(cfg);
    const scale = labFact(cfg, 'radiusKm').ok;
    const inLaplace = (LAPLACE_SYSTEM as readonly string[]).includes(current);
    compare.hidden = !(gravity || scale);
    compare.textContent = t('lab.card.button');
    orbit.hidden = !inLaplace;
    orbit.textContent = t('lab.exp.orbit');
    shield.hidden = !shieldView(current);
    shield.textContent = t('shield.button');
    note.textContent =
      gravity || scale ? t('lab.card.note') : t('lab.card.unavailable');
    transits.hidden = !(current in CROSSING);
    transits.textContent = t('lab.card.transits');
    compare.dataset['experiment'] = gravity ? 'gravity' : 'scale';
    box.hidden = false;
    atmosphere.hidden = true;
    atmosphere.textContent = t('lab.card.atmosphere');
    void hasAtmosphereProfile(current).then((has) => {
      // Une réponse tardive d'un autre corps ne montre pas le bouton sur celui-ci.
      if (shown === current) atmosphere.hidden = !has;
    });
  };
  compare.addEventListener('click', () => {
    if (!shown) return;
    observation.openLab({
      experiment:
        compare.dataset['experiment'] === 'scale' ? 'scale' : 'gravity',
      body: shown,
    });
  });
  transits.addEventListener('click', () => {
    const planet = shown && CROSSING[shown];
    if (planet)
      observation.openLab({ experiment: 'transit', transits: planet });
  });
  orbit.addEventListener('click', () =>
    observation.openLab({ experiment: 'orbit' })
  );
  shield.addEventListener('click', () => {
    const view = shown && shieldView(shown);
    if (view) observation.showFrontier(view);
  });
  atmosphere.addEventListener('click', () => {
    if (shown) observation.openLab({ experiment: 'atmosphere', body: shown });
  });

  let last = 0;
  api.animationSystem.onFrame(() => {
    const at = performance.now();
    if (at - last < 500) return;
    last = at;
    const current = bodyInfo.currentBody();
    if (current !== shown) render(current);
  });
  onLocaleChange(() => render(shown));
}
