/**
 * Comprensione del messaggio (NLU) senza modelli esterni: normalizzazione del
 * testo ed estrazione di entità usando SOLO i dati dell'utente (titoli delle
 * ricette, ingredienti, categorie, tag) più un vocabolario italiano fisso
 * per giorni, pasti e quantità.
 */
import { DAYS, type DayName, type MealTypeName } from '../../../lib/week';
import { normalizeText } from '../../nutrition/calories';
import type { RecipeWithRelations } from '../../recipes/recipe.service';

// ---------------------------------------------------------------------------
// Testo
// ---------------------------------------------------------------------------

/** Parole troppo comuni per identificare una ricetta o un ingrediente. */
const STOPWORDS = new Set(
  (
    'il lo la i gli le un uno una di del dello della dei degli delle a al allo alla ai agli alle da dal dalla dai ' +
    'in nel nella nei nelle con su sul sulla per tra fra e ed o oppure ma che chi cosa come quando quanto quanta quanti ' +
    'quante mi ti ci si vi me te se non piu meno molto poco tutto tutti tutte questo questa quello quella mio mia miei ' +
    'mie tuo tua suo sua nostro nostra ho hai ha abbiamo hanno sono sei e era essere avere fare fai fa puoi posso ' +
    'vorrei voglio dammi dimmi mostrami fammi consigliami proponi suggerisci ricetta ricette piatto piatti pasto pasti ' +
    'settimana giorno giorni oggi domani kcal calorie porzione porzioni persona persone minuti min'
  ).split(' '),
);

/** Qualificativi che non distinguono un ingrediente ("pomodori freschi" ≈ "pomodori"). */
const QUALIFIERS = new Set(
  'fresco fresca freschi fresche secco secca secchi secche cotto cotta cotti cotte crudo cruda verde verdi rosso rossa rossi rosse bianco bianca grande grandi piccolo piccola maturo matura tostato tostati grattugiato grattugiata intero intera petto filetto filetti fetta fette tipo extravergine naturale classico classica dorata dorato'.split(
    ' ',
  ),
);

export const tokens = (text: string) => normalizeText(text).split(' ').filter(Boolean);

/** Radice grezza: "lenticchie"/"lenticchia" → "lenticch"; tollera singolare/plurale. */
export const stem = (word: string) => (word.length > 4 ? word.replace(/[aeiou]+$/, '') : word);

const significant = (text: string) => tokens(text).filter((t) => t.length > 2 && !STOPWORDS.has(t));

// ---------------------------------------------------------------------------
// Giorni e pasti
// ---------------------------------------------------------------------------

const DAY_WORDS: Record<string, number> = {
  lunedi: 0, lun: 0, martedi: 1, mar: 1, mercoledi: 2, mer: 2, giovedi: 3, gio: 3,
  venerdi: 4, ven: 4, sabato: 5, sab: 5, domenica: 6, dom: 6,
};

/** Indice (0 = lunedì) del giorno corrente sul server. */
export const todayIndex = () => (new Date().getDay() + 6) % 7;

export function extractDays(text: string): { days: number[]; wholeWeek: boolean } {
  const t = normalizeText(text);
  const words = t.split(' ');

  // Intervalli: "da lunedi a venerdi"
  const range = t.match(/\bda (lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica) (?:a|fino a) (lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica)\b/);
  if (range) {
    const [a, b] = [DAY_WORDS[range[1]], DAY_WORDS[range[2]]];
    const days: number[] = [];
    for (let d = a; d <= (b >= a ? b : b + 7); d++) days.push(d % 7);
    return { days, wholeWeek: days.length === 7 };
  }

  const found = new Set<number>();
  // Le abbreviazioni (lun, mar…) valgono solo come parola intera e non "mar" in "marinato".
  for (const w of words) if (w in DAY_WORDS && (w.length > 3 || words.length < 6)) found.add(DAY_WORDS[w]);
  if (/\boggi\b|\bstasera\b/.test(t)) found.add(todayIndex());
  if (/\bdomani\b/.test(t)) found.add((todayIndex() + 1) % 7);
  if (/\bweekend\b|\bfine settimana\b|\bweek end\b/.test(t)) [5, 6].forEach((d) => found.add(d));
  if (/\bferiali\b|\bin settimana lavorativa\b/.test(t)) [0, 1, 2, 3, 4].forEach((d) => found.add(d));

  const wholeWeek = /\btutta la settimana\b|\btutti i giorni\b|\bintera settimana\b|\bogni giorno\b|\bsettimana\b/.test(t) && found.size === 0;
  return { days: wholeWeek ? [0, 1, 2, 3, 4, 5, 6] : [...found].sort((x, y) => x - y), wholeWeek };
}

