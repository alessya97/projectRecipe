import { Router } from 'express';
import { currentUserId } from '../../middleware/session';
import { CreateRecipeInput, IdParam, ListRecipesQuery, ScaleQuery, UpdateRecipeInput } from './recipe.schemas';
import * as recipes from './recipe.service';

export const recipeRouter = Router();

recipeRouter.get('/', async (req, res) => {
  res.json(await recipes.listRecipes(currentUserId(req), ListRecipesQuery.parse(req.query)));
});

recipeRouter.post('/', async (req, res) => {
  const recipe = await recipes.createRecipe(currentUserId(req), CreateRecipeInput.parse(req.body));
  res.status(201).json(recipe);
});

recipeRouter.get('/:id', async (req, res) => {
  const { id } = IdParam.parse(req.params);
  res.json(await recipes.getRecipe(currentUserId(req), id));
});

recipeRouter.patch('/:id', async (req, res) => {
  const { id } = IdParam.parse(req.params);
  res.json(await recipes.updateRecipe(currentUserId(req), id, UpdateRecipeInput.parse(req.body)));
});

recipeRouter.delete('/:id', async (req, res) => {
  const { id } = IdParam.parse(req.params);
  await recipes.deleteRecipe(currentUserId(req), id);
  res.status(204).end();
});

/** Ingredienti e kcal scalati su N porzioni. */
recipeRouter.get('/:id/scale', async (req, res) => {
  const { id } = IdParam.parse(req.params);
  const { servings } = ScaleQuery.parse(req.query);
  res.json(await recipes.scaleRecipe(currentUserId(req), id, servings));
});

/** Ricalcolo deterministico dalla tabella nutrizionale. */
recipeRouter.post('/:id/calories/recalculate', async (req, res) => {
  const { id } = IdParam.parse(req.params);
  res.json(await recipes.recalculateCalories(currentUserId(req), id));
});
