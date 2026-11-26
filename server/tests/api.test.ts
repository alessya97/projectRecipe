import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { after, before, describe, test } from 'node:test';
import { createApp } from '../app';
import { prisma } from '../lib/prisma';
import { mondayOf, toIsoDate } from '../lib/week';
import { ProposalSchema, buildActions } from '../modules/chat/chat.actions';
import { recipeInclude } from '../modules/recipes/recipe.service';

let server: Server;
let baseUrl: string;

/** Client HTTP minimale con cookie di sessione (come un browser). */
function client() {
  let cookie = '';
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(`${baseUrl}/api${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
  };
}

const PASSWORD = 'password123';
const week = toIsoDate(mondayOf(new Date()));

const recipeInput = {
  title: 'Pollo e riso',
  category: 'Secondi',
  baseServings: 2,
  prepTimeMinutes: 10,
  cookTimeMinutes: 20,
  tags: ['Meal Prep', 'Meal Prep'],
  ingredients: [
    { name: 'Petto di pollo', quantity: 300, unit: 'g', aisle: 'Pesce & Carne' },
    { name: 'Riso basmati', quantity: 160, unit: 'g', aisle: 'Dispensa' },
    { name: 'Olio extravergine', quantity: 1, unit: 'cucchiaio', aisle: 'Dispensa' },
  ],
  steps: ['Cuoci il riso.', 'Cuoci il pollo.'],
};

before(async () => {
  await prisma.user.deleteMany({});
  server = createApp().listen(0);
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server.close();
  await prisma.$disconnect();
});

describe('auth', () => {
  test('registrazione, sessione cookie, login errato', async () => {
    const api = client();
    const reg = await api('POST', '/auth/register', { email: 'Anna@Example.com', password: PASSWORD, withSampleData: false });
    assert.equal(reg.status, 201);
    assert.equal(reg.body.user.email, 'anna@example.com');
    assert.match(reg.headers.get('set-cookie') ?? '', /mensa_session=.*HttpOnly/i);

    assert.equal((await api('GET', '/auth/me')).status, 200);
    assert.equal((await api('POST', '/auth/register', { email: 'anna@example.com', password: PASSWORD })).status, 409);

    const bad = await client()('POST', '/auth/login', { email: 'anna@example.com', password: 'sbagliata1' });
    assert.equal(bad.status, 401);
    assert.equal(bad.body.error.code, 'INVALID_CREDENTIALS');
  });

  test('senza sessione → 401; body non JSON → 415; input invalido → 400 con dettagli', async () => {
    const anon = client();
    assert.equal((await anon('GET', '/recipes')).status, 401);
    assert.equal((await anon('POST', '/auth/login', 'email=x', { 'Content-Type': 'application/x-www-form-urlencoded' })).status, 415);
    const weak = await anon('POST', '/auth/register', { email: 'x@y.it', password: 'corta' });
    assert.equal(weak.status, 400);
    assert.equal(weak.body.error.code, 'VALIDATION_ERROR');
    assert.ok(weak.body.error.details.some((d: { path: string }) => d.path === 'password'));
  });
});

describe('ricette, kcal e isolamento', () => {
  const alice = client();
  const bob = client();
  let recipeId = '';

  before(async () => {
    await alice('POST', '/auth/register', { email: 'alice@test.it', password: PASSWORD, withSampleData: false });
    await bob('POST', '/auth/register', { email: 'bob@test.it', password: PASSWORD, withSampleData: false });
  });

  test('creazione con calcolo kcal automatico', async () => {
    const res = await alice('POST', '/recipes', recipeInput);
    assert.equal(res.status, 201);
    recipeId = res.body.id;
    assert.deepEqual(res.body.tags, ['Meal Prep']); // duplicati rimossi
    // 300 g pollo (330) + 160 g riso (568) + 13.8 g olio (122) = 1020 → 510/porz.
    assert.equal(res.body.calories.source, 'calculated');
    assert.equal(res.body.calories.coverage, 1);
    assert.equal(res.body.calories.perServing, 510);
  });

  test('ingrediente sconosciuto → stima parziale; override manuale per ingrediente e ricetta', async () => {
    const withUnknown = await alice('PATCH', `/recipes/${recipeId}`, {
      ingredients: [...recipeInput.ingredients, { name: 'Salsa segreta della nonna', quantity: 2, unit: 'cucchiai' }],
    });
    assert.equal(withUnknown.body.calories.source, 'estimated');
    assert.deepEqual(withUnknown.body.calories.missingIngredients, ['Salsa segreta della nonna']);
    assert.equal(withUnknown.body.calories.coverage, 0.75);

    const withManualIngredient = await alice('PATCH', `/recipes/${recipeId}`, {
      ingredients: [...recipeInput.ingredients, { name: 'Salsa segreta della nonna', quantity: 2, unit: 'cucchiai', calories: 60 }],
    });
    assert.equal(withManualIngredient.body.calories.source, 'calculated');
    assert.equal(withManualIngredient.body.calories.perServing, 540);

    // Modificare solo il titolo NON perde il valore manuale dell'ingrediente.
    const renamed = await alice('PATCH', `/recipes/${recipeId}`, { title: 'Pollo, riso e salsa' });
    assert.equal(renamed.body.calories.perServing, 540);

    const manual = await alice('PATCH', `/recipes/${recipeId}`, { manualCaloriesPerServing: 450 });
    assert.equal(manual.body.calories.source, 'manual');
    assert.equal(manual.body.calories.total, 900);
    const cleared = await alice('PATCH', `/recipes/${recipeId}`, { manualCaloriesPerServing: null });
    assert.equal(cleared.body.calories.source, 'calculated');
  });

  test('cambio porzioni base → kcal/porzione ricalcolate; scala porzioni', async () => {
    const res = await alice('PATCH', `/recipes/${recipeId}`, { baseServings: 4 });
    assert.equal(res.body.calories.perServing, 270);
    const scaled = await alice('GET', `/recipes/${recipeId}/scale?servings=8`);
    assert.equal(scaled.body.factor, 2);
    assert.equal(scaled.body.ingredients[0].quantity, 600);
    assert.equal(scaled.body.calories.total, 2160);
    await alice('PATCH', `/recipes/${recipeId}`, { baseServings: 2 });
  });

  test('ricerca e filtri', async () => {
    const byIngredient = await alice('GET', '/recipes?q=basmati');
    assert.equal(byIngredient.body.total, 1);
    const tooLight = await alice('GET', '/recipes?maxCaloriesPerServing=100');
    assert.equal(tooLight.body.total, 0);
  });

  test('un altro utente non vede né modifica le ricette (404, non 403)', async () => {
    assert.equal((await bob('GET', `/recipes/${recipeId}`)).status, 404);
    assert.equal((await bob('PATCH', `/recipes/${recipeId}`, { title: 'hack' })).status, 404);
    assert.equal((await bob('DELETE', `/recipes/${recipeId}`)).status, 404);
    assert.equal((await bob('GET', '/recipes')).body.total, 0);
  });

  test('un altro utente non può usare la ricetta nel proprio planner', async () => {
    const res = await bob('PUT', `/planner/weeks/${week}/slots`, {
      day: 'Lunedì',
      mealType: 'Pranzo',
      recipeId,
      servings: 2,
    });
    assert.equal(res.status, 422);
    assert.deepEqual(res.body.error.details.missingRecipeIds, [recipeId]);
  });

  test('anche il DB rifiuta uno slot con ricetta di un altro utente (FK composita)', async () => {
    const bobUser = await prisma.user.findUniqueOrThrow({ where: { email: 'bob@test.it' } });
    const plan = await prisma.mealPlan.create({ data: { userId: bobUser.id, weekStart: mondayOf(new Date()) } });
    await assert.rejects(
      prisma.mealPlanSlot.create({
        data: { userId: bobUser.id, mealPlanId: plan.id, dayIndex: 0, mealType: 'Cena', recipeId, servings: 1 },
      }),
    );
    await prisma.mealPlan.delete({ where: { id: plan.id } });
  });

  describe('planner', () => {
    let slotId = '';

    test('assegna slot e aggrega kcal per giorno e settimana', async () => {
      await alice('PATCH', '/auth/me', { dailyCalorieTarget: 2000 });
      const res = await alice('PUT', `/planner/weeks/${week}/slots`, {
        day: 'Lunedì',
        mealType: 'Pranzo',
        recipeId,
        servings: 2,
      });
      assert.equal(res.status, 200);
      slotId = res.body.slots[0].id;
      // La ricetta ora include la salsa con kcal manuali: 540 kcal/porzione.
      assert.equal(res.body.slots[0].calories.total, 1080);
      const monday = res.body.calories.days[0];
      assert.equal(monday.caloriesPerPerson, 540);
      assert.equal(monday.caloriesCooked, 1080);
      assert.equal(monday.deltaFromTarget, -1460);
      assert.equal(res.body.calories.week.plannedDays, 1);
    });

    test('"current" e qualsiasi data vengono normalizzate al lunedì', async () => {
      const current = await alice('GET', '/planner/weeks/current');
      assert.equal(current.body.weekStart, week);
      const sunday = new Date(`${week}T00:00:00Z`);
      sunday.setUTCDate(sunday.getUTCDate() + 6);
      assert.equal((await alice('GET', `/planner/weeks/${toIsoDate(sunday)}`)).body.slots.length, 1);
      assert.equal((await alice('GET', '/planner/weeks/2026-02-30')).status, 400);
    });

    test('spostamento: conflitto 409, poi swap', async () => {
      const other = await alice('POST', '/recipes', { ...recipeInput, title: 'Riso in bianco', ingredients: [recipeInput.ingredients[1]] });
      await alice('PUT', `/planner/weeks/${week}/slots`, { day: 'Martedì', mealType: 'Cena', recipeId: other.body.id, servings: 1 });

      const blocked = await alice('PATCH', `/planner/slots/${slotId}`, { day: 'Martedì', mealType: 'Cena' });
      assert.equal(blocked.status, 409);

      const swapped = await alice('PATCH', `/planner/slots/${slotId}`, { day: 'Martedì', mealType: 'Cena', onConflict: 'swap' });
      assert.equal(swapped.status, 200);
      const byPos = Object.fromEntries(swapped.body.slots.map((s: any) => [`${s.day}-${s.mealType}`, s.recipe.title]));
      assert.equal(byPos['Lunedì-Pranzo'], 'Riso in bianco');
      assert.equal(byPos['Martedì-Cena'], 'Pollo, riso e salsa');
    });

    test('lista della spesa: scala porzioni e somma unità compatibili', async () => {
      // Il pollo-riso (base 2) è in un solo slot da 2 porzioni → 160 g riso;
      // "Riso in bianco" (base 2, 160 g riso) in uno slot da 1 → 80 g. Totale 240 g.
      const res = await alice('GET', `/planner/weeks/${week}/shopping-list`);
      const items = res.body.aisles.flatMap((a: any) => a.items);
      const riso = items.find((i: any) => i.name === 'Riso basmati');
      assert.equal(riso.quantity, 240);
      assert.equal(riso.unit, 'g');
      assert.deepEqual(riso.recipes.sort(), ['Pollo, riso e salsa', 'Riso in bianco']);

      const check = await alice('PUT', `/planner/weeks/${week}/shopping-list/checks`, { itemKey: riso.key, checked: true });
      assert.equal(check.status, 200);
      const again = await alice('GET', `/planner/weeks/${week}/shopping-list`);
      assert.equal(again.body.totals.checked, 1);
    });

    test('meal prep calcolato a regole dal planner', async () => {
      const res = await alice('GET', `/planner/weeks/${week}/meal-prep`);
      assert.equal(res.status, 200);
      assert.ok(res.body.sharedIngredients.some((s: any) => s.name === 'Riso basmati'));
      assert.ok(res.body.timeline.length > 0);
    });

    test('eliminare una ricetta rimuove i suoi slot (cascade)', async () => {
      const tmp = await alice('POST', '/recipes', { ...recipeInput, title: 'Temporanea' });
      await alice('PUT', `/planner/weeks/${week}/slots`, { day: 'Venerdì', mealType: 'Cena', recipeId: tmp.body.id, servings: 1 });
      assert.equal((await alice('DELETE', `/recipes/${tmp.body.id}`)).status, 204);
      const w = await alice('GET', `/planner/weeks/${week}`);
      assert.ok(!w.body.slots.some((s: any) => s.day === 'Venerdì'));
    });
  });

  describe('chat', () => {
    let sessionId = '';

    test('assistente locale: risponde con i dati del ricettario e salva la conversazione', async () => {
      sessionId = (await alice('POST', '/chat/sessions', {})).body.id;
      const send = async (content: string) => {
        const res = await alice('POST', `/chat/sessions/${sessionId}/messages`, { content });
        assert.equal(res.status, 201);
        assert.equal(res.body.assistantMessage.degraded, false);
        return res.body.assistantMessage;
      };

      // Ricerca ordinata per kcal.
      const light = await send('Quali sono i piatti più leggeri?');
      assert.ok(light.content.indexOf('Riso in bianco') < light.content.indexOf('Pollo, riso e salsa'));
      assert.deepEqual(light.actions, []);

      // Scheda ricetta con kcal reali.
      const info = await send('Quante calorie ha il pollo, riso e salsa?');
      assert.match(info.content, /540 kcal\/porz\./);

      // Proposta di pasti → azione applicabile con una ricetta dell'utente.
      const plan = await send('Organizzami la cena di mercoledì');
      assert.equal(plan.actions[0].type, 'apply_weekly_plan');
      assert.deepEqual(
        plan.actions[0].meals.map((m: any) => `${m.day} ${m.mealType}`),
        ['Mercoledì Cena'],
      );

      // Rimozione di un pasto esistente.
      const removal = await send('Togli la cena di martedì');
      assert.equal(removal.actions[0].type, 'update_plan_slot');
      assert.equal(removal.actions[0].operation, 'remove');

      // Alleggerimento calcolato sugli ingredienti (nessun ingrediente esterno).
      const lighter = await send('Come posso alleggerire il pollo riso e salsa?');
      const adj = lighter.actions[0];
      assert.equal(adj.type, 'suggest_ingredient_or_recipe_adjustment');
      assert.ok(adj.calories.perServingAfter < adj.calories.perServingBefore);

      // Piatti assenti e domande fuori tema: niente invenzioni.
      assert.match((await send('Dammi la ricetta della carbonara')).content, /non è nel tuo ricettario/);
      assert.match((await send('Chi ha vinto i mondiali del 2006?')).content, /Posso aiutarti solo con il tuo ricettario/);

      const session = await alice('GET', `/chat/sessions/${sessionId}`);
      assert.equal(session.body.messages.length, 14);
      assert.equal(session.body.session.title, 'Quali sono i piatti più leggeri?');
      assert.equal((await bob('GET', `/chat/sessions/${sessionId}`)).status, 404);
    });

    test('buildActions scarta ID inventati e ingredienti inesistenti; applica con lock anti doppio-click', async () => {
      const aliceUser = await prisma.user.findUniqueOrThrow({ where: { email: 'alice@test.it' } });
      const recipes = await prisma.recipe.findMany({ where: { userId: aliceUser.id }, include: recipeInclude });
      const pollo = recipes.find((r) => r.title.startsWith('Pollo'))!;

      const ai = ProposalSchema.parse({
        reply: 'Ecco una proposta.',
        weeklyPlan: {
          replaceExisting: false,
          meals: [
            { day: 'Mercoledì', mealType: 'Cena', recipeId: pollo.id, servings: 2 },
            { day: 'Giovedì', mealType: 'Cena', recipeId: '00000000-0000-0000-0000-000000000000', servings: 2 },
          ],
        },
        recipeAdjustments: [
          {
            recipeId: pollo.id,
            rationale: 'Meno grassi.',
            changes: [
              { op: 'remove', ingredientName: 'Olio extravergine' },
              { op: 'remove', ingredientName: 'Burro' },
              // Ingrediente che non compare in nessuna ricetta del catalogo → scartato.
              { op: 'add', newName: 'Tofu affumicato', quantity: 100, unit: 'g', aisle: 'Altro' },
            ],
          },
        ],
      });
      const { actions, warnings } = buildActions(ai, { weekStart: week, recipes });
      assert.equal(actions.length, 2);
      assert.equal(warnings.length, 3); // ID inventato + "Burro" non presente + ingrediente fuori catalogo
      assert.ok(warnings.some((w) => w.includes('Tofu affumicato')));
      const plan = actions.find((a) => a.type === 'apply_weekly_plan')!;
      assert.equal(plan.type === 'apply_weekly_plan' && plan.meals.length, 1);
      const adj = actions.find((a) => a.type === 'suggest_ingredient_or_recipe_adjustment')!;
      assert.ok(adj.type === 'suggest_ingredient_or_recipe_adjustment' && adj.calories.perServingAfter! < adj.calories.perServingBefore!);

      const msg = await prisma.chatMessage.create({
        data: { userId: aliceUser.id, sessionId, role: 'assistant', content: ai.reply, actions },
      });

      const applied = await alice('POST', `/chat/messages/${msg.id}/actions/${plan.id}/apply`);
      assert.equal(applied.status, 200);
      assert.ok(applied.body.week.slots.some((s: any) => s.day === 'Mercoledì' && s.mealType === 'Cena'));
      assert.equal(applied.body.message.actions.find((a: any) => a.id === plan.id).status, 'applied');

      assert.equal((await alice('POST', `/chat/messages/${msg.id}/actions/${plan.id}/apply`)).status, 409);
      assert.equal((await bob('POST', `/chat/messages/${msg.id}/actions/${adj.id}/apply`)).status, 404);

      const adjusted = await alice('POST', `/chat/messages/${msg.id}/actions/${adj.id}/apply`);
      assert.equal(adjusted.status, 200);
      assert.ok(!adjusted.body.recipe.ingredients.some((i: any) => i.name === 'Olio extravergine'));
    });
  });
});

describe('health', () => {
  test('riporta stato DB e assistente', async () => {
    const res = await client()('GET', '/health');
    assert.deepEqual(res.body, { ok: true, database: 'ok', assistant: 'local' });
  });
});