const MEAL_PATTERNS: [RegExp, MealTypeName][] = [
  [/\bcolazion[ei]\b/, 'Colazione'],
  [/\bpranz[oi]\b/, 'Pranzo'],
  [/\bcen[ae]\b|\bstasera\b/, 'Cena'],
  [/\bsnack\b|\bmerend[ae]\b|\bspuntin[oi]\b/, 'Snack'],
  [/\bsessione di prep\b|\bslot prep\b/, 'Prep'],
];

export function extractMealTypes(text: string): MealTypeName[] {
  const t = normalizeText(text);
  return MEAL_PATTERNS.filter(([re]) => re.test(t)).map(([, m]) => m);
}

export const dayName = (i: number): DayName => DAYS[i];

// ---------------------------------------------------------------------------
// Numeri: kcal, minuti, porzioni
// ---------------------------------------------------------------------------

export function extractLimits(text: string) {
  const t = normalizeText(text);
  // Con l'unità esplicita ("500 kcal") vale sempre; senza unità ("sotto 500")
  // solo se il numero è plausibile come kcal e non è seguito da "minuti".
  const explicitKcal = t.match(/\b(\d{2,4})\s*(?:kcal|calorie|cal)\b/);
  const bareKcal = t.match(/\b(?:sotto|meno di|massimo|max|entro|inferior[ei] a|al di sotto di)\s*(?:le |i )?(\d{3,4})\b(?!\s*(?:min|minuti))/);
  const kcal = explicitKcal ?? bareKcal;
  const minutes =
    t.match(/\b(?:in|sotto|meno di|massimo|max|entro)\s*(\d{1,3})\s*(?:min|minuti)\b/) ?? t.match(/\b(\d{1,3})\s*(?:min|minuti)\b/);
  const servings = t.match(/\bper\s+(\d{1,2})\s*(?:persone|porzioni|pers)?\b/) ?? t.match(/\b(\d{1,2})\s*(?:porzioni|persone)\b/);
  return {
    maxKcal: kcal ? Number(kcal[1]) : null,
    maxMinutes: minutes ? Number(minutes[1]) : null,
    servings: servings ? Math.min(20, Math.max(1, Number(servings[1]))) : null,
  };
}

// ---------------------------------------------------------------------------
// Preferenze
// ---------------------------------------------------------------------------

export function extractPreferences(text: string) {
  const t = normalizeText(text);
  return {
    light: /\blegger[oiae]\b|\blight\b|\bipocalor|\bpoche calorie\b|\bdieta\b|\bmeno calori|\bpiu leggere?\b|\bdimagr/.test(t),
    quick: /\bvelo[cx]|\brapid[oiae]\b|\bin fretta\b|\bpoco tempo\b|\bal volo\b|\bsbrigativ/.test(t),
    hearty: /\bsostanzios|\bprotei|\bricc[oaih]\b|\bpiu calori|\benergetic/.test(t),
    vegetarian: /\bvegetarian|\bveg\b|\bsenza carne\b/.test(t),
    mealPrep: /\bmeal ?prep\b|\bbatch\b|\bin anticipo\b|\bavanz|\bcongel|\bdoppia dose\b/.test(t),
  };
}

// ---------------------------------------------------------------------------
// Ricette, ingredienti, categorie (dal catalogo dell'utente)
// ---------------------------------------------------------------------------

export interface RecipeMatch {
  recipe: RecipeWithRelations;
  score: number;
}

