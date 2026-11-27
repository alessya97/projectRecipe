import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  calculateIngredientCalories,
  findFood,
  summarizeRecipeCalories,
  toBaseUnit,
} from '../modules/nutrition/calories';
import { formatIngredientAmount, normalizeIngredientUnit } from '../../src/utils/units';

describe('tabella nutrizionale', () => {
  test('sceglie la voce più specifica', () => {
    assert.equal(findFood('Lenticchie rosse o marroni cotte')?.name, 'Lenticchie cotte');
    assert.equal(findFood('Lenticchie rosse')?.name, 'Lenticchie secche');
    assert.equal(findFood('Trofie fresche')?.name, 'Pasta fresca');
    assert.equal(findFood('Olio extravergine d’oliva')?.name, "Olio d'oliva");
    assert.equal(findFood('Fagiolini verdi')?.name, 'Fagiolini'); // non "Fagioli"
  });

  test('ingrediente sconosciuto → unknown, mai inventato', () => {
    const r = calculateIngredientCalories('Polvere di drago', 10, 'g');
    assert.equal(r.calories, null);
    assert.equal(r.source, 'unknown');
  });
});

describe('conversione unità', () => {
  test('massa, volume con densità, pezzi e unità specifiche', () => {
    assert.equal(calculateIngredientCalories('Riso', 0.1, 'kg').calories, 355);
    assert.equal(calculateIngredientCalories('Olio extravergine', 10, 'ml').calories, 81.3); // 0.92 g/ml
    assert.equal(calculateIngredientCalories('Uova', 2, 'pz').calories, 157.3); // 55 g/uovo
    assert.equal(calculateIngredientCalories('Sedano', 1, 'gambo').grams, 40);
    assert.equal(calculateIngredientCalories('Olio', 1, 'cucchiaio').grams, 13.8);
  });

  test('q.b. e unità non convertibili restano unknown', () => {
    assert.equal(calculateIngredientCalories('Sale', null, 'q.b.').source, 'unknown');
    assert.equal(calculateIngredientCalories('Sale', 2, 'pizzichi').calories, 0);
    assert.equal(calculateIngredientCalories('Farina', 2, 'pz').source, 'unknown');
  });

  test('toBaseUnit normalizza kg→g, l→ml, pezzi→pz', () => {
    assert.deepEqual(toBaseUnit(1.5, 'kg'), { quantity: 1500, unit: 'g', kind: 'mass' });
    assert.deepEqual(toBaseUnit(2, 'cucchiai'), { quantity: 30, unit: 'ml', kind: 'volume' });
    assert.deepEqual(toBaseUnit(3, 'pezzi'), { quantity: 3, unit: 'pz', kind: 'count' });
  });
});

describe('unità q.b. / pizzico', () => {
  test('normalizzazione e formattazione', () => {
    assert.equal(normalizeIngredientUnit('QB'), 'q.b.');
    assert.equal(normalizeIngredientUnit('Quanto basta'), 'q.b.');
    assert.equal(normalizeIngredientUnit('q.b'), 'q.b.');
    assert.equal(normalizeIngredientUnit('pizzichi'), 'pizzico');
    assert.equal(normalizeIngredientUnit('grammi'), 'g');
    assert.equal(normalizeIngredientUnit('rametti'), 'rametti');
    assert.equal(formatIngredientAmount(null, 'q.b.'), 'q.b.');
    assert.equal(formatIngredientAmount(2, 'pizzico'), '2 pizzichi');
    assert.equal(formatIngredientAmount(1, 'cucchiaio'), '1 cucchiaio');
    assert.equal(formatIngredientAmount(0.5, 'kg'), '0,5 kg');
  });
});

describe('riepilogo kcal ricetta', () => {
  const calc = (calories: number | null, src: 'calculated' | 'estimated' | 'manual' | 'unknown' = 'calculated') => ({
    calories,
    caloriesSource: src,
  });

  test('tutti calcolati → calculated', () => {
    const s = summarizeRecipeCalories([calc(400), calc(200)], 2, null);
    assert.deepEqual(s, { totalCalories: 600, caloriesPerServing: 300, caloriesSource: 'calculated', caloriesCoverage: 1 });
  });

  test('copertura parziale → estimated con coverage < 1', () => {
    const s = summarizeRecipeCalories([calc(400), calc(null, 'unknown')], 2, null);
    assert.equal(s.caloriesSource, 'estimated');
    assert.equal(s.caloriesCoverage, 0.5);
  });

  test('stima AI → estimated', () => {
    assert.equal(summarizeRecipeCalories([calc(400), calc(50, 'estimated')], 1, null).caloriesSource, 'estimated');
  });

  test('override manuale vince sempre', () => {
    const s = summarizeRecipeCalories([calc(400)], 4, 350);
    assert.equal(s.caloriesSource, 'manual');
    assert.equal(s.totalCalories, 1400);
  });

  test('q.b. e pizzico senza kcal note non abbassano la copertura', () => {
    const s = summarizeRecipeCalories(
      [
        { ...calc(400), unit: 'g' },
        { ...calc(null, 'unknown'), unit: 'q.b.' },
        { ...calc(null, 'unknown'), unit: 'pizzico' },
      ],
      2,
      null,
    );
    assert.equal(s.caloriesSource, 'calculated');
    assert.equal(s.caloriesCoverage, 1);
    assert.equal(s.caloriesPerServing, 200);
  });

  test('nessun dato → unknown e valori null', () => {
    const s = summarizeRecipeCalories([calc(null, 'unknown')], 2, null);
    assert.equal(s.caloriesSource, 'unknown');
    assert.equal(s.caloriesPerServing, null);
  });
});
