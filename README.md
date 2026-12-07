# Mensa — Recipes & Meal Prep Planner

Personal recipe book with automatic calorie calculation, weekly meal planner, aggregated grocery list, meal prep guide, and an in-chat assistant ("AI Chef") working on the user's data.

* **Open access:** no registration required; each browser gets its own recipe book.
* **Personal photos:** users upload photos of their own dishes.
* **Realistic ingredients:** standard units, `pizzico` (pinch), and `q.b.` (*quanto basta*, to taste / as needed) when the exact quantity is not known.
* **Local assistant:** no external AI service, no API key.

This document explains what the app does, how the code is organized, the stack used, and the development path. Full API contracts, database schema, and kcal rules are in [`docs/BACKEND.md`](https://www.google.com/search?q=docs/BACKEND.md).

---

## Table of Contents

1. [Features](https://www.google.com/search?q=%231-features)
2. [Tech Stack](https://www.google.com/search?q=%232-tech-stack)
3. [Architecture](https://www.google.com/search?q=%233-architecture)
4. [Code Organization](https://www.google.com/search?q=%234-code-organization)
5. [How Core Parts Work](https://www.google.com/search?q=%235-how-core-parts-work)
6. [Security and Privacy](https://www.google.com/search?q=%236-security-and-privacy)
7. [Testing and Quality](https://www.google.com/search?q=%237-testing-and-quality)
8. [Local Setup](https://www.google.com/search?q=%238-local-setup)
9. [Development Path](https://www.google.com/search?q=%239-development-path)
10. [Known Limitations and Future Improvements](https://www.google.com/search?q=%2310-known-limitations-and-future-improvements)

---

## 1. Features

| Section | What it lets you do |
| --- | --- |
| **Recipes** | Recipe list with search, category filter, and sorting; detail view with portion-scaled ingredients, steps, meal prep notes, and kcal. |
| **New / Edit Recipe** | Form with user-uploaded photo (click or drag-and-drop) or selection from sample images; ingredients with units from a dropdown (including `pizzico` and `q.b.`); manually set kcal per serving. |
| **Meal Planner** | Monday through Sunday week with Breakfast / Lunch / Dinner; servings per meal; daily kcal compared against the daily target. |
| **Grocery List** | Shopping list generated from the planner: quantities summed by ingredient and unit, grouped by aisle/category, with checkmarks saved on the server. |
| **Meal prep** | Batch cooking guide calculated from the planner: what to cook together, shared bases, times, and what freezes well. |
| **AI Chef** | Chat that answers using the user's data (e.g., "cosa cucino con le zucchine?", "pianifica le cene di questa settimana", "alleggerisci la carbonara"). Proposed changes appear as cards with a preview and *Applica* / *Scarta* buttons: nothing changes without confirmation. |

---

## 2. Tech Stack

The entire project is written in **TypeScript**, with frontend and backend in the same repository and the same `package.json`.

### Frontend

| Technology | Usage |
| --- | --- |
| **React 19** | Component-based UI; state lives in `App.tsx` and flows down to components via props. |
| **Vite 8** | Dev server with hot reload and production build in `dist/`. |
| **Tailwind CSS 4** | Styling via utility classes (`@tailwindcss/vite` plugin). |
| **motion** | Animations (section transitions, modals, toasts). |
| **lucide-react** | Icons. |
| Browser Canvas API | Resizing and recompressing photos before upload. |

### Backend

| Technology | Usage |
| --- | --- |
| **Node.js 22 + tsx** | Direct TypeScript execution with automatic restart during development. |
| **Express 5** | HTTP server and REST API under `/api`. In development it also serves the frontend via Vite middleware (single port: 3000). |
| **PostgreSQL** | Relational database with `CHECK` constraints and composite foreign keys to enforce data integrity. |
| **Prisma 7** (`pg` adapter) | ORM: declarative schema, typed client, versioned SQL migrations. |
| **Zod 4** | Validation of every input (body, query, params) and environment variables. |
| **jsonwebtoken + cookie-parser** | Guest session: signed token in an `httpOnly` cookie. |
| **helmet, cors, express-rate-limit** | Security headers, optional CORS, request rate limits. |
| **node:test** | Unit and HTTP integration tests with no extra libraries. |

### Why These Choices

* **Single language and single project:** API response types are imported directly from the backend into the client (`src/api/client.ts`), so a contract change breaks compilation instead of breaking production.
* **PostgreSQL + Prisma:** the data (recipes → ingredients, plan → slot → recipe) is naturally relational; Prisma provides type safety, while critical constraints live in SQL and hold even if application code has a bug.
* **Local assistant:** the app does not depend on external service keys or costs, always responds, and does not invent recipes or kcal that do not exist.

---

## 3. Architecture

```
┌──────────────────────── Browser ────────────────────────┐
│ React (App.tsx + components/)                           │
│   └─ src/api/client.ts  fetch('/api/…', credentials)    │
│        cookie httpOnly "mensa_session"                  │
└───────────────────────────┬─────────────────────────────┘
                            │ JSON (photos: binary body)
┌───────────────────────────▼─────────────────────────────┐
│ Express 5  (server/index.ts → app.ts)                   │
│  middleware: requestId · log · helmet · rate limit ·    │
│              JSON-only for mutations · requireSession   │
│  routes   → validate with Zod, read userId from cookie  │
│  services → domain rules (kcal, planner, groceries,     │
│             meal prep, images, chat/engine)             │
│  Prisma   → PostgreSQL                                  │
└─────────────────────────────────────────────────────────┘

```

Each backend module follows the same **routes → service → Prisma** pattern:

* **routes** stay thin: validate input, call the service, return the response;
* **services** contain the business rules and always receive `userId` as the first argument, so every query is scoped to the current user;
* errors map to a single JSON shape (`{ error: { code, message, details, requestId } }`) via `middleware/errorHandler.ts`.

The frontend does not recalculate anything locally: after every mutation it replaces its state with the server response, which is the single source of truth (kcal, grocery list, summaries).

---

## 4. Code Organization

```
projectRecipe/
├── index.html                 # HTML page mounting React
├── vite.config.ts             # Vite config (React + Tailwind)
├── prisma.config.ts           # Prisma CLI config
├── .env.example               # environment variables template to copy to .env
├── docs/BACKEND.md            # technical reference: API, DB schema, kcal
│
├── src/                       # ── FRONTEND ──
│   ├── main.tsx               # React entry point
│   ├── App.tsx                # global state, session bootstrap, data loading, navigation
│   ├── index.css              # global Tailwind styles
│   ├── types.ts               # types used by components (Recipe, Ingredient, PlannedMeal…)
│   ├── api/
│   │   ├── client.ts          # typed HTTP client (session, recipes, planner, chat, images)
│   │   └── adapters.ts        # API DTO ↔ UI type conversion
│   ├── components/
│   │   ├── TopNav.tsx               # top bar (mobile/tablet)
│   │   ├── DesktopSidebar.tsx       # side bar (desktop)
│   │   ├── RecipesView.tsx          # recipe list, search, filters
│   │   ├── RecipeDetailModal.tsx    # detail modal
│   │   ├── RecipeDetailContent.tsx  # detail content (scaled ingredients, kcal)
│   │   ├── RecipeFormModal.tsx      # create/edit recipe: photo, ingredients, steps
│   │   ├── MealPlannerView.tsx      # weekly planner, grocery list, meal prep
│   │   ├── AiChefView.tsx           # assistant chat
│   │   ├── ChatActionCard.tsx       # Apply/Discard card for chat proposals
│   │   └── CategoryIcon.tsx         # category icon
│   ├── utils/
│   │   ├── units.ts           # ★ shared with backend: units, q.b., pizzico, formatting
│   │   ├── image.ts           # resizes and recompresses photo before upload
│   │   └── mealPrep.ts        # portion-scaled quantities
│   ├── data/initialRecipes.ts # sample images selectable in the form
│   └── assets/images/         # sample recipe photos
│
├── server/                    # ── BACKEND ──
│   ├── index.ts               # startup: Vite in dev / static files in prod, graceful shutdown
│   ├── app.ts                 # createApp(): middleware + router (also used by tests)
│   ├── config/env.ts          # environment variables validated at startup
│   ├── lib/                   # errors, JSON logger, Prisma client, week utilities
│   ├── middleware/
│   │   ├── session.ts         # guest session: token signing, cookie, requireSession
│   │   ├── security.ts        # requestId, rate limit, CSRF block (JSON only)
│   │   └── errorHandler.ts    # Zod / Prisma / AppError → uniform JSON error
│   ├── modules/
│   │   ├── session/           # creates or resumes guest recipe book, profile (kcal target)
│   │   ├── images/            # photo upload and retrieval
│   │   ├── recipes/           # CRUD, servings, kcal, sample recipes
│   │   ├── nutrition/         # food table (kcal/100 g) and unit conversions
│   │   ├── planner/           # week, slots, grocery list, meal prep
│   │   └── chat/              # conversations, proposed actions, apply/discard
│   │       └── engine/        # local assistant: nlu.ts, assistant.ts, planProposal.ts
│   └── tests/                 # unit and integration tests
│
└── prisma/
    ├── schema.prisma          # data model
    ├── migrations/            # versioned SQL (incl. CHECK constraints)
    └── seed.ts                # demo user for exploring the DB

```

**Where to look when changing…**

| To change… | File |
| --- | --- |
| Copy and layout of a section | `src/components/<Section>.tsx` |
| Available units or how they are formatted | `src/utils/units.ts` (applies to frontend and backend) |
| Recipe validation rules | `server/modules/recipes/recipe.schemas.ts` |
| Kcal for a food item | `server/modules/nutrition/foods.ts` |
| What the assistant understands and replies | `server/modules/chat/engine/` |
| Data model | `prisma/schema.prisma` + new migration |
| Starter recipes for a new user | `server/modules/recipes/sampleRecipes.ts` |

---

## 5. How Core Parts Work

### 5.1 Open Access (Guest Session)

1. On startup, `App.tsx` calls `POST /api/session`.
2. If the browser already has a valid cookie, the server resumes that recipe book (200). Otherwise it creates a new anonymous user with 6 sample recipes (201).
3. The server sets the `mensa_session` cookie: a signed token, `httpOnly` (JavaScript cannot read it), valid for 365 days and renewed on each visit.
4. All other APIs read the user from this cookie (`requireSession`). If the cookie expires or is invalid, the frontend automatically creates a new session once even if multiple requests fail at the same time.

The data model remains multi-user: each browser is a separate user and one user's data is never visible to another.

### 5.2 Custom Photo

```
Selected file ─► image.ts (browser)                ─► POST /api/images        ─► RecipeImage (DB)
                 resizes to max 1600 px              checks real type from       bytea, max 5 MB
                 JPEG 85% (strips EXIF/GPS)          leading bytes
                                                    ◄─ { url: "/api/images/<id>" }
Recipe saved with imageUrl = "/api/images/<id>"    ─► GET /api/images/<id>  (immutable cache)

```

* Replaced photos or photos belonging to a deleted recipe are deleted.
* Photos uploaded but never saved in a recipe (cancelled form) are removed after 24 hours.

### 5.3 Ingredients: Units, Pinch (`pizzico`), and `q.b.`

Rules live in `src/utils/units.ts`, imported by **both the form and the server**, so they cannot drift apart.

* Available units: `g, kg, ml, l, pz, cucchiaio, cucchiaino, tazza, bicchiere, fetta, spicchio, rametto, mazzetto, pizzico, q.b.`
* Manually typed variants are normalized: `QB`, `q.b`, `quanto basta` → `q.b.`; `pizzichi` → `pizzico`; `grammi` → `g`.
* With **q.b.** the quantity is always empty (`null`); with any other unit it is required. This rule is enforced in three places: in the form, in Zod validation, and via a `CHECK` constraint in the database.
* Quantities display in Italian with proper pluralization: "2 pizzichi", "1 cucchiaio", "Pepe q.b.".

### 5.4 Kcal Calculation

For each ingredient, the server looks up the food in the internal table (`foods.ts`, ~110 entries), converts the unit to grams (using densities and average weights per piece), and calculates kcal. The recipe receives a **data source**:

* `calculated`: all ingredients are known;
* `estimated`: some are unknown, so the total is a minimum;
* `manual`: the user set kcal per serving manually.

Salt, pepper, and spices (`q.b.` / `pizzico`) do not mark a recipe as "estimated". Details are in [`docs/BACKEND.md` §3](https://www.google.com/search?q=docs/BACKEND.md%233-calcolo-delle-kcal).

### 5.5 Planner, Groceries, and Meal Prep

* The planner stores a schedule per week (always anchored to Monday) with one slot per day and meal.
* The **grocery list** sums ingredients across all planned recipes, scaled by servings, merging items with the same name and unit; `q.b.` ingredients appear once without a quantity.
* **Meal prep** is rule-based: it groups recipes to batch-cook, identifies shared bases, and notes what can be frozen.

### 5.6 AI Chef Assistant

The assistant is a rule engine running on the server, with no external models:

1. **`nlu.ts`** normalizes the message and extracts entities using the user's data (titles, ingredients, categories, tags) and a fixed Italian vocabulary (days, meals, quantities).
2. **`assistant.ts`** detects intent (search recipes, plan meals, grocery list, lighten a recipe, kcal…) and builds the response.
3. **`planProposal.ts`** suggests meals only in open slots, without overwriting already planned meals.
4. Proposed changes become validated **actions** (`chat.actions.ts`) that the user applies or discards from the card; if data changed in the meantime, the action is rejected (`409 STALE_SUGGESTION`).

---

## 6. Security and Privacy

| Risk | Protection |
| --- | --- |
| Viewing another user's data | Every query filters by `userId`; composite foreign keys in the DB prevent linking another user's recipe to your planner; another user's resource returns 404. |
| Session theft via script (XSS) | Token in `httpOnly` cookie, never in `localStorage`; helmet CSP in production. |
| Cross-site requests (CSRF) | Mutations accept only `application/json` (photos only `image/*`), types an external form cannot send without CORS permission; `SameSite=Lax` cookie. |
| Abuse | General rate limit, plus limits on new sessions (20 per 15 min per IP) and chat. |
| Malicious files as "photos" | Type verified from leading file bytes, 5 MB limit, served with `Content-Security-Policy: default-src 'none'`. |
| GPS location in photos | Browser re-encodes the photo before upload, stripping EXIF metadata. |
| Invalid data | Zod on every input, `CHECK` constraints in the DB, environment variables validated at startup. |
| Sensitive info in logs | JSON logger that redacts tokens and chat message text. |

---

## 7. Testing and Quality

```bash
npm test        # 34 tests: unit (kcal, units) + HTTP integration against a test DB
npm run lint    # TypeScript type-check (tsc --noEmit)
npm run build   # frontend production build

```

* `server/tests/calories.test.ts`: food table, conversions, unit normalization, formatting, coverage with `q.b.`.
* `server/tests/api.test.ts`: calls real APIs against a dedicated database (`TEST_DATABASE_URL`, reset on each run) and tests guest sessions, user isolation, recipes, `q.b.`/`pizzico`, photo upload, planner, grocery list, and chat.

---

## 8. Local Setup

Requirements: **Node.js 22** and **PostgreSQL ≥ 14**.

```bash
npm install                          # dependencies + Prisma client generation
createdb mensa_dev && createdb mensa_test
cp .env.example .env                 # fill in DATABASE_URL, TEST_DATABASE_URL, JWT_SECRET
npm run db:deploy                    # apply migrations
npm run dev                          # app + API on http://localhost:3000

```

Optional: `npm run db:seed` creates a demo user, `npm run db:studio` opens an interface to inspect the database.

**Production:** `npm run build && npm run db:deploy && npm start`. With `NODE_ENV=production` the cookie becomes `Secure`, CSP is active, and the server serves the build from `dist/`.

---

## 9. Development Path

| Phase | What Was Built |
| --- | --- |
| **1. Prototype** | Started from a Google AI Studio template: React frontend only, data saved in `localStorage`, and a minimal server calling the Gemini API. |
| **2. Full Backend** | Modular Express server with PostgreSQL and Prisma; sign-up and login; recipe CRUD; kcal calculation with food table; server-calculated planner, grocery list, and meal prep; Zod validation, uniform error handling, security, and tests. Connected frontend to APIs and removed `localStorage`. |
| **3. Local Assistant** | Replaced Gemini integration with a rule-based assistant working on user data, using confirmation actions (Apply/Discard) instead of automatic changes. |
| **4. Meal Planner and Chatbot** | Refined planner (kcal per day and per meal, daily target) and chat (action previews, quick suggestions, discarded proposals). |
| **5. Open Access, Photos, and Ingredients** | Removed login, registration, and passwords: each browser gets a guest recipe book. Added dish photo upload. Standardized ingredient units with `pizzico` and `q.b.`. Translated section names and navigation to English. |

Database changes for each phase are in `prisma/migrations/`, in chronological order.

---

## 10. Known Limitations and Future Improvements

* **Data is tied to the browser:** without login, data does not sync across devices and is lost if cookies are cleared. A recovery code or optional login that "adopts" the guest recipe book could be added.
* **Mixed language:** navigation and section titles are in English; descriptions, categories, days, and assistant responses are in Italian.
* **Photos in the database:** simple and free of external services, fitting a project of this scale. With many users, dedicated storage (e.g., S3) with a CDN would make sense.
* **Rule-based assistant:** understands requests covered by its vocabulary, not arbitrary sentences. The validated-action architecture would allow plugging in a language model later without changing the rest.
* **Indicative kcal:** the food table is designed for home use, not clinical use.
* `bcryptjs` is still in dependencies but no longer used: it can be removed.
