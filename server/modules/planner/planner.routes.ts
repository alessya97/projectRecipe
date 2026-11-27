import { Router } from 'express';
import { parseWeekParam } from '../../lib/week';
import { currentUserId } from '../../middleware/session';
import { getMealPrepPlan } from './mealPrep.service';
import {
  ApplyMealsInput,
  ShoppingCheckInput,
  SlotIdParam,
  UpdateSlotInput,
  UpdateWeekInput,
  UpsertSlotInput,
  WeekParam,
} from './planner.schemas';
import * as planner from './planner.service';
import { getShoppingList, setShoppingCheck } from './shopping.service';

export const plannerRouter = Router();

const week = (params: unknown) => parseWeekParam(WeekParam.parse(params).weekStart);

/** `:weekStart` = "current" oppure YYYY-MM-DD (normalizzata al lunedì). */
plannerRouter.get('/weeks/:weekStart', async (req, res) => {
  res.json(await planner.getWeek(currentUserId(req), week(req.params)));
});

plannerRouter.patch('/weeks/:weekStart', async (req, res) => {
  const { notes } = UpdateWeekInput.parse(req.body);
  res.json(await planner.updateWeekNotes(currentUserId(req), week(req.params), notes));
});

plannerRouter.delete('/weeks/:weekStart', async (req, res) => {
  res.json(await planner.clearWeek(currentUserId(req), week(req.params)));
});

plannerRouter.put('/weeks/:weekStart/slots', async (req, res) => {
  res.json(await planner.upsertSlot(currentUserId(req), week(req.params), UpsertSlotInput.parse(req.body)));
});

plannerRouter.post('/weeks/:weekStart/apply', async (req, res) => {
  res.json(await planner.applyMeals(currentUserId(req), week(req.params), ApplyMealsInput.parse(req.body)));
});

plannerRouter.get('/weeks/:weekStart/calories', async (req, res) => {
  const w = await planner.getWeek(currentUserId(req), week(req.params));
  res.json({ weekStart: w.weekStart, ...w.calories });
});

plannerRouter.get('/weeks/:weekStart/shopping-list', async (req, res) => {
  res.json(await getShoppingList(currentUserId(req), week(req.params)));
});

plannerRouter.put('/weeks/:weekStart/shopping-list/checks', async (req, res) => {
  const { itemKey, checked } = ShoppingCheckInput.parse(req.body);
  res.json(await setShoppingCheck(currentUserId(req), week(req.params), itemKey, checked));
});

/** Piano di meal prep / batch cooking calcolato a regole dal planner. */
plannerRouter.get('/weeks/:weekStart/meal-prep', async (req, res) => {
  res.json(await getMealPrepPlan(currentUserId(req), week(req.params)));
});

plannerRouter.patch('/slots/:slotId', async (req, res) => {
  const { slotId } = SlotIdParam.parse(req.params);
  res.json(await planner.updateSlot(currentUserId(req), slotId, UpdateSlotInput.parse(req.body)));
});

plannerRouter.delete('/slots/:slotId', async (req, res) => {
  const { slotId } = SlotIdParam.parse(req.params);
  res.json(await planner.deleteSlot(currentUserId(req), slotId));
});
