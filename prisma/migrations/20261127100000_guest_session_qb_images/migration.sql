-- Accesso libero: niente più password. Ogni browser riceve un utente ospite
-- anonimo (cookie di sessione); l'email diventa facoltativa.
ALTER TABLE "User" DROP COLUMN "passwordHash",
ALTER COLUMN "email" DROP NOT NULL;

-- Ingredienti "q.b." (quanto basta): quantità assente.
ALTER TABLE "RecipeIngredient" ALTER COLUMN "quantity" DROP NOT NULL;

-- Normalizza le varianti di q.b. / pizzico già salvate.
UPDATE "RecipeIngredient"
SET "unit" = 'q.b.', "quantity" = NULL
WHERE lower(regexp_replace("unit", '[^a-zA-Z]+', '', 'g')) IN ('qb', 'quantobasta', 'apiacere');

UPDATE "RecipeIngredient"
SET "unit" = 'pizzico'
WHERE lower(trim("unit")) IN ('pizzichi', 'un pizzico');

-- La quantità può mancare solo con "q.b.", e con "q.b." deve mancare.
ALTER TABLE "RecipeIngredient"
  ADD CONSTRAINT "RecipeIngredient_quantity_qb_check"
  CHECK (("unit" = 'q.b.') = ("quantity" IS NULL));

-- Foto caricate dagli utenti per le ricette.
CREATE TABLE "RecipeImage" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "mimeType" VARCHAR(40) NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecipeImage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RecipeImage_size_check" CHECK ("size" > 0 AND "size" <= 5242880)
);

CREATE INDEX "RecipeImage_userId_createdAt_idx" ON "RecipeImage"("userId", "createdAt");

ALTER TABLE "RecipeImage" ADD CONSTRAINT "RecipeImage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
