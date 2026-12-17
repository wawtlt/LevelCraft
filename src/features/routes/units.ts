import type { TFunction } from 'i18next';
import { toSquareUnits, toUnits, travelSeconds } from '@/core/model/routes';
import type { Units } from '@/core/model/schema';

/**
 * Distances shown in the project's units ("12.5 m"), or in map units when no unit is named.
 * Formatting only: stored values are always map units.
 */

const number = (value: number, language: string) =>
  new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(Math.round(value * 100) / 100);

export function unitName(units: Units, t: TFunction): string {
  return units.name || t('units.mapUnit');
}

export function formatLength(mapUnits: number, units: Units, t: TFunction, language: string): string {
  return `${number(toUnits(mapUnits, units), language)} ${unitName(units, t)}`;
}

export function formatArea(mapUnits2: number, units: Units, t: TFunction, language: string): string {
  return `${number(toSquareUnits(mapUnits2, units), language)} ${unitName(units, t)}²`;
}

/** "12.5 s" below a minute, "1:05" from a minute. */
export function formatDuration(seconds: number, t: TFunction, language: string): string {
  if (seconds < 60) return t('units.seconds', { n: number(seconds, language) });
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** Travel time over a distance, or null when the project has no speed. */
export function formatTravel(mapUnits: number, units: Units, t: TFunction, language: string): string | null {
  const seconds = travelSeconds(mapUnits, units);
  return seconds === null ? null : formatDuration(seconds, t, language);
}
