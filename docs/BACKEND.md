# Mensa — Backend

Backend di Mensa: ricettario personale con calcolo delle kcal, meal prep planner, lista della spesa e chatbot AI.

**Stack:** Node.js 22 · TypeScript · Express 5 · PostgreSQL · Prisma 7 · Zod 4 · sessione ospite anonima (JWT in cookie httpOnly, nessun login) · assistente conversazionale locale (nessun servizio AI esterno)

---

## 1. Architettura

```
Browser (React + Vite)
   │  fetch('/api/…', credentials: 'include')  ← cookie httpOnly `mensa_session`
   ▼
Express 5 (server/index.ts) ─── in sviluppo serve anche il frontend via Vite middleware
   │
   ├─ middleware: requestId + log · helmet · CORS (opz.) · rate limit · JSON-only · requireSession
   ├─ routes      → validano l'input con Zod, leggono userId dalla sessione
   ├─ services    → logica di dominio (kcal, planner, spesa, meal prep, chat)
   │      └─ chat/engine → assistente locale a regole sui dati dell'utente
   └─ Prisma → PostgreSQL (vincoli CHECK + FK composite per l'isolamento)
```

Ogni modulo segue lo schema **routes → service → Prisma**. I controller sono sottili. Le regole di business stanno nei service, e i service ricevono sempre `userId` come primo argomento.

```
server/
├── index.ts                 # bootstrap: app + Vite (dev) o file statici (prod), shutdown pulito
├── app.ts                   # createApp(): middleware e montaggio router (usato anche dai test)
├── config/env.ts            # variabili d'ambiente validate con Zod (fail-fast all'avvio)
├── lib/
│   ├── errors.ts            # AppError + helper (notFound, conflict, …)
│   ├── logger.ts            # log JSON con redazione di password/token/testo chat
│   ├── prisma.ts            # PrismaClient con adapter pg
│   └── week.ts              # giorni, pasti, normalizzazione settimana (lunedì)
├── middleware/
│   ├── session.ts           # sessione ospite: firma JWT, cookie, requireSession
│   ├── errorHandler.ts      # Zod / Prisma / AppError → formato errore unico
│   └── security.ts          # requestId, rate limit (api / nuove sessioni / chat), guard JSON anti-CSRF
├── modules/
│   ├── session/             # sessione ospite (accesso libero), profilo (target kcal)
│   ├── images/              # upload e lettura delle foto delle ricette
│   ├── recipes/             # CRUD, scala porzioni, ricalcolo e stima kcal, ricette di esempio
│   ├── nutrition/           # tabella alimenti (112 voci) + conversioni unità + aggregazione kcal
│   ├── planner/             # settimana/slot, kcal per giorno, lista spesa, meal prep
│   └── chat/                # sessioni, azioni strutturate, apply/dismiss
│       └── engine/          # assistente locale: nlu.ts (entità), assistant.ts (intenti), planProposal.ts
└── tests/                   # node:test — unit (kcal) + integrazione HTTP su DB di test
prisma/
├── schema.prisma            # modello dati
├── migrations/              # SQL versionato (incl. vincoli CHECK)
└── seed.ts                  # utente demo
src/api/client.ts            # client tipizzato per il frontend (tipi importati dal backend)
src/api/adapters.ts          # DTO dell'API ↔ tipi dei componenti UI
```

---

## 2. Schema database

```
User 1─* Recipe 1─* RecipeIngredient
  │        └────1─* RecipeStep
  ├──1─* MealPlan (1 per settimana) 1─* MealPlanSlot *─1 Recipe
  │                                 └─* ShoppingItemCheck
  └──1─* ChatSession 1─* ChatMessage (actions JSON, meta JSON)
```