/**
 * Ricette citate nel messaggio. Una ricetta fa match se almeno una parola
 * significativa del titolo compare (per radice) nel testo; il punteggio è la
 * quota di parole del titolo trovate. "tiramisù" → "Tiramisù Classico".
 */
export function matchRecipes(text: string, recipes: RecipeWithRelations[]): RecipeMatch[] {
  const msgStems = new Set(significant(text).map(stem));
  return recipes
    .map((recipe) => {
      const titleStems = [...new Set(significant(recipe.title).map(stem))];
      const hits = titleStems.filter((s) => msgStems.has(s));
      // Una parola lunga e distintiva basta ("tiramisu", "focaccia"); per le corte servono due parole.
      const strong = hits.some((h) => h.length >= 5);
      return { recipe, score: titleStems.length && (strong || hits.length >= 2) ? hits.length / titleStems.length : 0 };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score);
}

/** Ingredienti del catalogo citati nel messaggio (es. "con pollo", "che usano le lenticchie"). */
export function matchIngredients(text: string, recipes: RecipeWithRelations[]): string[] {
  const msgStems = new Set(significant(text).map(stem));
  const found = new Map<string, string>();
  for (const r of recipes) {
    for (const ing of r.ingredients) {
      const keyStems = significant(ing.name)
        .filter((w) => !QUALIFIERS.has(w))
        .map(stem);
      if (keyStems.length && keyStems.some((s) => s.length >= 4 && msgStems.has(s))) {
        found.set(normalizeText(ing.name), ing.name);
      }
    }
  }
  return [...found.values()];
}

const CATEGORY_WORDS: [RegExp, string][] = [
  [/\bprim[oi]\b|\bpasta\b/, 'Primi'],
  [/\bsecond[oi]\b/, 'Secondi'],
  [/\bdolc[ei]\b|\bdessert\b|\bdolcetto\b/, 'Dolci'],
  [/\blievitat[oi]\b|\bpane\b|\bfocacc|\bpizz/, 'Lievitati'],
  [/\bcontorn[oi]\b/, 'Contorni'],
  [/\bsnack\b|\bspuntin/, 'Snack'],
];

export function extractCategories(text: string, includeBreakfast: boolean): string[] {
  const t = normalizeText(text);
  const cats = CATEGORY_WORDS.filter(([re]) => re.test(t)).map(([, c]) => c);
  if (includeBreakfast && /\bcolazion/.test(t)) cats.push('Colazione');
  return cats;
}

/** Tag del catalogo citati nel messaggio (confronto per radice). */
export function matchTags(text: string, recipes: RecipeWithRelations[]): string[] {
  const msgStems = new Set(significant(text).map(stem));
  const tags = new Set(recipes.flatMap((r) => r.tags));
  return [...tags].filter((tag) => {
    const s = significant(tag).map(stem);
    return s.length > 0 && s.every((x) => msgStems.has(x));
  });
}

/** Parole del messaggio che sembrano il nome di un piatto ("lasagna alla bolognese"). */
export function dishWords(text: string): string {
  const t = normalizeText(text);
  const m = t.match(/\b(?:ricetta|ricette|preparare|cucinare|fare|fa|prepara)\s+(?:della|del|dello|dei|degli|delle|di|la|il|lo|le|gli|i|una|un|uno)?\s*(.+)$/);
  return (m?.[1] ?? '').split(' ').filter((w) => !STOPWORDS.has(w)).slice(0, 5).join(' ');
}

/** Somiglianza grezza (0..1) tra un testo libero e una ricetta: titolo, ingredienti, categoria, tag. */
export function similarity(text: string, recipe: RecipeWithRelations): number {
  const q = new Set(significant(text).map(stem));
  if (!q.size) return 0;
  const bag = new Set(
    [recipe.title, recipe.category, ...recipe.tags, ...recipe.ingredients.map((i) => i.name)].flatMap((x) =>
      significant(x).map(stem),
    ),
  );
  return [...q].filter((s) => bag.has(s)).length / q.size;
}
