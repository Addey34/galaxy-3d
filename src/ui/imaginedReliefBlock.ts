/**
 * COULEUR MESURÉE OU RELIEF IMAGINÉ (2026-12-26), au choix du visiteur, sur la fiche d'un monde sans carte dont Galaxy a une image
 * de graphiste, ou générée par ses soins (`CelestialBodyConfig.imaginedRelief`). La mesure est montrée d'office ; le relief imaginé
 * se demande, porte le badge « surface fictive », et le bloc dit ce qui est inventé et ce qui est mesuré : la couleur et la clarté
 * des premiers (`MEASURED_TINT_BODIES`), la seule clarté des autres.
 *
 * Le choix vaut pour tous ces mondes jusqu'à ce que le visiteur en change ou quitte la page : comme tout contenu de scène, il
 * n'est pas mémorisé. Fiche quittée, le monde reprend sa teinte mesurée : la scène reste celle que la fiche décrit.
 */
import './surfaceEditionsBlock.css';

import { ImaginedRelief } from '@/components/celestial/imaginedRelief';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { perCatalogue } from '@/config/worldsOnDemand';
import { MEASURED_TINT_BODIES } from '@/config/colorNature';
import { onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import { getAnnouncer } from './announcer';
import type { BodyInfoPanel } from './bodyInfo';

const CHOICES = ['measured', 'imagined'] as const;
type Choice = (typeof CHOICES)[number];

export function setupImaginedReliefBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const panel = document.getElementById('body-info');
  const note = panel?.querySelector<HTMLElement>('.bi-surface-note');
  const facts = panel?.querySelector<HTMLElement>('.bi-position');
  const badge = panel?.querySelector<HTMLElement>('.bi-fictional-badge');
  if (!note || !facts || !badge) return;

  const worlds = perCatalogue(
    () =>
      new Set(
        [...flattenBodies(CELESTIAL_CONFIG)]
          .filter(([, config]) => config.imaginedRelief)
          .map(([name]) => name)
      )
  );
  const relief = new ImaginedRelief();
  let choice: Choice = 'measured';
  let shown: string | null = null;

  const box = document.createElement('section');
  box.className = 'bi-editions';
  box.id = 'imagined-relief';
  box.hidden = true;
  const title = document.createElement('h3');
  title.className = 'bi-editions-title';
  title.id = 'imagined-relief-title';
  const group = document.createElement('div');
  group.className = 'bi-editions-group';
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-labelledby', title.id);
  const options = CHOICES.map((id) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'bi-editions-option';
    b.setAttribute('role', 'radio');
    b.dataset['relief'] = id;
    b.addEventListener('click', () => void choose(id));
    return b;
  });
  group.append(...options);
  const status = document.createElement('p');
  status.className = 'bi-editions-status';
  status.hidden = true;
  const about = document.createElement('p');
  about.className = 'bi-editions-info';
  box.append(title, group, status, about);
  // Sous les chiffres, avant la position : le choix se voit sans défiler.
  facts.before(box);

  /** Une couleur mesurée, ou la seule clarté : ce que le monde affiché permet de dire. */
  const tinted = (): boolean =>
    shown !== null && MEASURED_TINT_BODIES.has(shown);
  const explain = (): string => t(tinted() ? 'im.note' : 'im.note.generated');

  /** Le choix coché, le badge et la note, alignés sur ce que la SCÈNE montre. */
  const sync = (): void => {
    if (!shown) return;
    const imagined = relief.body === shown;
    for (const b of options) {
      const on = b.dataset['relief'] === choice;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    // La fiche réécrit sa note et son badge quand elle se redessine (langue, unités) : une écriture seulement si ça diffère.
    // Sa note dit « teinte unie » : elle se tait devant le relief, que le bloc décrit.
    if (note.hidden !== imagined) note.hidden = imagined;
    if (badge.hidden === imagined) badge.hidden = !imagined;
    if (imagined && badge.textContent !== t('bi.fictional')) {
      badge.textContent = t('bi.fictional');
      badge.title = explain();
    }
    about.hidden = !imagined;
    box.dataset['shown'] = imagined ? 'imagined' : 'measured';
  };

  const apply = async (body: string): Promise<boolean> => {
    if (choice === 'measured') {
      relief.clear();
      status.hidden = true;
      sync();
      return true;
    }
    const surface = api.sceneSystem.getBody(body)?.plainSurface();
    status.hidden = false;
    status.textContent = t('im.loading');
    sync();
    const ok = surface ? await relief.show(body, surface) : false;
    // Le visiteur a changé d'avis, ou de monde, pendant le chargement.
    if (shown !== body || choice !== 'imagined') return false;
    status.hidden = ok;
    if (!ok) {
      choice = 'measured';
      status.textContent = t('im.unavailable');
    }
    sync();
    return ok;
  };

  const choose = async (next: Choice): Promise<void> => {
    if (!shown || next === choice) return;
    choice = next;
    if (await apply(shown))
      getAnnouncer().announce(
        t(
          next === 'measured' && !tinted()
            ? 'im.announce.brightness'
            : `im.announce.${next}`
        )
      );
  };

  group.addEventListener('keydown', (event) => {
    if (!/^Arrow(Left|Right|Up|Down)$/.test(event.key)) return;
    event.preventDefault();
    const other = options.find((b) => b.dataset['relief'] !== choice)!;
    other.focus();
    void choose(other.dataset['relief'] as Choice);
  });

  const label = (): void => {
    title.textContent = t('im.title');
    options[0]!.textContent = t(tinted() ? 'im.measured' : 'im.brightness');
    options[1]!.textContent = t('im.imagined');
    about.textContent = `${explain()} ${t(tinted() ? 'im.credit' : 'im.credit.generated')}`;
  };

  const render = (current: string | null): void => {
    relief.clear();
    shown = current && worlds().has(current) ? current : null;
    box.hidden = !shown;
    if (!shown) return;
    label();
    void apply(shown);
  };

  let seen: string | null = null;
  let last = 0;
  api.animationSystem.onFrame(() => {
    const at = performance.now();
    if (at - last < 500) return;
    last = at;
    const current = bodyInfo.currentBody();
    if (current !== seen) {
      seen = current;
      render(current);
    } else sync();
  });
  onLocaleChange(() => {
    label();
    sync();
  });
}
