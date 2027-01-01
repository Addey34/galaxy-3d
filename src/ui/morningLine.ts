/**
 * « IL FAIT NUIT ICI », ET LE BOUTON QUI AMÈNE LE MATIN : la même ligne pour un volcan de Io et pour un séisme de la Lune ou de Mars. Le lieu
 * choisi est dans la nuit une fois sur deux, et presque tous les séismes de Mars ont eu lieu la nuit.
 */
import { t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import { waitForMorning } from './placeDaylight';

export interface MorningLine {
  readonly night: HTMLParagraphElement;
  readonly button: HTMLButtonElement;
  /** À rejouer quand le lieu, la date ou la langue change. */
  refresh(): void;
  /** Un autre lieu, un autre monde : le matin demandé ne l'est plus. */
  forget(): void;
}

export function createMorningLine(
  api: PublicAPI,
  place: () => { body: string; lat: number; lon: number } | null,
  /** Le jour est venu : revoir le lieu. */
  arrived: () => void
): MorningLine {
  const night = document.createElement('p');
  night.className = 'bi-night-line';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'bi-notable-place bi-morning-line';
  let asked = false;
  /** L'attente jusqu'au matin, en jours : `0` s'il y fait jour, `null` si le Soleil n'y monte pas. */
  const wait = (): number | null => {
    const at = place();
    return at ? waitForMorning(api, at.body, at.lat, at.lon) : 0;
  };
  button.addEventListener('click', () => {
    const days = wait();
    if (!days) return;
    asked = true;
    const om = api.orbitalMechanics;
    om.jumpToDate(new Date(om.simulationDate.getTime() + days * 86_400_000));
  });
  return {
    night,
    button,
    refresh() {
      const days = wait();
      const lit = days === 0;
      if (asked && lit) {
        asked = false;
        arrived();
      }
      night.hidden = lit;
      button.hidden = !days;
      if (lit) return;
      const text = t(days === null ? 'bi.notable.polar' : 'bi.notable.night');
      if (night.textContent !== text) night.textContent = text;
      const label = t('bi.notable.morning');
      if (button.textContent !== label) button.textContent = label;
    },
    forget() {
      asked = false;
    },
  };
}
