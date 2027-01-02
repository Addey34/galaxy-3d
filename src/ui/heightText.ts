/** UNE HAUTEUR OU UNE PROFONDEUR, en mètres ou en pieds, et une grande surface, en millions de km² ou de milles carrés. */
import { getUnitSystem } from '@/core/units';
import { intlLocale, t } from '@/i18n';

const number = (value: number, digits = 0): string =>
  value.toLocaleString(intlLocale(), { maximumFractionDigits: digits });

export function metresName(metres: number): string {
  const size = Math.abs(metres);
  return getUnitSystem() === 'imperial'
    ? `${number(Math.round(size / 0.3048 / 5) * 5)}\u00a0ft`
    : `${number(size)}\u00a0m`;
}

const SQUARE_MILES = 0.386102;
/** « 7,1 millions de km² », « 1,4 million de km² ». */
export function extentText(millions: number): string {
  const imperial = getUnitSystem() === 'imperial';
  const value = imperial ? millions * SQUARE_MILES : millions;
  const digits = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
  const one =
    new Intl.PluralRules(intlLocale(), digits).select(value) === 'one';
  return t(
    imperial
      ? one
        ? 'seaice.extent.imperial.one'
        : 'seaice.extent.imperial'
      : one
        ? 'seaice.extent.metric.one'
        : 'seaice.extent.metric',
    { extent: value.toLocaleString(intlLocale(), digits) }
  );
}

/** « 730 000 km² », à deux chiffres près ; en millions au-delà d'un million. */
export function areaText(km2: number): string {
  if (km2 >= 1e6) return extentText(km2 / 1e6);
  const imperial = getUnitSystem() === 'imperial';
  const value = (imperial ? km2 * SQUARE_MILES : km2).toLocaleString(
    intlLocale(),
    { maximumSignificantDigits: 2 }
  );
  return t(imperial ? 'forest.area.imperial' : 'forest.area.metric', {
    area: value,
  });
}