| Tabella | Campi principali | Vincoli e indici |
|---|---|---|
| **User** | email? (unique, solo utente demo), displayName, dailyCalorieTarget — un utente ospite per browser | CHECK target 800–6000 |
| **RecipeImage** | userId, mimeType, size, data (bytea) | CHECK size ≤ 5 MB · idx (userId, createdAt) |
| **Recipe** | title, description, category, baseServings, prep/cookTimeMinutes, tags[], mealPrepNotes, imageUrl, **caloriesPerServing, totalCalories, caloriesSource, caloriesCoverage, manualCaloriesPerServing** | CHECK porzioni 1–100, kcal ≥ 0, coverage 0–1 · idx (userId, updatedAt), (userId, category) · unique (id, userId) |
| **RecipeIngredient** | position, name, quantity? (null = q.b.), unit, aisle, calories, caloriesSource | unique (recipeId, position) · CHECK quantity ≥ 0 · CHECK quantity null ⇔ unit = 'q.b.' |
| **RecipeStep** | stepNumber, instruction | unique (recipeId, stepNumber) |
| **MealPlan** | weekStart (date), notes | unique (userId, weekStart) · CHECK weekStart = lunedì |
| **MealPlanSlot** | dayIndex 0–6, mealType (Colazione/Pranzo/Cena/Snack/Prep), recipeId, servings, notes, isCompleted | unique (planId, dayIndex, mealType) · CHECK servings 1–50 |
| **ShoppingItemCheck** | mealPlanId, itemKey | PK (mealPlanId, itemKey) |
| **ChatSession** | title | idx (userId, updatedAt) |
| **ChatMessage** | role, content, actions (JSON), meta (JSON), degraded | idx (sessionId, createdAt) |

