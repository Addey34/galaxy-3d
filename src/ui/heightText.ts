/** UNE HAUTEUR OU UNE PROFONDEUR, en mètres ou en pieds. */
import { getUnitSystem } from '@/core/units';
import { intlLocale } from '@/i18n';

const number = (value: number, digits = 0): string =>
  value.toLocaleString(intlLocale(), { maximumFractionDigits: digits });

export function metresName(metres: number): string {
  const size = Math.abs(metres);
  return getUnitSystem() === 'imperial'
    ? `${number(Math.round(size / 0.3048 / 5) * 5)}\u00a0ft`
    : `${number(size)}\u00a0m`;
}
