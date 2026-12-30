/**
 * Palette de corps (#body-palette) — recherche + liste groupée, ouverte depuis le dock.
 *
 * Remplace l'ancienne barre horizontale défilable. Chaque entrée EST le bouton
 * `#orbit-{name}` historique (mêmes id/classe/état `.is-active`), simplement rangé dans une
 * palette au lieu d'une barre : la commande de navigation partagée (`PlanetNavigation.selectBody`)
 * et le contrat des tests restent inchangés. Les entrées sont générées depuis le catalogue —
 * ajouter un corps n'exige aucune édition HTML.
 */
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { forEachBody } from '@/config/catalog';
import {
  lateWorldsModule,
  onWorldsJoined,
  worldReady,
} from '@/config/worldsOnDemand';
import { NAVIGABLE_BODIES, NAVIGABLE_TARGETS } from '@/config/navigable';
import type { BodyKind, CelestialConfig } from '@/types';
import { bodyDisplayName } from '@/i18n/bodyText';
import { onLocaleChange, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { bodyAccentColor, hexToRgbTriplet, onAccentChange } from './bodyAccent';
import type { OverlayCoordinator } from './overlayCoordinator';
import {
  groupTitle,
  groupWorlds,
  type ListedGroup,
  type ListedWorld,
} from './bodyGroups';
import { getAnnouncer } from './announcer';
import type { SearchHit } from '@/core/search';
import { fold } from '@/core/textFold';
import type { SearchContext } from './paletteSearch';

const BODY_CONFIGS = NAVIGABLE_BODIES;

interface PaletteEntry extends ListedWorld {
  label: string;
  /** La couleur de l'index, pour un monde qui n'est pas encore au catalogue. */
  color?: number;
  button: HTMLButtonElement;
}

/** À partir d'ici, les mondes d'un groupe qui ne sont pas encore chargés se replient sous « Afficher N de plus ». */
const FOLD_FROM = 10;

/** Au-delà, le compte affiché est annoncé sans attendre les résultats typés. */
const PROVISIONAL_COUNT_MS = 800;

export interface BodyPalette {
  /** Reflète la sélection courante (état actif + libellé du déclencheur). */
  setActive(name: string | null): void;
  /** Un monde demandé qui n'est pas encore dans la scène : le déclencheur le nomme tout de suite. */
  setPending(name: string): void;
  /**
   * Entrées que l'on ne peut PAS cibler à la date courante : une sonde hors de la couverture
   * de son fichier Horizons (avant son lancement, au-delà de sa solution de trajectoire), un
   * objet interstellaire hors de sa fenêtre. Elles restent listées et cherchables — leur
   * absence est une information sur la DATE, pas sur l'objet — mais ne se sélectionnent pas :
   * il n'y a aucune position à aller voir, et suivre la dernière connue serait un mensonge.
   */
  setUnavailable(names: ReadonlySet<string>): void;
  /**
   * Les commandes dont la recherche typée a besoin pour AGIR (lot 47) : elles n'existent qu'après
   * la palette (mode, permalien), d'où ce branchement tardif. Sans lui, seuls les corps se
   * cherchent.
   */
  setSearchContext(context: SearchContext): void;
  close(): void;
  /** Lance `run` quand la palette est fermée : tout de suite si elle l'est, sinon à sa fermeture (la dernière demande seule compte). */
  whenClosed(run: () => void): void;
}

/** Une ligne qu'on atteint aux flèches : un corps ou un résultat typé. */
interface NavItem {
  button: HTMLButtonElement;
  activate(): void;
}

/** Un monde se trouve comme on le tape sur un clavier sans accents : « eris », « haumea », « hiiaka », « steins ». */
export const matchesQuery = (label: string, query: string): boolean =>
  fold(label).includes(fold(query));

/**
 * Noms des corps du catalogue qui méritent une entrée de palette : TOUS, sauf le fond étoilé
 * qui n'est pas un corps.
 *
 * Il y avait ici une seconde exclusion — les petits corps sans texture de surface — au motif
 * qu'ils seraient « naviguables uniquement par leurs labels Explo ». Elle était fausse sur les
 * deux plans. Ces six corps (Psyché, Bennu, Éros, Itokawa, Ryugu, Ida) ont un `CelestialObject`,
 * une ligne d'orbite, une ligne dans le tableau Réglages, une fiche d'info et une page
 * d'atterrissage ; cinq d'entre eux ont même un MODÈLE DE FORME 3D, pas une sphère de repli.
 * Ils étaient donc déjà cliquables en 3D et déjà réglables — mais introuvables à la recherche,
 * seule surface où le catalogue n'était pas la source unique. Un corps du catalogue se cherche.
 *
 * Exporté et pur pour que le test confronte la liste au catalogue plutôt qu'au DOM.
 */
export function paletteBodyNames(
  config: CelestialConfig = CELESTIAL_CONFIG
): string[] {
  const names: string[] = [];
  forEachBody(config, ({ name, config: cfg }) => {
    if (cfg.kind !== 'skybox') names.push(name);
  });
  // Sondes et objets interstellaires, dans l'ordre de leurs registres.
  names.push(...NAVIGABLE_TARGETS.keys());
  return names;
}

/** Le parent de chaque lune, lu dans l'imbrication du catalogue. */
function paletteWorlds(): ListedWorld[] {
  const parents = new Map<string, string | null>();
  forEachBody(CELESTIAL_CONFIG, ({ name, parentName }) =>
    parents.set(name, parentName)
  );
  return paletteBodyNames().map((name) => ({
    name,
    kind: BODY_CONFIGS.get(name)!.kind,
    parent: parents.get(name) ?? null,
  }));
}

function accentOf({ name, kind, color }: Omit<PaletteEntry, 'button'>): string {
  const cfg = BODY_CONFIGS.get(name) ?? { kind, orbitalColor: color ?? 0 };
  return hexToRgbTriplet(bodyAccentColor(cfg, name));
}

/** Une entrée de la palette, avec son bouton `#orbit-{nom}`. */
function createEntry(world: ListedWorld & { color?: number }): PaletteEntry {
  const button = document.createElement('button');
  button.id = `orbit-${world.name}`;
  button.type = 'button';
  button.className = 'palette-item';
  button.setAttribute('role', 'option');
  button.setAttribute('aria-selected', 'false');
  const entry = { ...world, label: bodyDisplayName(world.name), button };
  button.style.setProperty('--body-rgb', accentOf(entry));
  fillButton(entry);
  return entry;
}

function kindTag(kind: BodyKind): string {
  if (kind === 'moon') return t('nav.kind.moon');
  if (kind === 'dwarf') return t('nav.kind.dwarf');
  if (kind === 'spacecraft') return t('nav.kind.spacecraft');
  if (kind === 'interstellar') return t('nav.kind.interstellar');
  return '';
}

/** Remplit le bouton (point coloré + nom + éventuel tag catégorie). */
function fillButton(entry: PaletteEntry): void {
  entry.button.replaceChildren();
  const dot = document.createElement('span');
  dot.className = 'palette-item-dot';
  dot.setAttribute('aria-hidden', 'true');
  const name = document.createElement('span');
  name.className = 'palette-item-name';
  name.textContent = entry.label;
  entry.button.append(dot, name);
  const tag = kindTag(entry.kind);
  if (tag) {
    const kindEl = document.createElement('span');
    kindEl.className = 'palette-item-kind';
    kindEl.textContent = tag;
    entry.button.append(kindEl);
  }
  // Pas d'`aria-label` : le nom accessible est le texte VISIBLE (nom puis type), comme l'exige WCAG 2.5.3.
  entry.button.removeAttribute('aria-label');
}

export function setupBodyPalette(
  onSelect: (name: string) => void,
  coordinator?: OverlayCoordinator,
  /**
   * Le visiteur s'intéresse à ce corps (survol, focus, flèches) ou ouvre la palette (`null`) : de quoi
   * préparer son arrivée avant le clic (GAL-ENGINE-HEADROOM-001), sans rien sélectionner.
   */
  onHint?: (name: string | null) => void
): BodyPalette {
  const panel = document.getElementById('body-palette');
  const trigger = document.getElementById(
    'body-search-trigger'
  ) as HTMLButtonElement | null;
  const input = document.getElementById(
    'palette-input'
  ) as HTMLInputElement | null;
  const results = document.getElementById('palette-results');
  const overviewBtn = document.getElementById(
    'orbit-overview'
  ) as HTMLButtonElement | null;
  const currentLabel = trigger?.querySelector<HTMLElement>(
    '[data-body-current]'
  );

  if (!panel || !trigger || !input || !results) {
    return {
      setActive: () => {},
      setPending: () => {},
      setUnavailable: () => {},
      setSearchContext: () => {},
      close: () => {},
      whenClosed: (run) => run(),
    };
  }

  const entries: PaletteEntry[] = [];
  const byName = new Map<string, PaletteEntry>();
  let open = false;
  let onceClosed: (() => void) | null = null;
  let highlighted = -1;

  // Titres de groupe et boutons `#orbit-{name}` vivent en permanence dans le DOM (contrat des
  // tests + état actif observable). Le filtre de recherche ne fait que basculer leur visibilité ;
  // la structure ne change que lorsque des mondes s'ajoutent.
  interface PaletteGroup extends ListedGroup<PaletteEntry> {
    readonly title: HTMLElement;
    readonly more: HTMLButtonElement;
  }
  let groups: PaletteGroup[] = [];
  const unfolded = new Set<string>();
  const bodiesEl = document.createElement('div');
  bodiesEl.className = 'palette-bodies';
  const emptyEl = document.createElement('p');
  emptyEl.className = 'palette-empty';
  emptyEl.hidden = true;

  const addWorlds = (
    worlds: readonly (ListedWorld & { color?: number })[]
  ): void => {
    for (const world of worlds) {
      if (byName.has(world.name)) continue;
      const entry = createEntry(world);
      entries.push(entry);
      byName.set(world.name, entry);
    }
    groups = groupWorlds(entries).map((group) => {
      const title = document.createElement('div');
      title.className = 'palette-group-title';
      title.dataset['group'] = group.id;
      title.textContent = groupTitle(group);
      const more = document.createElement('button');
      more.type = 'button';
      more.id = `palette-more-${group.id}`;
      more.className = 'palette-item palette-more';
      more.setAttribute('role', 'option');
      more.setAttribute('aria-selected', 'false');
      more.hidden = true;
      return { ...group, title, more };
    });
    bodiesEl.replaceChildren(
      ...groups.flatMap(({ title, rows, more }) => [
        title,
        ...rows.map(({ button }) => button),
        more,
      ])
    );
  };
  addWorlds(paletteWorlds());
  results.append(bodiesEl);

  /** Les mondes que le démarrage n'a pas chargés, à la première ouverture : la liste les nomme, les choisir les fait venir. */
  let lateAsked = false;
  const listLateWorlds = (): void => {
    if (lateAsked) return;
    lateAsked = true;
    void lateWorldsModule().then(
      ({ lateWorldRows }) => {
        const rows = lateWorldRows();
        if (rows.length === 0) return;
        addWorlds(
          rows.map(({ id, kind, parent, color }) => ({
            name: id,
            kind,
            parent,
            color: Number(color),
          }))
        );
        render(input.value);
      },
      () => {
        lateAsked = false; // le lien a lâché : la prochaine ouverture réessaie
      }
    );
  };
  // Un monde arrivé sans passer par cette liste (visite, lien) y prend sa place.
  onWorldsJoined(() => {
    addWorlds(paletteWorlds());
    if (open) render(input.value);
  });

  // Les résultats typés (lieux, missions, instruments, survols), sous les corps, reconstruits à
  // chaque requête : leur nombre et leur contenu changent, à la différence des corps.
  const typedEl = document.createElement('div');
  typedEl.className = 'palette-typed';
  results.append(typedEl, emptyEl);

  let bodyItems: NavItem[] = [];
  let matching = 0;
  let typedItems: NavItem[] = [];
  let searchContext: SearchContext | null = null;
  /** Numéro de la dernière requête : une réponse plus ancienne arrivée après est ignorée. */
  let typedSeq = 0;
  /**
   * LE COMPTE ANNONCÉ, BORNÉ DANS LE TEMPS. Les résultats typés attendent leur morceau et leur
   * index à la première frappe : attendre pour annoncer un compte exact a fait passer la garde
   * NVDA du lot 19 au réessai sur un coureur lent (CI du 2026-10-12), et un morceau qui ne se
   * charge pas (hors ligne) n'annonçait plus RIEN. Le compte part donc au plus tard après
   * `PROVISIONAL_COUNT_MS` ; s'ils arrivent après, un second compte ne suit que s'il diffère.
   */
  let countTimer: number | undefined;
  let announcedCount: number | null = null;
  let countDue = false;

  const navItems = (): NavItem[] => [...bodyItems, ...typedItems];

  /** `keep` : la ligne surlignée le reste (« Afficher N de plus » laisse la place au premier monde montré). */
  const render = (query: string, keep = -1): void => {
    bodyItems = [];
    matching = 0;
    for (const { id, rows, title, more } of groups) {
      const pending = rows.filter(({ name }) => !worldReady(name));
      const folded =
        // Les sondes ne se replient jamais : chacune a un nom qu'on cherche, là où la centième lune de Saturne n'en a pas.
        id !== 'nav.group.spacecraft' &&
        query.trim() === '' &&
        pending.length >= FOLD_FROM &&
        !unfolded.has(id);
      let shown = 0;
      for (const { name, label, button } of rows) {
        const match =
          matchesQuery(label, query) && !(folded && !worldReady(name));
        button.hidden = !match;
        if (!match) continue;
        shown++;
        bodyItems.push({
          button,
          activate: () => {
            if (!unavailable.has(name)) onSelect(name);
          },
        });
      }
      matching += shown + (folded ? pending.length : 0);
      more.hidden = !folded;
      if (folded) {
        more.textContent = t('nav.showMore', { count: pending.length });
        bodyItems.push({ button: more, activate: () => unfold(id, more) });
      }
      // Un titre de groupe n'apparaît que si au moins une de ses entrées est visible.
      title.hidden = shown === 0 && !folded;
    }
    emptyEl.textContent = t('nav.noMatch');
    // Le vide se dit d'abord sur les corps ; `refreshTyped` le corrige quand les résultats
    // typés arrivent (« aucun corps » ne veut plus dire « aucun résultat »).
    emptyEl.hidden = matching > 0 || typedItems.length > 0;

    highlighted = keep;
    syncHighlight();
    void refreshTyped(query);
  };

  const unfold = (id: string, more: HTMLButtonElement): void => {
    const at = navItems().findIndex(({ button }) => button === more);
    unfolded.add(id);
    render(input.value, highlighted < 0 ? -1 : at);
    input.focus({ preventScroll: true });
  };

  /** Les résultats typés de la requête, chargés à la PREMIÈRE frappe utile avec leur morceau. */
  const refreshTyped = async (query: string): Promise<void> => {
    const seq = ++typedSeq;
    let hits: SearchHit[] = [];
    let search: typeof import('./paletteSearch') | null = null;
    if (searchContext && query.trim().length >= 2) {
      try {
        // Les intitulés des groupes arrivent avec le morceau (`i18n/deferredMessages`).
        [search] = await Promise.all([
          import('./paletteSearch'),
          loadDeferredMessages(),
        ]);
        hits = await search.searchTyped(query, searchContext);
      } catch {
        hits = [];
      }
    }
    if (seq !== typedSeq) return;
    const hadTyped = typedItems.length > 0;
    typedEl.replaceChildren();
    // Le rendu vit dans le morceau de la recherche : rien de ce code ne sert avant la
    // première frappe, et le budget du démarrage n'a pas à le payer.
    typedItems =
      search && searchContext
        ? search.renderHits(typedEl, hits, searchContext, unavailable)
        : [];
    emptyEl.hidden = matching + typedItems.length > 0;
    syncHighlight();
    // Seule une FRAPPE annonce : un changement de langue ou de date redessine sans parler.
    if (countDue && (search || hadTyped || announcedCount === null)) {
      window.clearTimeout(countTimer);
      const total = matching + typedItems.length;
      if (total !== announcedCount) announceResults(total);
      announcedCount = total;
      countDue = false;
    }
  };

  const syncHighlight = (): void => {
    const items = navItems();
    items.forEach((item, index) => {
      const isHighlighted = index === highlighted;
      item.button.classList.toggle('is-highlighted', isHighlighted);
      item.button.setAttribute('aria-selected', String(isHighlighted));
    });
    const active = highlighted >= 0 ? items[highlighted] : undefined;
    if (active) {
      hint(active.button);
      active.button.scrollIntoView({ block: 'nearest' });
      input.setAttribute('aria-activedescendant', active.button.id);
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  };

  const setOpen = (next: boolean): void => {
    if (next === open) return;
    open = next;
    if (open) {
      coordinator?.requestOpen('body-palette');
      onHint?.(null);
    }
    panel.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    input.setAttribute('aria-expanded', String(open));
    if (open) {
      input.value = '';
      render('');
      listLateWorlds();
      // Focus après affichage (sinon le focus est ignoré sur un élément caché).
      // Au doigt, le clavier virtuel couvrirait la moitié de la liste dès l'ouverture, et le
      // visiteur voulait d'abord PARCOURIR (signalé le 2026-10-23). `inputmode="none"` garde le
      // focus, donc le lecteur d'écran reste dans le champ, sans clavier ; un toucher sur le champ
      // le rend (ci-dessous), parce que là le visiteur veut écrire.
      input.inputMode = matchMedia('(pointer: coarse)').matches
        ? 'none'
        : 'text';
      requestAnimationFrame(() => input.focus({ preventScroll: true }));
    } else {
      const run = onceClosed;
      onceClosed = null;
      run?.();
    }
  };
  coordinator?.register('body-palette', () => setOpen(false));

  trigger.addEventListener('click', () => setOpen(!open));
  input.addEventListener('pointerdown', () => {
    if (input.inputMode !== 'none') return;
    input.inputMode = 'text';
    // Le champ a déjà le focus : le relâcher et le reprendre fait apparaître le clavier.
    input.blur();
    requestAnimationFrame(() => input.focus({ preventScroll: true }));
  });

  /**
   * Dit COMBIEN de corps correspondent.
   *
   * Mesuré au lot 19 (défaut D8) : on tapait « m », « a », « r », et NVDA n'énonçait que les
   * lettres elles-mêmes. Rien ne disait si la recherche trouvait quelque chose ; la première
   * information arrivait à la flèche bas. La région est `polite` et se remplace elle-même,
   * donc une frappe rapide n'empile pas les annonces.
   */
  const announceResults = (count: number): void => {
    getAnnouncer().announce(
      count === 0
        ? t('a11y.searchResultsNone')
        : count === 1
          ? t('a11y.searchResultsOne')
          : t('a11y.searchResults', { count: String(count) }),
      // Canal « search » : taper vite ne doit pas empiler cinq comptes successifs, seul le
      // dernier a un sens.
      'search'
    );
  };

  input.addEventListener('input', () => {
    window.clearTimeout(countTimer);
    announcedCount = null;
    if (!searchContext || input.value.trim().length < 2) {
      countDue = false;
      render(input.value);
      announceResults(matching);
      return;
    }
    // Avec la recherche typée, le compte EXACT vient avec ses résultats (`refreshTyped`) ;
    // s'ils tardent, celui qui est affiché part quand même, une fois.
    countDue = true;
    render(input.value);
    countTimer = window.setTimeout(() => {
      announcedCount = matching + typedItems.length;
      announceResults(announcedCount);
    }, PROVISIONAL_COUNT_MS);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const dir = event.key === 'ArrowDown' ? 1 : -1;
      const count = navItems().length;
      highlighted = (highlighted + dir + count) % Math.max(1, count);
      syncHighlight();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const items = navItems();
      (items[highlighted] ?? items[0])?.activate();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      trigger.focus();
    }
  });

  let unavailable: ReadonlySet<string> = new Set();

  const setUnavailable = (names: ReadonlySet<string>): void => {
    unavailable = new Set(names);
    for (const entry of entries) {
      const off = unavailable.has(entry.name);
      entry.button.classList.toggle('is-unavailable', off);
      // `aria-disabled` plutôt que `disabled` : l'entrée reste atteignable au clavier et
      // annoncée, ce qui est le but — on apprend que l'objet n'existe pas à cette date.
      entry.button.setAttribute('aria-disabled', String(off));
      if (off) entry.button.title = t('nav.unavailable');
      else entry.button.removeAttribute('title');
    }
    // Un instrument dont la sonde n'existe pas à cette date se grise comme elle.
    if (typedItems.length) void refreshTyped(input.value);
  };

  // Le survol, le focus et les flèches annoncent le corps qui va probablement être choisi.
  let hinted = '';
  function hint(button: HTMLElement): void {
    const name = button.id.replace('orbit-', '');
    if (name === hinted || button.matches('.palette-hit, .palette-more'))
      return;
    hinted = name;
    onHint?.(name);
  }
  for (const type of ['pointerover', 'focusin'])
    results.addEventListener(type, (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>(
        '.palette-item'
      );
      if (button) hint(button);
    });

  // Clic sur une entrée : commande de navigation partagée.
  results.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
      '.palette-item'
    );
    // Un résultat typé porte son propre geste (`renderTyped`).
    if (!button || button.classList.contains('palette-hit')) return;
    const name = button.id.replace('orbit-', '');
    // Par le nom, pas par les lignes affichées : elles n'existent qu'une fois la palette ouverte.
    if (!byName.has(name))
      bodyItems.find((item) => item.button === button)?.activate();
    else if (!unavailable.has(name)) onSelect(name);
  });

  overviewBtn?.addEventListener('click', () => onSelect('overview'));

  onLocaleChange(() => {
    for (const entry of entries) {
      entry.label = bodyDisplayName(entry.name);
      fillButton(entry);
    }
    for (const group of groups) group.title.textContent = groupTitle(group);
    render(input.value);
    // Le libellé courant reflète la sélection dans la nouvelle langue.
    if (currentLabel && currentActive && currentActive !== 'overview') {
      const entry = byName.get(currentActive);
      if (entry) currentLabel.textContent = entry.label;
    }
  });

  // Mode daltonien basculé : recolore les pastilles déjà créées (couleur figée à la création).
  onAccentChange(() => {
    for (const entry of entries) {
      entry.button.style.setProperty('--body-rgb', accentOf(entry));
    }
  });

  let currentActive: string | null = 'overview';
  const setActive = (name: string | null): void => {
    currentActive = name;
    for (const entry of entries) {
      entry.button.classList.toggle('is-active', entry.name === name);
    }
    overviewBtn?.classList.toggle(
      'is-active',
      name === 'overview' || name === null
    );
    if (currentLabel) {
      const entry = name ? byName.get(name) : undefined;
      currentLabel.textContent = entry ? entry.label : t('nav.bodies');
    }
  };

  return {
    setActive,
    setPending: (name) => {
      if (currentLabel) currentLabel.textContent = `${bodyDisplayName(name)}…`;
    },
    setUnavailable,
    setSearchContext: (context) => {
      searchContext = context;
    },
    close: () => setOpen(false),
    whenClosed: (run) => {
      if (open) onceClosed = run;
      else run();
    },
  };
}
