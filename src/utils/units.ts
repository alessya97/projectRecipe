
export const QB_UNIT = 'q.b.';
export const PINCH_UNIT = 'pizzico';

export const INGREDIENT_UNITS = [
  'g',
  'kg',
  'ml',
  'l',
  'pz',
  'cucchiaio',
  'cucchiaino',
  'tazza',
  'bicchiere',
  'fetta',
  'spicchio',
  'rametto',
  'mazzetto',
  PINCH_UNIT,
  QB_UNIT,
] as const;

const simplify = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Varianti scritte a mano */
const ALIASES: Record<string, string> = {
  qb: QB_UNIT,
  'q b': QB_UNIT,
  'quanto basta': QB_UNIT,
  'a piacere': QB_UNIT,
  'a q b': QB_UNIT,
  pizzico: PINCH_UNIT,
  pizzichi: PINCH_UNIT,
  'un pizzico': PINCH_UNIT,
  gr: 'g',
  grammo: 'g',
  grammi: 'g',
};

/** "QB", "q.b", "quanto basta" → "q.b."; "pizzichi" → "pizzico"; "" → "pz". */
export function normalizeIngredientUnit(unit: string | null | undefined): string {
  const raw = (unit ?? '').trim();
  if (!raw) return 'pz';
  return ALIASES[simplify(raw)] ?? raw;
}

export const isQuantoBasta = (unit: string) => normalizeIngredientUnit(unit) === QB_UNIT;
export const isPinch = (unit: string) => normalizeIngredientUnit(unit) === PINCH_UNIT;
export const isNegligibleUnit = (unit: string) => isQuantoBasta(unit) || isPinch(unit);

const PLURALS: Record<string, string> = {
  cucchiaio: 'cucchiai',
  cucchiaino: 'cucchiaini',
  tazza: 'tazze',
  bicchiere: 'bicchieri',
  fetta: 'fette',
  spicchio: 'spicchi',
  rametto: 'rametti',
  mazzetto: 'mazzetti',
  pizzico: 'pizzichi',
};

export function formatQuantity(quantity: number): string {
  const rounded = Math.round(quantity * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
}

export function formatIngredientAmount(quantity: number | null, unit: string): string {
  const u = normalizeIngredientUnit(unit);
  if (u === QB_UNIT || quantity === null) return QB_UNIT;
  const label = quantity > 1 && PLURALS[u] ? PLURALS[u] : u;
  return `${formatQuantity(quantity)} ${label}`;
}
