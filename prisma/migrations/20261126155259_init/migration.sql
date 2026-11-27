-- CreateEnum
CREATE TYPE "CaloriesSource" AS ENUM ('calculated', 'estimated', 'manual', 'unknown');

-- CreateEnum
CREATE TYPE "MealType" AS ENUM ('Colazione', 'Pranzo', 'Cena', 'Snack', 'Prep');

-- CreateEnum
CREATE TYPE "ChatRole" AS ENUM ('user', 'assistant');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "displayName" TEXT,
    "dailyCalorieTarget" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Recipe" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "category" VARCHAR(40) NOT NULL,
    "baseServings" INTEGER NOT NULL,
    "prepTimeMinutes" INTEGER NOT NULL DEFAULT 0,
    "cookTimeMinutes" INTEGER NOT NULL DEFAULT 0,
    "tags" TEXT[],
    "mealPrepNotes" TEXT NOT NULL DEFAULT '',
    "imageUrl" TEXT,
    "caloriesPerServing" DOUBLE PRECISION,
    "totalCalories" DOUBLE PRECISION,
    "caloriesSource" "CaloriesSource" NOT NULL DEFAULT 'unknown',
    "caloriesCoverage" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "manualCaloriesPerServing" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Recipe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecipeIngredient" (
    "id" UUID NOT NULL,
    "recipeId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "unit" VARCHAR(24) NOT NULL,
    "aisle" VARCHAR(40) NOT NULL,
    "calories" DOUBLE PRECISION,
    "caloriesSource" "CaloriesSource" NOT NULL DEFAULT 'unknown',

    CONSTRAINT "RecipeIngredient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecipeStep" (
    "id" UUID NOT NULL,
    "recipeId" UUID NOT NULL,
    "stepNumber" INTEGER NOT NULL,
    "instruction" TEXT NOT NULL,

    CONSTRAINT "RecipeStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MealPlan" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "weekStart" DATE NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MealPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MealPlanSlot" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "mealPlanId" UUID NOT NULL,
    "dayIndex" INTEGER NOT NULL,
    "mealType" "MealType" NOT NULL,
    "recipeId" UUID NOT NULL,
    "servings" INTEGER NOT NULL,
    "notes" TEXT,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MealPlanSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShoppingItemCheck" (
    "mealPlanId" UUID NOT NULL,
    "itemKey" VARCHAR(200) NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShoppingItemCheck_pkey" PRIMARY KEY ("mealPlanId","itemKey")
);

-- CreateTable
CREATE TABLE "ChatSession" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChatSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatMessage" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "role" "ChatRole" NOT NULL,
    "content" TEXT NOT NULL,
    "actions" JSONB NOT NULL DEFAULT '[]',
    "degraded" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Recipe_userId_updatedAt_idx" ON "Recipe"("userId", "updatedAt" DESC);

-- CreateIndex
CREATE INDEX "Recipe_userId_category_idx" ON "Recipe"("userId", "category");

-- CreateIndex
CREATE UNIQUE INDEX "Recipe_id_userId_key" ON "Recipe"("id", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "RecipeIngredient_recipeId_position_key" ON "RecipeIngredient"("recipeId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "RecipeStep_recipeId_stepNumber_key" ON "RecipeStep"("recipeId", "stepNumber");

-- CreateIndex
CREATE UNIQUE INDEX "MealPlan_userId_weekStart_key" ON "MealPlan"("userId", "weekStart");

-- CreateIndex
CREATE UNIQUE INDEX "MealPlan_id_userId_key" ON "MealPlan"("id", "userId");

-- CreateIndex
CREATE INDEX "MealPlanSlot_recipeId_idx" ON "MealPlanSlot"("recipeId");

-- CreateIndex
CREATE INDEX "MealPlanSlot_userId_idx" ON "MealPlanSlot"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "MealPlanSlot_mealPlanId_dayIndex_mealType_key" ON "MealPlanSlot"("mealPlanId", "dayIndex", "mealType");

-- CreateIndex
CREATE INDEX "ChatSession_userId_updatedAt_idx" ON "ChatSession"("userId", "updatedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "ChatSession_id_userId_key" ON "ChatSession"("id", "userId");

-- CreateIndex
CREATE INDEX "ChatMessage_sessionId_createdAt_idx" ON "ChatMessage"("sessionId", "createdAt");

-- AddForeignKey
ALTER TABLE "Recipe" ADD CONSTRAINT "Recipe_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeIngredient" ADD CONSTRAINT "RecipeIngredient_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipe"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeStep" ADD CONSTRAINT "RecipeStep_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipe"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealPlan" ADD CONSTRAINT "MealPlan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealPlanSlot" ADD CONSTRAINT "MealPlanSlot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealPlanSlot" ADD CONSTRAINT "MealPlanSlot_mealPlanId_userId_fkey" FOREIGN KEY ("mealPlanId", "userId") REFERENCES "MealPlan"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealPlanSlot" ADD CONSTRAINT "MealPlanSlot_recipeId_userId_fkey" FOREIGN KEY ("recipeId", "userId") REFERENCES "Recipe"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShoppingItemCheck" ADD CONSTRAINT "ShoppingItemCheck_mealPlanId_fkey" FOREIGN KEY ("mealPlanId") REFERENCES "MealPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatSession" ADD CONSTRAINT "ChatSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_sessionId_userId_fkey" FOREIGN KEY ("sessionId", "userId") REFERENCES "ChatSession"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Vincoli di dominio non esprimibili nello schema Prisma
-- ---------------------------------------------------------------------------
ALTER TABLE "Recipe"
  ADD CONSTRAINT "Recipe_baseServings_check" CHECK ("baseServings" BETWEEN 1 AND 100),
  ADD CONSTRAINT "Recipe_times_check" CHECK ("prepTimeMinutes" >= 0 AND "cookTimeMinutes" >= 0),
  ADD CONSTRAINT "Recipe_calories_check" CHECK (
    ("caloriesPerServing" IS NULL OR "caloriesPerServing" >= 0) AND
    ("totalCalories" IS NULL OR "totalCalories" >= 0) AND
    ("manualCaloriesPerServing" IS NULL OR "manualCaloriesPerServing" >= 0) AND
    "caloriesCoverage" BETWEEN 0 AND 1
  );

ALTER TABLE "RecipeIngredient"
  ADD CONSTRAINT "RecipeIngredient_quantity_check" CHECK ("quantity" >= 0),
  ADD CONSTRAINT "RecipeIngredient_calories_check" CHECK ("calories" IS NULL OR "calories" >= 0);

ALTER TABLE "RecipeStep"
  ADD CONSTRAINT "RecipeStep_stepNumber_check" CHECK ("stepNumber" >= 1);

ALTER TABLE "MealPlanSlot"
  ADD CONSTRAINT "MealPlanSlot_dayIndex_check" CHECK ("dayIndex" BETWEEN 0 AND 6),
  ADD CONSTRAINT "MealPlanSlot_servings_check" CHECK ("servings" BETWEEN 1 AND 50);

ALTER TABLE "MealPlan"
  ADD CONSTRAINT "MealPlan_weekStart_monday_check" CHECK (EXTRACT(ISODOW FROM "weekStart") = 1);

ALTER TABLE "User"
  ADD CONSTRAINT "User_dailyCalorieTarget_check" CHECK ("dailyCalorieTarget" IS NULL OR "dailyCalorieTarget" BETWEEN 800 AND 6000);