**Isolamento anche a livello di database.** Lo slot punta a ricetta e piano con chiavi esterne **composite** `(recipeId, userId) → Recipe(id, userId)`, e lo stesso vale per messaggio → sessione. Anche se un bug saltasse il controllo applicativo, PostgreSQL rifiuterebbe uno slot che usa la ricetta di un altro utente (c'è un test dedicato).

**Cancellazioni in cascata:** eliminare una ricetta rimuove i suoi slot dal planner; eliminare l'account rimuove tutti i dati dell'utente.

---

## 3. Calcolo delle kcal

1. **Per ingrediente**, in ordine di priorità:
   - `calories` passato dal client → `manual`;
   - tabella interna (match sulla voce più specifica + conversione dell'unità) → `calculated`;
   - valore manuale o stimato già presente sullo stesso ingrediente → conservato;
   - altrimenti → `unknown` (mai inventato).
2. **Conversioni:** g/kg/hg, ml/cl/dl/l (con densità: l'olio pesa 0,92 g/ml), cucchiaio 15 ml, cucchiaino 5 ml, `pz` (peso medio per alimento), unità specifiche (fetta, gambo, spicchio, rametto…). `q.b.` → nessuna quantità, kcal `unknown`. Gli ingredienti `q.b.`/`pizzico` senza kcal note **non** abbassano la copertura (sale, pepe, spezie non rendono "stimata" una ricetta). Le unità sono normalizzate da `src/utils/units.ts`, condiviso con il frontend ("QB", "quanto basta" → `q.b.`; "pizzichi" → `pizzico`).
3. **Per ricetta:** `manual` se c'è un override; `calculated` se tutti gli ingredienti sono noti; `estimated` se ci sono valori stimati o ingredienti ignoti. In quest'ultimo caso `coverage < 1` significa che il totale è un **minimo**, non il valore reale. Il ricalcolo avviene a ogni modifica di ingredienti, porzioni o override.
4. **Dati mancanti:** gli ingredienti `unknown` restano tali (nessuna stima inventata); l'utente può impostare le kcal per porzione a mano.
5. **Nel planner:** kcal slot = kcal/porzione × porzioni. Per giorno: `caloriesPerPerson` (1 porzione per pasto, confrontabile con il target) e `caloriesCooked` (tutto ciò che si cucina). Per settimana: totale, media sui giorni pianificati, flag `hasEstimates`, `slotsWithoutCalories`.

---

## 4. Contratti API

Tutte le route sono sotto `/api`. Corpo e risposte sono in JSON. Le route segnate 🔒 richiedono la sessione.

**Formato errore (sempre identico):**
```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Alcuni campi non sono validi.",
             "details": [{ "path": "ingredients.0.quantity", "message": "…" }], "requestId": "…" } }
```
| Status | code |
|---|---|
| 400 | `VALIDATION_ERROR`, `INVALID_JSON`, `BAD_REQUEST` |
| 401 | `UNAUTHORIZED`, `INVALID_CREDENTIALS` |
| 404 | `NOT_FOUND` (anche per risorse di altri utenti), `ROUTE_NOT_FOUND` |
| 409 | `CONFLICT`, `STALE_SUGGESTION` |
| 415 | `UNSUPPORTED_MEDIA_TYPE` |
| 422 | `UNPROCESSABLE` (es. `missingRecipeIds`) |
| 429 | `RATE_LIMITED` |
| 503 | `SERVICE_UNAVAILABLE` |
| 500 | `INTERNAL_ERROR` |

### Sessione (accesso libero)
Nessun login: ogni browser ha un proprio ricettario anonimo. 🔒 = richiede il cookie di sessione (altrimenti 401: il frontend chiama di nuovo `POST /session`).

| Metodo | Path | Body | Risposta |
|---|---|---|---|
| POST | `/session` | `{ withSampleData?=true }` (facoltativo) | Cookie valido → 200 `{ user, created: false }` (cookie rinnovato). Altrimenti 201 `{ user, created: true }` + nuovo cookie, ricettario con le ricette di esempio. Limite: 20 nuove sessioni / 15 min per IP. |
| GET 🔒 | `/session/me` | — | `{ user }` |
| PATCH 🔒 | `/session/me` | `{ displayName?, dailyCalorieTarget? }` | `{ user }` |

`user = { id, displayName, dailyCalorieTarget, createdAt }`

### Foto
| Metodo | Path | Note |
|---|---|---|
| POST 🔒 | `/images` | Corpo binario con `Content-Type: image/jpeg \| image/png \| image/webp`, max 5 MB; il tipo è verificato sui magic byte. → 201 `{ id, url }`. Il browser ridimensiona (1600 px) e rimuove l'EXIF prima dell'invio. |
| GET | `/images/:id` | Pubblica (UUID non indovinabile), `Cache-Control: immutable`. |

`url` (`/api/images/<id>`) va salvato in `imageUrl` della ricetta. Una foto sostituita/rimossa o di una ricetta eliminata viene cancellata se non più usata; quelle caricate e mai salvate vengono rimosse dopo 24 h.

### Ricette 🔒
| Metodo | Path | Note |
|---|---|---|
| GET | `/recipes?q=&category=&tag=&maxCaloriesPerServing=&sort=updatedAt\|title\|calories\|prepTime&limit=&offset=` | `{ items: Recipe[], total, limit, offset }` · `q` cerca in titolo, ingredienti e tag |
| POST | `/recipes` | 201 `Recipe` |
| GET | `/recipes/:id` | `Recipe` |
| PATCH | `/recipes/:id` | campi parziali; `ingredients`/`steps` sostituiscono la lista; `manualCaloriesPerServing: null` rimuove l'override |
| DELETE | `/recipes/:id` | 204 (rimuove anche gli slot) |
| GET | `/recipes/:id/scale?servings=N` | ingredienti e kcal scalati |
| POST | `/recipes/:id/calories/recalculate` | ricalcolo dalla tabella |

**Body di creazione:**
```json
{
  "title": "Pollo e riso", "category": "Secondi", "baseServings": 2,
  "prepTimeMinutes": 10, "cookTimeMinutes": 20, "tags": ["Meal Prep"],
  "mealPrepNotes": "Si conserva 3 giorni", "imageUrl": "/src/assets/…jpg",
  "ingredients": [{ "name": "Petto di pollo", "quantity": 300, "unit": "g", "aisle": "Pesce & Carne", "calories": null }],
  "steps": ["Cuoci il riso.", "Cuoci il pollo."],
  "manualCaloriesPerServing": null
}
```
**Risposta `Recipe`:**
```json
{
  "id": "uuid", "title": "…", "category": "Secondi", "baseServings": 2, "totalTimeMinutes": 30, "…": "…",
  "calories": { "perServing": 510, "total": 1020, "source": "calculated", "coverage": 1,
                "isManualOverride": false, "missingIngredients": [] },
  "ingredients": [{ "id": "uuid", "position": 0, "name": "Petto di pollo", "quantity": 300, "unit": "g",
                    "aisle": "Pesce & Carne", "calories": 330, "caloriesSource": "calculated" }],
  "steps": [{ "stepNumber": 1, "instruction": "…" }],
  "createdAt": "…", "updatedAt": "…"
}
```
Categorie: `Primi, Secondi, Dolci, Lievitati, Colazione, Contorni, Snack, Altro`. Reparti: `Ortofrutta, Latticini & Uova, Pesce & Carne, Dispensa, Surgelati, Altro`.

### Planner 🔒
`:week` può essere `current` oppure una data `YYYY-MM-DD` qualsiasi: il server la porta al lunedì della sua settimana.

Tutte le modifiche rispondono con la **settimana completa aggiornata** (`Week`): il frontend sostituisce il suo stato con la risposta, senza calcoli locali.

| Metodo | Path | Body |
|---|---|---|
| GET | `/planner/weeks/:week` | — |
| PATCH | `/planner/weeks/:week` | `{ notes }` |
| DELETE | `/planner/weeks/:week` | svuota la settimana e le spunte della spesa |
| PUT | `/planner/weeks/:week/slots` | `{ day: "Lunedì", mealType: "Pranzo", recipeId, servings, notes? }` (crea o sostituisce) |
| POST | `/planner/weeks/:week/apply` | `{ replaceExisting?, meals: UpsertSlot[] }`: **atomico** |
| PATCH | `/planner/slots/:slotId` | `{ servings?, notes?, isCompleted?, recipeId?, day?, mealType?, onConflict?: "error"\|"replace"\|"swap" }` |
| DELETE | `/planner/slots/:slotId` | — |
| GET | `/planner/weeks/:week/calories` | solo il riepilogo kcal |
| GET | `/planner/weeks/:week/shopping-list` | `{ aisles: [{ aisle, items: [{ key, name, quantity, unit, aisle, checked, recipes[] }] }], totals }` |
| PUT | `/planner/weeks/:week/shopping-list/checks` | `{ itemKey, checked }` |
| GET | `/planner/weeks/:week/meal-prep` | `{ summary, batches[], sharedIngredients[], timeline[], storageTips[], estimatedPrepSessionMinutes }` |

**Risposta `Week`:**
```json
{
  "planId": "uuid", "weekStart": "2026-11-23", "weekEnd": "2026-11-29", "notes": null,
  "slots": [{ "id": "uuid", "day": "Lunedì", "dayIndex": 0, "date": "2026-11-23", "mealType": "Pranzo",
              "servings": 2, "notes": null, "isCompleted": false,
              "recipe": { "id": "uuid", "title": "…", "category": "…", "imageUrl": "…", "baseServings": 4, "totalTimeMinutes": 35 },
              "calories": { "perServing": 455.5, "total": 911, "source": "calculated", "coverage": 1 } }],
  "calories": {
    "dailyTarget": 2000,
    "days": [{ "day": "Lunedì", "dayIndex": 0, "mealsPlanned": 3, "caloriesPerPerson": 1722.5, "caloriesCooked": 2854.4,
               "byMealType": { "Colazione": 590.6, "Pranzo": 455.5, "Cena": 676.4, "Snack": null },
               "hasEstimates": false, "slotsWithoutCalories": 0, "deltaFromTarget": -277.5 } /* …7 giorni */],
    "week": { "caloriesPerPerson": 3400.4, "caloriesCooked": 5619.6, "plannedDays": 3, "averagePerPlannedDay": 1133.5,
              "hasEstimates": false, "slotsWithoutCalories": 0 }
  }
}
```

### Chatbot 🔒
| Metodo | Path | Body / Risposta |
|---|---|---|
| GET | `/chat/sessions` | `{ sessions: [{ id, title, messageCount, createdAt, updatedAt }] }` |
| POST | `/chat/sessions` | `{ title? }` → 201 |
| GET | `/chat/sessions/:id` | `{ session, messages: Message[] }` |
| PATCH / DELETE | `/chat/sessions/:id` | `{ title }` / 204 |
| POST | `/chat/sessions/:id/messages` | `{ content (≤2000), weekStart?="current" }` → 201 `{ userMessage, assistantMessage }` |
| POST | `/chat/messages/:messageId/actions/:actionId/apply` | `{ message, week? , recipe? }` · 409 se già applicata o se la ricetta è cambiata |
| POST | `/chat/messages/:messageId/actions/:actionId/dismiss` | `{ message }` |

**`Message`:**
```json
{ "id": "uuid", "role": "assistant", "content": "…", "degraded": false, "createdAt": "…",
  "meta": { "batchPrepTips": [], "warnings": ["Scartato Giovedì Cena: ricetta non presente nel ricettario."],
            "usesExternalIdeas": false, "fallbackReason": null },
  "actions": [ /* ChatAction[] */ ] }
```

**Azioni (`type` discriminante, `status`: `pending | applied | dismissed`):**
- `apply_weekly_plan`: `{ weekStart, replaceExisting, meals: [{ day, mealType, recipeId, recipeTitle, servings, notes, caloriesPerServing }] }`
- `update_plan_slot`: `{ weekStart, day, mealType, operation: "set"|"remove", recipeId, recipeTitle, servings, notes, caloriesPerServing }`
- `suggest_ingredient_or_recipe_adjustment`:
  - per una ricetta esistente: `{ target: "existing_recipe", recipeId, recipeTitle, changes: ["Sostituisci …"], proposedIngredients, calories: { perServingBefore, perServingAfter, source }, basedOnUpdatedAt }`;
  - per un'idea nuova: `{ target: "new_recipe", isExternalIdea: true, draft: RecipeInput, calories }`.

**Assistente locale (nessun servizio esterno).** Ogni risposta è costruita con i dati dell'utente; non esistono testi o ricette inventati.
1. **NLU** (`engine/nlu.ts`): normalizza il testo e ne estrae giorni ("oggi", "domani", "weekend", "da lunedì a venerdì"), pasti, ricette e ingredienti del catalogo (match per radice, tollera plurali e accenti), categorie, tag, limiti di kcal e minuti, porzioni, preferenze (leggero, veloce, vegetariano, meal prep).
2. **Intenti** (`engine/assistant.ts`), in ordine: aiuto, ringraziamenti, togli/sposta/metti un pasto, alleggerisci una ricetta, meal prep, proponi pasti, scheda ricetta (kcal, ingredienti scalati, procedimento, tempi, conservazione), stato del piano e kcal per giorno/settimana, lista spesa, ricerca, piatto non presente (con le ricette più simili), fuori tema.
3. **Proposte di pasti** (`engine/planProposal.ts`): solo slot liberi; ricette adatte al pasto per categoria; preferenze e limiti; target kcal giornaliero; riuso delle ricette "da batch" su giorni consecutivi con nota "doppia dose".
4. **Alleggerimento**: individua l'ingrediente che pesa di più sulle kcal e propone di ridurlo del 30% (mai ingredienti esterni).
5. Il motore produce una `Proposal` (`ProposalSchema`) che passa da `buildActions`: scarta ID inesistenti o di altri utenti e ingredienti fuori catalogo (`meta.warnings`), prende i titoli dal DB e calcola le kcal "dopo" sul server.
6. L'applicazione è **transazionale**, ricontrolla la proprietà delle ricette e usa un lock ottimistico sul JSON delle azioni (un doppio click → 409). Una modifica a una ricetta cambiata nel frattempo → 409 `STALE_SUGGESTION`.

Rate limit: `CHAT_RATE_LIMIT_PER_MINUTE` per utente. I log registrano solo l'intento riconosciuto, mai il testo dei messaggi. Limite noto: il motore capisce un insieme ampio ma definito di richieste e non tiene memoria delle domande precedenti (ogni messaggio è autonomo).

### Health
- `GET /api/health` → `{ ok, database: "ok"|"unavailable", assistant: "local" }`

---

## 5. Avvio

```bash
# 1. Dipendenze (genera anche il client Prisma)
npm install

# 2. Database (PostgreSQL ≥ 14)
createdb mensa_dev && createdb mensa_test
cp .env.example .env            # compila DATABASE_URL, TEST_DATABASE_URL, JWT_SECRET

# 3. Migrazioni + utente demo (facoltativo: ogni browser riceve già un ricettario di esempio)
npm run db:migrate
npm run db:seed

# 4. Sviluppo: API + frontend su http://localhost:3000
npm run dev

# Test (DB mensa_test) e type-check
npm test
npm run lint
```

**Produzione:** `npm run build && npm run db:deploy && npm start`. Con `NODE_ENV=production` il cookie diventa `Secure`, la CSP di helmet è attiva e il server serve `dist/`.

---

## 6. Integrazione frontend (completata)

| Area | Implementazione |
|---|---|
| Sessione | Accesso libero: all'avvio `api.session.start()` riprende o crea il ricettario ospite del browser; un 401 avvia una nuova sessione (una sola anche con più 401 in parallelo). Cookie httpOnly, nessun token in `localStorage`. |
| Stato | `App.tsx` carica ricette, settimana corrente e ultima chat dal server; `localStorage` non è più usato. Dopo ogni modifica lo stato è sostituito dalla risposta del server (nessun ricalcolo locale). |
| Mappatura | `src/api/adapters.ts`: `baseServings ↔ servings`, `mealType ↔ slot`, `notes ↔ note`, step `{instruction} ↔ string`. |
| Ricette | Form con salvataggio asincrono ed errori del server; campo facoltativo "Kcal per porzione" (override manuale). Dettaglio con kcal/porzione, origine del dato, kcal per ingrediente scalate, ingredienti senza dati e rimando a "Modifica" per inserire le kcal a mano. |
| Planner | Riepilogo kcal del giorno a persona vs target, kcal per pasto, kcal per giorno nella vista settimanale. Porzioni, rimozioni e svuotamento via API. |
| Spesa | Lista aggregata dal server; spunte sincronizzate con aggiornamento ottimistico e rollback in caso di errore. |
| Meal prep | `GET /meal-prep`: guida calcolata a regole da ricette, porzioni e giorni del planner. |
| Chat | Messaggi persistenti per sessione; `ChatActionCard` per ogni azione con anteprima (pasti, kcal prima/dopo) e pulsanti Applica/Scarta; suggerimenti rapidi; elenco delle proposte scartate. |
| Errori | Toast rosso con il messaggio dell'API; 409 su un'azione già applicata → ricarica della conversazione. |

Gli endpoint legacy `/api/chat` e `/api/batch-prep` (non autenticati) sono stati rimossi.

**Se il frontend viene servito da un'altra origine:** imposta `CORS_ORIGINS` e `VITE_API_URL`. Con domini diversi (non solo sottodomini) va impostato anche `sameSite: 'none'` in `sessionCookieOptions()` (`server/middleware/session.ts`), che richiede HTTPS.
