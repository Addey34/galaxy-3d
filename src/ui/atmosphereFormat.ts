/**
 * LA MISE EN FORME D'UN PROFIL ATMOSPHÉRIQUE, PARTAGÉE (GAL-ATMOSPHERE-SCIENCE-002) : la pression sur neuf ordres de
 * grandeur, l'altitude signée d'une géante, la hauteur au-dessus d'un sol, la température avec sa conversion. Le bloc de la
 * fiche (`ui/atmosphereBlock`) et l'explorateur du laboratoire (`ui/labAtmosphereView`) sont deux morceaux différés
 * distincts : ce petit module est ce qu'ils partagent, pour qu'un même échantillon s'écrive de la même façon aux deux endroits.
 */
import {
  convertDistanceKm,
  convertHeightKm,
  convertPressureBar,
  getUnitSystem,
} from '@/core/units';
import { surfacePressureDisplay } from '@/core/bodyFacts';
import { kelvinWithConversion, superscript } from '@/core/numberText';
import { intlLocale } from '@/i18n';

export const num = (value: number, digits = 0): string =>
  new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: digits }).format(
    value
  );

/** Une valeur positive en notation scientifique : « 1,2 × 10⁻³ unité ». */
function formatScientific(value: number, unit: string): string {
  let exponent = Math.floor(Math.log10(value));
  let mantissa = value / 10 ** exponent;
  // Une mantisse qui s'arrondit à 10 (9,97 × 10⁻⁴) passe à l'exposant suivant : « 1 × 10⁻³ ».
  if (Number(mantissa.toFixed(1)) >= 10) {
    exponent += 1;
    mantissa /= 10;
  }
  const sup = superscript(exponent);
  return `${num(mantissa, 1)}\u00a0×\u00a010${sup}\u00a0${unit}`;
}

/**
 * Une pression sur neuf ordres de grandeur. Métrique : bar, millibar, puis notation scientifique.
 * Impérial : psi, puis trois chiffres significatifs, puis notation scientifique (le millibar n'a
 * pas d'équivalent usuel).
 */
export function formatPressure(bar: number): string {
  if (getUnitSystem() === 'imperial') {
    const psi = convertPressureBar(bar);
    if (psi.value >= 1)
      return `${num(psi.value, psi.value < 10 ? 2 : 1)}\u00a0${psi.unit}`;
    if (psi.value >= 1e-3) {
      const decimals = Math.min(
        8,
        Math.max(0, 2 - Math.floor(Math.log10(psi.value)))
      );
      return `${num(psi.value, decimals)}\u00a0${psi.unit}`;
    }
    return formatScientific(psi.value, psi.unit);
  }
  if (bar >= 1e-3) {
    const shown = surfacePressureDisplay(bar);
    const decimals = bar >= 1 && bar < 10 ? 2 : 1;
    return `${num(shown.value, decimals)}\u00a0${shown.unit}`;
  }
  return formatScientific(bar, convertPressureBar(bar).unit);
}

/** Une altitude signée par rapport au niveau de 1 bar (« +1 029 km », « −132 km »). */
export function formatAltitude(km: number): string {
  const distance = convertDistanceKm(Math.abs(km));
  const text = `${num(distance.value)}\u00a0${distance.unit}`;
  return km > 0 ? `+${text}` : km < 0 ? `−${text}` : text;
}

/** Une altitude au-dessus du sol : en km, et en mètres sous le kilomètre. */
export function formatHeight(km: number): string {
  const height = convertHeightKm(km);
  return `${num(height.value)}\u00a0${height.unit}`;
}

export const formatKelvin = (kelvin: number): string =>
  kelvinWithConversion(kelvin, num);
