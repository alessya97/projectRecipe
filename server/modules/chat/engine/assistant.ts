/**
 * Assistente del ricettario: motore conversazionale locale, a regole.
 *
 * Nessun servizio esterno: ogni risposta è costruita con i dati dell'utente
 * (ricette, kcal, planner, lista spesa). Il motore produce una `Proposal`
 * (testo + eventuali azioni) che passa poi dalla stessa validazione
 * (`buildActions`) usata per qualunque proposta applicabile al planner.
 */
import type { MealTypeName } from '../../../lib/week';
import { formatIngredientAmount, isNegligibleUnit } from '../../../../src/utils/units';
import { normalizeText, round1 } from '../../nutrition/calories';
import type { getMealPrepPlan } from '../../planner/mealPrep.service';
import type { WeekDto } from '../../planner/planner.service';
import type { getShoppingList } from '../../planner/shopping.service';
import type { RecipeWithRelations } from '../../recipes/recipe.service';
import type { Proposal } from '../chat.actions';
import {
  dayName,
  dishWords,
  extractCategories,
  extractDays,
  extractLimits,
  extractMealTypes,
  extractPreferences,
  matchIngredients,
  matchRecipes,
  matchTags,
  similarity,
  todayIndex,
} from './nlu';
import { proposeMeals } from './planProposal';

export interface AssistantContext {
  recipes: RecipeWithRelations[];
  week: WeekDto;
  loadShoppingList: () => ReturnType<typeof getShoppingList>;
  loadMealPrep: () => ReturnType<typeof getMealPrepPlan>;
}

/** Nome dell'intento riconosciuto (utile per log e test). */
export type Intent =
  | 'help'
  | 'thanks'
  | 'remove_slot'
  | 'move_slot'
  | 'set_slot'
  | 'lighten_recipe'
  | 'meal_prep'
  | 'plan_fill'
  | 'recipe_info'
  | 'plan_status'
  | 'shopping'
  | 'search'
  | 'unknown_dish'
  | 'out_of_scope';

export interface AssistantReply {
  intent: Intent;
  proposal: Proposal;
}

// ---------------------------------------------------------------------------
// Formattazione
// ---------------------------------------------------------------------------

const kcal = (n: number | null | undefined) => (n === null || n === undefined ? 'kcal n.d.' : `${Math.round(n)} kcal`);
const recipeKcal = (r: RecipeWithRelations) =>
  r.caloriesPerServing === null
    ? 'kcal n.d.'
    : `${kcal(r.caloriesPerServing)}/porz.${r.caloriesSource === 'estimated' ? ' (stima)' : r.caloriesSource === 'manual' ? ' (inserite a mano)' : ''}`;
const minutes = (r: RecipeWithRelations) => r.prepTimeMinutes + r.cookTimeMinutes;
const recipeLine = (r: RecipeWithRelations) => `• ${r.title} — ${recipeKcal(r)} · ${minutes(r)} min · ${r.category}`;
const list = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;

const reply = (intent: Intent, text: string, extra: Omit<Proposal, 'reply'> = {}): AssistantReply => ({
  intent,
  proposal: { reply: text, ...extra },
});

// ---------------------------------------------------------------------------
// Vocabolario degli intenti
// ---------------------------------------------------------------------------

