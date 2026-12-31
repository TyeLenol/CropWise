/**
 * Plain words for numbers a farmer does not need to read as figures.
 * The numbers still come from the real data; only the way they are shown changes.
 */

/** Monthly rain (mm) as words. Bands follow the usual rain-fed rule of thumb:
 *  under ~60 mm a month is too little for most crops, 100–200 mm is a good month. */
export function monthRainWord(mm: number | null | undefined): string {
  if (typeof mm !== 'number' || !Number.isFinite(mm)) return 'No rain record';
  if (mm < 30) return 'Dry';
  if (mm < 60) return 'A little rain';
  if (mm < 100) return 'Some rain';
  if (mm < 200) return 'Good rain';
  return 'Heavy rain';
}

/** One day's forecast rain (mm) as words. */
export function dayRainWord(mm: number | null | undefined): string {
  if (typeof mm !== 'number' || !Number.isFinite(mm)) return 'No forecast';
  if (mm < 1) return 'No rain';
  if (mm < 5) return 'Light rain';
  if (mm < 20) return 'Moderate rain';
  return 'Heavy rain';
}

/** Short version for tight spaces such as the 7-day chart. */
export function dayRainShort(mm: number | null | undefined): string {
  if (typeof mm !== 'number' || !Number.isFinite(mm) || mm < 1) return '';
  if (mm < 5) return 'Light';
  if (mm < 20) return 'Moderate';
  return 'Heavy';
}

/** A number of days as "about N weeks" or "about N months". */
export function aboutTime(days: number | null | undefined): string {
  if (typeof days !== 'number' || !Number.isFinite(days) || days <= 0) return '';
  if (days < 45) {
    const weeks = Math.max(1, Math.round(days / 7));
    return `about ${weeks} week${weeks === 1 ? '' : 's'}`;
  }
  const halves = Math.round(days / 15.2) / 2; // nearest half month
  const whole = Math.floor(halves);
  const text = halves % 1 ? (whole ? `${whole}½` : '½') : String(whole);
  return `about ${text} month${halves > 1 ? 's' : ''}`;
}

/** "Plant in March" style text from the backend's "March (indicative)". */
export function plainWindow(value: string | null | undefined): string {
  return (value || '').replace(/\s*\(indicative\)/i, '').trim();
}

const ACRES_PER_HECTARE = 2.47105;
export const hectaresToAcres = (ha: number) => ha * ACRES_PER_HECTARE;
export const acresToHectares = (ac: number) => ac / ACRES_PER_HECTARE;
/** A figure per acre (kg or GH₵) as the same figure per hectare. */
export const perAcreToPerHectare = (perAcre: number) => perAcre * ACRES_PER_HECTARE;

/** Hectares shown as acres, the unit most Ghanaian farmers use (e.g. "2.5"). */
export function acresText(hectares: number | null | undefined): string {
  if (typeof hectares !== 'number' || !Number.isFinite(hectares)) return '';
  const acres = hectaresToAcres(hectares);
  return acres.toLocaleString('en-GH', {maximumFractionDigits: acres < 10 ? 1 : 0});
}

/** How the field gets water, as a phrase from the language files. Never guessed when the farmer has not said. */
export const waterWord = (water: string | null | undefined): string =>
  water === 'full_irrigation' ? 'irrigated' : water === 'some_irrigation' ? 'partialIrrigation' : water === 'rain_only' ? 'rainFed' : 'notSet';
