/**
 * Un chargement différé (`import()`) qui échoue est DIT au visiteur. Le premier échec invite à
 * réessayer. Un second échec de la même fonction change le texte : WebKit (Safari, iOS) garde en
 * mémoire l'échec d'un module et ne le redemande pas avant un rechargement de la page (mesuré sur
 * le build de production, iPhone 15 émulé), alors que Chromium le redemande. Redire « réessayez »
 * à quelqu'un qui vient de réessayer pour rien serait un mensonge, d'où le texte distinct.
 *
 * DIT ET MONTRÉ. L'annonceur est une région `sr-only` : jusqu'au 2026-12-23, un visiteur voyant cliquait sur
 * « Capturer cette vue » et rien ne se passait. Le même texte paraît donc aussi à l'écran, SANS rôle live (l'annonceur
 * l'a déjà dit). Au second échec le bouton « Recharger » est là : c'est le seul remède quand le fichier demandé
 * n'existe plus, ce qui arrive à un onglet resté ouvert pendant une publication (les morceaux changent de nom).
 */
import { t } from '@/i18n';
import { getAnnouncer } from './announcer';

const failures = new Map<string, number>();
/** Le temps de lire deux phrases ; un bandeau qui porte un bouton utile, lui, attend le visiteur. */
const READING_MS = 8000;

function showNotice(message: string, offerReload: boolean): void {
  document.getElementById('load-failure-notice')?.remove();
  const notice = document.createElement('div');
  notice.id = 'load-failure-notice';
  notice.className = 'explo-tour-nudge';

  const text = document.createElement('span');
  text.className = 'explo-tour-nudge-text';
  text.textContent = message;
  notice.append(text);

  if (offerReload) {
    const reload = document.createElement('button');
    reload.type = 'button';
    reload.className = 'explo-tour-nudge-action';
    reload.textContent = t('feature.reload');
    reload.addEventListener('click', () => window.location.reload());
    notice.append(reload);
  }

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'explo-tour-nudge-close';
  close.setAttribute('aria-label', t('surface.close'));
  close.textContent = '×';
  close.addEventListener('click', () => notice.remove());
  notice.append(close);

  document.body.append(notice);
  void notice.offsetWidth; // force un reflow avant la transition d'entrée
  notice.classList.add('is-visible');
  if (!offerReload) window.setTimeout(() => notice.remove(), READING_MS);
}

export function announceLoadFailure(feature: string): void {
  const count = (failures.get(feature) ?? 0) + 1;
  failures.set(feature, count);
  const again = count > 1;
  const message = t(again ? 'feature.loadFailedAgain' : 'feature.loadFailed');
  getAnnouncer().announce(message);
  showNotice(message, again);
}