const RE = {
  greeting: /^(ciao|salve|buongiorno|buonasera|hey|ehi|hello)\b|\baiuto\b|\bcosa sai fare\b|\bcome funzioni\b|\bhelp\b|\bcosa puoi fare\b/,
  thanks: /^(grazie|perfetto|ottimo|ok grazie|va bene|benissimo)\b/,
  remove: /\b(togli|toglimi|rimuovi|elimina|cancella|leva|levami|libera)\b/,
  move: /\b(sposta|spostami|spostare|anticipa|posticipa)\b/,
  set: /\b(metti|mettimi|aggiungi|inserisci|assegna|segna|programma|fissa)\b/,
  fill: /\b(organizz|pianific|compil|riemp|propon|suggeris|consigli|crea|prepara(mi)? (un|il) (piano|menu)|idee per|cosa (posso|potrei) mangiare|cosa (cucino|preparo))/,
  lighten: /\b(alleggerir|piu legger|meno calori|ridurre le (kcal|calorie)|ridurne le|versione light|tagliare le calorie|dimagrante)/,
  info: /\b(calori|kcal|ingredient|come si (fa|prepara|cucina)|procedimento|passaggi|preparazione|ricetta del|ricetta della|quanto (tempo|ci vuole)|tempi|porzioni|conserv|quanto dura|dettagli|scheda)/,
  status: /\b(cosa (mangio|c e|ho|abbiamo|e previsto|e in programma)|che (cosa )?(mangio|c e)|in programma|il (mio )?piano|il menu|il programma|pianificato|quante (kcal|calorie)|calorie (mangio|assumo|della settimana|di oggi)|kcal (della settimana|di oggi)|target|obiettivo)/,
  shopping: /\b(spesa|comprare|compro|acquistare|supermercato|lista degli ingredienti|cosa mi serve|mi manca)/,
  mealPrep: /\b(meal ?prep|batch|in anticipo|sessione di prep|domenica di prep|organizzare la cucina)/,
  searchWord: /\bricett[ae]\b|\bpiatt[oi]\b|\bcosa (ho|c e) con\b|\bche usano\b|\bcon (il|la|lo|le|i|gli|l)?\b/,
  dish: /\b(ricetta|come si fa|come si prepara|preparare|cucinare|fare|vorrei)\b/,
};

// ---------------------------------------------------------------------------
// Motore
// ---------------------------------------------------------------------------

export async function answer(message: string, ctx: AssistantContext): Promise<AssistantReply> {
  const t = normalizeText(message);
  const { recipes, week } = ctx;

  if (!t) return help(recipes);
  if (!recipes.length) {
    return reply(
      'help',
      'Il tuo ricettario è ancora vuoto: lavoro solo con le tue ricette. Aggiungine qualcuna con "Nuova ricetta" e potrò cercarle, calcolare le kcal e organizzare la settimana.',
    );
  }

  const { days, wholeWeek } = extractDays(message);
  const meals = extractMealTypes(message);
  const limits = extractLimits(message);
  const prefs = extractPreferences(message);
  const recipeMatches = matchRecipes(message, recipes);
  const topRecipe = recipeMatches[0]?.recipe;

  if (RE.greeting.test(t) && t.split(' ').length <= 6) return help(recipes);
  if (RE.thanks.test(t) && t.split(' ').length <= 4) {
    return reply('thanks', 'Prego! Se vuoi posso organizzarti altri pasti o cercare una ricetta nel tuo ricettario.');
  }

  if (RE.remove.test(t) && (days.length || meals.length)) return removeSlots(days, meals, week);
  if (RE.move.test(t) && days.length >= 2) return moveSlot(message, meals, week);
  if (RE.set.test(t) && topRecipe && days.length) {
    return setSlot(topRecipe, days, meals, limits.servings ?? defaultServings(week), week);
  }
  if (RE.lighten.test(t) && topRecipe) return lightenRecipe(topRecipe);

  const explicitDays = days.length > 0 && !wholeWeek;
  if ((RE.mealPrep.test(t) || prefs.mealPrep) && !meals.length && !explicitDays && !RE.fill.test(t.replace(/meal ?prep/, ''))) {
    return mealPrep(ctx);
  }
  if ((RE.fill.test(t) || (RE.set.test(t) && !topRecipe)) && (days.length || meals.length || /\b(piano|menu)\b/.test(t))) {
    return planFill(message, ctx, { days, wholeWeek, meals, limits, prefs, recipeMatches });
  }

  const infoAsked = RE.info.test(t);
  const isSearch = /\bricett[ae]\b|\bcon\b/.test(t) && !/\bricetta (del|della|dello|dei|di)\b/.test(t);
  if (topRecipe && !isSearch && (infoAsked || t.split(' ').length <= 5)) return recipeInfo(topRecipe, t, limits.servings);

  if (RE.status.test(t) || (/\b(kcal|calorie)\b/.test(t) && (days.length || /\bsettimana\b/.test(t)))) {
    return planStatus(days, wholeWeek, week);
  }
  if (RE.shopping.test(t)) return shopping(ctx);
  if (RE.mealPrep.test(t)) return mealPrep(ctx);

  const searched = search(message, recipes, limits, prefs);
  if (searched) return searched;

  if (topRecipe) return recipeInfo(topRecipe, t, limits.servings);
  if (RE.dish.test(t) && dishWords(message)) return unknownDish(message, recipes);
  if (days.length) return planStatus(days, wholeWeek, week);

  return reply(
    'out_of_scope',
    'Posso aiutarti solo con il tuo ricettario: le tue ricette, le loro kcal, il planner della settimana, la lista della spesa e il meal prep.\n\n' +
      'Prova ad esempio: «ricette con le lenticchie», «quante calorie ha il tiramisù?», «organizzami pranzo e cena di giovedì».',
  );
}

// ---------------------------------------------------------------------------
// Intenti
// ---------------------------------------------------------------------------

function help(recipes: RecipeWithRelations[]): AssistantReply {
  return reply(
    'help',
    `Ciao! Sono l'assistente del tuo ricettario: lavoro solo con le tue ${recipes.length} ricette e con il tuo planner. Puoi chiedermi ad esempio:\n` +
      '• «Ricette con le lenticchie» o «primi sotto 500 kcal»\n' +
      '• «Quante calorie ha il tiramisù?» o «ingredienti della focaccia per 4»\n' +
      '• «Cosa mangio giovedì?» o «quante kcal ho questa settimana?»\n' +
      '• «Organizzami pranzo e cena da lunedì a venerdì, leggeri»\n' +
      '• «Metti il salmone a cena venerdì» o «togli la cena di lunedì»\n' +
      '• «Come alleggerisco il tiramisù?»\n' +
      '• «Cosa devo comprare?» o «come organizzo il meal prep?»',
  );
}

function defaultServings(week: WeekDto): number {
  const counts = new Map<number, number>();
  for (const s of week.slots) if (s.mealType !== 'Colazione') counts.set(s.servings, (counts.get(s.servings) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 2;
}

function slotLabel(week: WeekDto, dayIndex: number, mealType: string) {
  return week.slots.find((s) => s.dayIndex === dayIndex && s.mealType === mealType);
}

function removeSlots(days: number[], meals: MealTypeName[], week: WeekDto): AssistantReply {
  if (!days.length) {
    return reply('remove_slot', `Di quale giorno vuoi togliere ${list(meals.map((m) => m.toLowerCase()))}?`);
  }
  const targets = week.slots.filter((s) => days.includes(s.dayIndex) && (!meals.length || meals.includes(s.mealType as MealTypeName)));
  if (!targets.length) {
    return reply('remove_slot', `Non c'è nessun pasto da togliere: ${list(days.map(dayName))} ${meals.length ? `(${list(meals)}) ` : ''}è già libero.`);
  }
  return reply(
    'remove_slot',
    `Ecco cosa toglierei dal planner:\n${targets.map((s) => `• ${s.day} ${s.mealType}: ${s.recipe.title}`).join('\n')}\n\nConferma con i pulsanti qui sotto.`,
    {
      slotUpdates: targets.map((s) => ({ day: s.day, mealType: s.mealType as MealTypeName, operation: 'remove' as const })),
    },
  );
}

function moveSlot(message: string, meals: MealTypeName[], week: WeekDto): AssistantReply {
  // Il primo giorno citato è l'origine, il secondo la destinazione.
  const t = normalizeText(message);
  const order = ['lunedi', 'martedi', 'mercoledi', 'giovedi', 'venerdi', 'sabato', 'domenica']
    .map((d, i) => ({ i, pos: t.indexOf(d) }))
    .filter((x) => x.pos >= 0)
    .sort((a, b) => a.pos - b.pos);
  if (order.length < 2) return reply('move_slot', 'Dimmi da quale giorno a quale giorno spostare il pasto, ad esempio «sposta la cena di lunedì a martedì».');
  const [from, to] = [order[0].i, order[1].i];
  const fromMeal = meals[0] ?? (week.slots.filter((s) => s.dayIndex === from).length === 1 ? week.slots.find((s) => s.dayIndex === from)!.mealType : null);
  if (!fromMeal) return reply('move_slot', `Quale pasto di ${dayName(from)} vuoi spostare (colazione, pranzo o cena)?`);
  const toMeal = (meals[1] ?? fromMeal) as MealTypeName;
  const source = slotLabel(week, from, fromMeal);
  if (!source) return reply('move_slot', `${dayName(from)} a ${fromMeal.toLowerCase()} non c'è nessun pasto da spostare.`);
  const occupant = slotLabel(week, to, toMeal);

  return reply(
    'move_slot',
    `Sposto «${source.recipe.title}» da ${dayName(from)} ${fromMeal.toLowerCase()} a ${dayName(to)} ${toMeal.toLowerCase()}` +
      (occupant ? `, al posto di «${occupant.recipe.title}».` : '.') +
      ' Conferma con i pulsanti qui sotto.',
    {
      slotUpdates: [
        { day: dayName(from), mealType: fromMeal as MealTypeName, operation: 'remove' },
        {
          day: dayName(to),
          mealType: toMeal,
          operation: 'set',
          recipeId: source.recipe.id,
          servings: source.servings,
          ...(source.notes ? { notes: source.notes } : {}),
        },
      ],
    },
  );
}

function setSlot(
  recipe: RecipeWithRelations,
  days: number[],
  meals: MealTypeName[],
  servings: number,
  week: WeekDto,
): AssistantReply {
  const updates: NonNullable<Proposal['slotUpdates']> = [];
  const lines: string[] = [];
  for (const d of days.slice(0, 7)) {
    const mealType: MealTypeName =
      meals[0] ??
      (recipe.category === 'Colazione' ? 'Colazione' : slotLabel(week, d, 'Pranzo') ? 'Cena' : 'Pranzo');
    const occupant = slotLabel(week, d, mealType);
    updates.push({ day: dayName(d), mealType, operation: 'set', recipeId: recipe.id, servings });
    lines.push(`• ${dayName(d)} ${mealType.toLowerCase()}: ${recipe.title}${occupant ? ` (al posto di «${occupant.recipe.title}»)` : ''}`);
  }
  return reply(
    'set_slot',
    `Ecco la modifica, ${servings} porzion${servings === 1 ? 'e' : 'i'} da ${recipeKcal(recipe)}:\n${lines.join('\n')}\n\nConferma con i pulsanti qui sotto.`,
    { slotUpdates: updates },
  );
}

/**
 * Riduzione delle kcal senza ingredienti esterni: individua l'ingrediente che
 * pesa di più sul totale e propone di ridurne la quantità del 30%.
 */
function lightenRecipe(recipe: RecipeWithRelations): AssistantReply {
  if (recipe.manualCaloriesPerServing !== null) {
    return reply(
      'lighten_recipe',
      `Le kcal di «${recipe.title}» sono inserite a mano (${kcal(recipe.manualCaloriesPerServing)}/porz.), quindi non posso calcolare l'effetto di una modifica agli ingredienti. Togli il valore manuale nel form per usare il calcolo automatico.`,
    );
  }
  // Solo ingredienti con quantità: un "q.b." non si può ridurre del 30%.
  const known = recipe.ingredients.filter(
    (i): i is typeof i & { quantity: number } => i.calories !== null && i.calories > 0 && i.quantity !== null,
  );
  const total = known.reduce((n, i) => n + (i.calories ?? 0), 0);
  if (!known.length || !total) {
    return reply('lighten_recipe', `Per «${recipe.title}» non ho abbastanza dati sulle kcal degli ingredienti per proporti una versione più leggera.`);
  }
  const ranked = [...known].sort((a, b) => (b.calories ?? 0) - (a.calories ?? 0));
  const top = ranked[0];
  const share = Math.round(((top.calories ?? 0) / total) * 100);
  const step = /^(g|gr|ml)$/i.test(top.unit) ? 5 : 0.5;
  const newQty = Math.max(step, Math.round((top.quantity * 0.7) / step) * step);
  const others = ranked.slice(1, 3).map((i) => `${i.name} (${kcal(i.calories)})`);

  return reply(
    'lighten_recipe',
    `In «${recipe.title}» (${recipeKcal(recipe)}) l'ingrediente che pesa di più è ${top.name}: ${kcal(top.calories)}, il ${share}% del totale.\n\n` +
      `Ti propongo di ridurlo da ${formatIngredientAmount(top.quantity, top.unit)} a ${formatIngredientAmount(newQty, top.unit)} (circa −30%). Qui sotto vedi le kcal per porzione prima e dopo, calcolate sui tuoi ingredienti.` +
      (others.length ? `\n\nGli altri ingredienti più calorici sono ${list(others)}.` : ''),
    {
      recipeAdjustments: [
        {
          recipeId: recipe.id,
          rationale: `${top.name} fornisce il ${share}% delle kcal della ricetta: riducendolo del 30% la ricetta si alleggerisce senza aggiungere ingredienti.`,
          changes: [{ op: 'replace', ingredientName: top.name, newName: top.name, quantity: newQty, unit: top.unit }],
        },
      ],
    },
  );
}

async function mealPrep(ctx: AssistantContext): Promise<AssistantReply> {
  const plan = await ctx.loadMealPrep();
  if (!plan.batches.length) {
    return reply('meal_prep', 'Il planner di questa settimana è vuoto: aggiungi qualche pasto (o chiedimi di organizzarlo) e ti preparo il piano di meal prep.');
  }
  const steps = plan.timeline.flatMap((p) => [`${p.phase}:`, ...p.tasks.slice(0, 5).map((task) => `• ${task}`)]);
  return reply(
    'meal_prep',
    `${plan.summary}${plan.estimatedPrepSessionMinutes ? ` Sessione di prep stimata: circa ${plan.estimatedPrepSessionMinutes} minuti.` : ''}\n\n${steps.join('\n')}`,
    { batchPrepTips: plan.storageTips.slice(0, 4) },
  );
}

function planFill(
  message: string,
  ctx: AssistantContext,
  e: {
    days: number[];
    wholeWeek: boolean;
    meals: MealTypeName[];
    limits: ReturnType<typeof extractLimits>;
    prefs: ReturnType<typeof extractPreferences>;
    recipeMatches: ReturnType<typeof matchRecipes>;
  },
): AssistantReply {
  const { recipes, week } = ctx;
  // Senza giorni indicati: da oggi a fine settimana.
  const days = e.days.length ? e.days : Array.from({ length: 7 - todayIndex() }, (_, i) => todayIndex() + i);
  const mealTypes = e.meals.length ? e.meals : (['Pranzo', 'Cena'] as MealTypeName[]);
  const { meals, occupied, unfilled } = proposeMeals(
    {
      days,
      mealTypes,
      servings: e.limits.servings ?? defaultServings(week),
      light: e.prefs.light,
      quick: e.prefs.quick,
      hearty: e.prefs.hearty,
      vegetarian: e.prefs.vegetarian,
      maxKcal: e.limits.maxKcal,
      maxMinutes: e.limits.maxMinutes,
      preferredIds: e.recipeMatches.map((m) => m.recipe.id),
      categories: extractCategories(message, false),
    },
    recipes,
    week,
  );

  if (!meals.length) {
    const why = occupied.length
      ? `gli slot richiesti sono già occupati (${list(occupied)}). Se vuoi cambiarli, dimmi ad esempio «metti il salmone a cena ${occupied[0].split(' ')[0].toLowerCase()}».`
      : 'nessuna ricetta del tuo ricettario rispetta i criteri richiesti. Prova ad allentare i limiti di kcal o di tempo.';
    return reply('plan_fill', `Non ho pasti da proporti: ${why}`);
  }

  const byDay = new Map<number, typeof meals>();
  for (const m of meals) byDay.set(m.dayIndex, [...(byDay.get(m.dayIndex) ?? []), m]);
  const target = week.calories.dailyTarget;
  const lines = [...byDay.entries()].map(([d, ms]) => {
    const already = week.calories.days[d]?.caloriesPerPerson ?? 0;
    const dayTotal = already + ms.reduce((n, m) => n + (m.recipe.caloriesPerServing ?? 0), 0);
    return (
      `${dayName(d)}: ${ms.map((m) => `${m.mealType.toLowerCase()} «${m.recipe.title}» (${recipeKcal(m.recipe)})`).join(', ')}` +
      ` → ${kcal(dayTotal)} a persona nel giorno${target ? ` (target ${target})` : ''}`
    );
  });

  const criteria = [
    e.prefs.light && 'leggeri',
    e.prefs.quick && 'veloci',
    e.prefs.vegetarian && 'vegetariani',
    e.limits.maxKcal && `sotto ${e.limits.maxKcal} kcal`,
    e.limits.maxMinutes && `entro ${e.limits.maxMinutes} minuti`,
  ].filter(Boolean);

  const notes = [
    occupied.length ? `Ho lasciato com'erano gli slot già pianificati: ${list(occupied)}.` : '',
    unfilled.length ? `Per ${list(unfilled)} non ho trovato ricette adatte nel tuo ricettario.` : '',
  ].filter(Boolean);

  const tips = meals
    .filter((m) => m.notes?.startsWith('Cucina doppia dose'))
    .map((m) => `${m.recipe.title}: ${m.notes!.toLowerCase()} (${dayName(m.dayIndex).toLowerCase()}).`);

  return reply(
    'plan_fill',
    `Ecco una proposta${criteria.length ? ` con pasti ${list(criteria as string[])}` : ''}, usando solo le tue ricette:\n${lines.join('\n')}` +
      (notes.length ? `\n\n${notes.join('\n')}` : '') +
      '\n\nSe ti va bene, applicala al planner con il pulsante qui sotto.',
    {
      weeklyPlan: {
        replaceExisting: false,
        meals: meals.map((m) => ({
          day: dayName(m.dayIndex),
          mealType: m.mealType,
          recipeId: m.recipe.id,
          servings: m.servings,
          ...(m.notes ? { notes: m.notes } : {}),
        })),
      },
      ...(tips.length ? { batchPrepTips: tips } : {}),
    },
  );
}

function recipeInfo(recipe: RecipeWithRelations, t: string, servings: number | null): AssistantReply {
  const factor = servings ? servings / recipe.baseServings : 1;
  const portions = servings ?? recipe.baseServings;
  const kcalLine =
    recipe.caloriesPerServing === null
      ? `Le kcal di «${recipe.title}» non sono disponibili: ${recipe.ingredients.filter((i) => i.calories === null).map((i) => i.name).join(', ') || 'mancano i dati'}. Puoi inserirle a mano modificando la ricetta.`
      : `«${recipe.title}»: ${recipeKcal(recipe)}, ${kcal(recipe.caloriesPerServing * portions)} per ${portions} porzion${portions === 1 ? 'e' : 'i'}.` +
        (recipe.caloriesCoverage < 1 && recipe.caloriesSource !== 'manual'
          ? ` È un valore minimo: mancano i dati di ${recipe.ingredients.filter((i) => i.calories === null && !isNegligibleUnit(i.unit)).map((i) => i.name).join(', ')}.`
          : '');

  const parts: string[] = [];
  if (/\bcalori|\bkcal\b/.test(t)) parts.push(kcalLine);
  if (/\bingredient|\bcosa serve\b|\bcosa ci va\b/.test(t)) {
    parts.push(
      `Ingredienti per ${portions} porzion${portions === 1 ? 'e' : 'i'}:\n` +
        recipe.ingredients
          .map((i) => `• ${formatIngredientAmount(i.quantity === null ? null : i.quantity * factor, i.unit)} ${i.name}${i.calories !== null ? ` (${kcal(i.calories * factor)})` : ''}`)
          .join('\n'),
    );
  }
  if (/\bcome si (fa|prepara|cucina)\b|\bprocedimento\b|\bpassaggi\b|\bpreparazione\b|\bistruzioni\b/.test(t)) {
    parts.push(
      recipe.steps.length
        ? `Procedimento:\n${recipe.steps.map((s) => `${s.stepNumber}. ${s.instruction}`).join('\n')}`
        : 'Per questa ricetta non hai ancora salvato i passaggi.',
    );
  }
  if (/\bquanto (tempo|ci vuole)\b|\btempi\b|\bminuti\b/.test(t)) {
    parts.push(`Tempo totale: ${minutes(recipe)} minuti${recipe.cookTimeMinutes ? ` (${recipe.prepTimeMinutes} di preparazione + ${recipe.cookTimeMinutes} di cottura)` : ''}.`);
  }
  if (/\bconserv|\bquanto dura\b|\bfrigo\b|\bcongel/.test(t)) {
    parts.push(recipe.mealPrepNotes ? `Conservazione: ${recipe.mealPrepNotes}` : 'Per questa ricetta non hai salvato note di conservazione.');
  }

  if (!parts.length) {
    parts.push(
      `«${recipe.title}» — ${recipe.category}, ${minutes(recipe)} min, ${recipe.baseServings} porzion${recipe.baseServings === 1 ? 'e' : 'i'}, ${recipeKcal(recipe).replace(/\.$/, '')}.` +
        (recipe.tags.length ? `\nTag: ${recipe.tags.join(', ')}.` : '') +
        `\nIngredienti: ${recipe.ingredients.map((i) => i.name).join(', ')}.` +
        (recipe.mealPrepNotes ? `\nMeal prep: ${recipe.mealPrepNotes}` : '') +
        '\n\nChiedimi gli ingredienti per N porzioni, il procedimento o come alleggerirla.',
    );
  }
  return reply('recipe_info', parts.join('\n\n'));
}

function planStatus(days: number[], wholeWeek: boolean, week: WeekDto): AssistantReply {
  const target = week.calories.dailyTarget;
  const describeDay = (d: number) => {
    const slots = week.slots.filter((s) => s.dayIndex === d);
    const summary = week.calories.days[d];
    if (!slots.length) return `${dayName(d)}: nessun pasto pianificato.`;
    const delta = summary.deltaFromTarget;
    return (
      `${dayName(d)}: ${slots.map((s) => `${s.mealType.toLowerCase()} «${s.recipe.title}» (${kcal(s.calories.perServing)})`).join(', ')}` +
      ` → ${kcal(summary.caloriesPerPerson)} a persona` +
      (target && delta !== null ? ` (${delta > 0 ? '+' : '−'}${Math.abs(Math.round(delta))} rispetto al target di ${target})` : '') +
      (summary.hasEstimates ? ', include stime' : '')
    );
  };

  if (days.length && !wholeWeek) return reply('plan_status', days.map(describeDay).join('\n'));

  const planned = week.calories.days.filter((d) => d.mealsPlanned > 0);
  if (!planned.length) {
    return reply('plan_status', 'Il planner di questa settimana è vuoto. Vuoi che ti proponga dei pasti? Scrivimi ad esempio «organizzami pranzo e cena da lunedì a venerdì».');
  }
  const free = 21 - week.slots.filter((s) => ['Colazione', 'Pranzo', 'Cena'].includes(s.mealType)).length;
  return reply(
    'plan_status',
    `Settimana dal ${week.weekStart}:\n${planned.map((d) => describeDay(d.dayIndex)).join('\n')}\n\n` +
      `Media: ${kcal(week.calories.week.averagePerPlannedDay)} al giorno a persona sui ${planned.length} giorni pianificati. ` +
      `Restano ${free} slot liberi tra colazioni, pranzi e cene.`,
  );
}

async function shopping(ctx: AssistantContext): Promise<AssistantReply> {
  const listData = await ctx.loadShoppingList();
  if (!listData.totals.items) {
    return reply('shopping', 'La lista della spesa è vuota perché non ci sono pasti nel planner di questa settimana.');
  }
  const lines = listData.aisles.map(
    (a) =>
      `${a.aisle}: ${a.items
        .slice(0, 5)
        .map((i) => `${i.name} ${formatIngredientAmount(i.quantity, i.unit)}${i.checked ? ' ✓' : ''}`)
        .join(', ')}${a.items.length > 5 ? ` e altri ${a.items.length - 5}` : ''}`,
  );
  return reply(
    'shopping',
    `Per i pasti di questa settimana ti servono ${listData.totals.items} ingredienti (${listData.totals.checked} già spuntati):\n${lines.join('\n')}\n\n` +
      'Le quantità tengono conto delle porzioni di ogni pasto. La lista completa, da spuntare, è nella sezione Lista Spesa.',
  );
}

function search(
  message: string,
  recipes: RecipeWithRelations[],
  limits: ReturnType<typeof extractLimits>,
  prefs: ReturnType<typeof extractPreferences>,
): AssistantReply | null {
  const t = normalizeText(message);
  const ingredients = matchIngredients(message, recipes);
  let categories = extractCategories(message, true);
  // "cene vegetariane", "idee per pranzo": il pasto restringe le categorie.
  if (!categories.length) {
    const meals = extractMealTypes(message);
    const byMeal: Partial<Record<MealTypeName, string[]>> = {
      Colazione: ['Colazione'],
      Pranzo: ['Primi', 'Secondi', 'Altro'],
      Cena: ['Primi', 'Secondi', 'Altro'],
      Snack: ['Snack', 'Lievitati', 'Dolci'],
    };
    categories = [...new Set(meals.flatMap((m) => byMeal[m] ?? []))];
  }
  // I tag già coperti da una preferenza ("veloci" → tag "Veloce < 20 min") non
  // diventano un filtro aggiuntivo: la preferenza ordina, non esclude.
  const tags = matchTags(message, recipes).filter(
    (tag) => !(prefs.quick && /veloc|rapid/i.test(tag)) && !(prefs.light && /legger|light/i.test(tag)) && !(prefs.vegetarian && /vegetarian/i.test(tag)),
  );
  const hasFilters =
    ingredients.length || categories.length || tags.length || limits.maxKcal || limits.maxMinutes || prefs.light || prefs.quick || prefs.vegetarian || prefs.hearty;
  if (!hasFilters && !/\b(ricette|tutte le ricette|che ricette|quali ricette|elenco)\b/.test(t)) return null;

  const ingKeys = ingredients.map(normalizeText);
  const hasIngredient = (r: RecipeWithRelations, key: string) => r.ingredients.some((i) => normalizeText(i.name) === key);

  let pool = recipes.filter(
    (r) =>
      (!ingKeys.length || ingKeys.some((k) => hasIngredient(r, k))) &&
      (!categories.length || categories.includes(r.category)) &&
      (!tags.length || tags.every((tag) => r.tags.includes(tag))) &&
      (limits.maxKcal === null || (r.caloriesPerServing !== null && r.caloriesPerServing <= limits.maxKcal)) &&
      (limits.maxMinutes === null || minutes(r) <= limits.maxMinutes) &&
      (!prefs.vegetarian || !r.ingredients.some((i) => /pollo|tacchino|manzo|maiale|salmone|tonno|pesce|gamber|prosciutto|pancetta|guanciale|carne/.test(i.name.toLowerCase()))),
  );

  // Ordinamento: più ingredienti richiesti contenuti, poi leggerezza o velocità.
  pool.sort((a, b) => {
    const ia = ingKeys.filter((k) => hasIngredient(a, k)).length;
    const ib = ingKeys.filter((k) => hasIngredient(b, k)).length;
    if (ia !== ib) return ib - ia;
    if (prefs.light) return (a.caloriesPerServing ?? 1e9) - (b.caloriesPerServing ?? 1e9);
    if (prefs.hearty) return (b.caloriesPerServing ?? 0) - (a.caloriesPerServing ?? 0);
    if (prefs.quick) return minutes(a) - minutes(b);
    return a.title.localeCompare(b.title, 'it');
  });

  const criteria = [
    ingredients.length && `con ${list(ingredients.map((i) => i.toLowerCase()))}`,
    categories.length && `tra ${list(categories.map((c) => c.toLowerCase()))}`,
    tags.length && `con tag ${list(tags)}`,
    limits.maxKcal && `sotto ${limits.maxKcal} kcal a porzione`,
    limits.maxMinutes && `pronte in ${limits.maxMinutes} minuti`,
    prefs.light && !limits.maxKcal && 'più leggere',
    prefs.quick && !limits.maxMinutes && 'più veloci',
    prefs.vegetarian && 'vegetariane',
  ].filter(Boolean) as string[];
  const label = criteria.length ? criteria.join(', ') : 'nel tuo ricettario';

  if (!pool.length) {
    const closest = [...recipes]
      .sort((a, b) => (prefs.light || limits.maxKcal ? (a.caloriesPerServing ?? 1e9) - (b.caloriesPerServing ?? 1e9) : minutes(a) - minutes(b)))
      .slice(0, 3);
    return reply(
      'search',
      `Nel tuo ricettario non ci sono ricette ${label}. Le più vicine che hai:\n${closest.map(recipeLine).join('\n')}`,
    );
  }

  pool = pool.slice(0, 6);
  return reply('search', `Ricette ${label} (${pool.length}):\n${pool.map(recipeLine).join('\n')}`);
}

function unknownDish(message: string, recipes: RecipeWithRelations[]): AssistantReply {
  const dish = dishWords(message);
  const similar = recipes
    .map((r) => ({ r, s: similarity(message, r) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 3)
    .map((x) => x.r);
  return reply(
    'unknown_dish',
    `«${dish}» non è nel tuo ricettario, e lavoro solo con le ricette che hai salvato.` +
      (similar.length
        ? `\n\nLe più simili che hai:\n${similar.map(recipeLine).join('\n')}`
        : '\n\nNon ho ricette simili: se vuoi, aggiungila con "Nuova ricetta" e potrò inserirla nel planner e calcolarne le kcal.'),
  );
}
