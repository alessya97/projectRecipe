# Mensa — Recipes & Meal Prep Planner

Ricettario personale con calcolo automatico delle calorie, planner settimanale dei pasti, lista della spesa aggregata, guida al meal prep e un assistente in chat ("AI Chef") che lavora sui dati dell'utente.

- **Accesso libero:** nessuna registrazione, ogni browser riceve il proprio ricettario.
- **Foto personali:** l'utente carica la foto del proprio piatto.
- **Ingredienti realistici:** unità standard, `pizzico` e `q.b.` (quanto basta) quando la quantità non si conosce.
- **Assistente locale:** nessun servizio AI esterno, nessuna chiave API.

Questo documento spiega cosa fa l'app, com'è organizzato il codice, lo stack usato e il percorso di sviluppo. I contratti API completi, lo schema del database e le regole delle kcal sono in [`docs/BACKEND.md`](docs/BACKEND.md).

---

## Indice

1. [Funzionalità](#1-funzionalità)
2. [Stack tecnologico](#2-stack-tecnologico)
3. [Architettura](#3-architettura)
4. [Organizzazione del codice](#4-organizzazione-del-codice)
5. [Come funzionano le parti principali](#5-come-funzionano-le-parti-principali)
6. [Sicurezza e privacy](#6-sicurezza-e-privacy)
7. [Test e qualità](#7-test-e-qualità)
8. [Avvio in locale](#8-avvio-in-locale)
9. [Percorso di sviluppo](#9-percorso-di-sviluppo)
10. [Limiti noti e possibili sviluppi](#10-limiti-noti-e-possibili-sviluppi)

---

## 1. Funzionalità

| Sezione | Cosa permette di fare |
|---|---|
| **Recipes** | Elenco ricette con ricerca, filtro per categoria, ordinamento; dettaglio con ingredienti scalati sulle porzioni, passaggi, note di meal prep e kcal. |
| **New / Edit Recipe** | Form con foto caricata dall'utente (clic o trascinamento) o scelta tra le immagini di esempio; ingredienti con unità da menu (incl. `pizzico` e `q.b.`); kcal per porzione impostabili a mano. |
| **Meal Planner** | Settimana da lunedì a domenica con Colazione / Pranzo / Cena; porzioni per pasto; kcal per giorno confrontate con l'obiettivo giornaliero. |
| **Grocery List** | Lista della spesa generata dal planner: quantità sommate per ingrediente e unità, raggruppate per reparto, con spunte salvate sul server. |
| **Meal prep** | Guida al batch cooking calcolata dal planner: cosa cucinare insieme, basi comuni, tempi, cosa si congela. |
| **AI Chef** | Chat che risponde con i dati dell'utente (es. "cosa cucino con le zucchine?", "pianifica le cene di questa settimana", "alleggerisci la carbonara"). Le proposte di modifica arrivano come card con anteprima e pulsanti *Applica* / *Scarta*: niente viene cambiato senza conferma. |

---

## 2. Stack tecnologico

Tutto il progetto è in **TypeScript**, frontend e backend nello stesso repository e nello stesso `package.json`.

### Frontend

| Tecnologia | Uso |
|---|---|
| **React 19** | Interfaccia a componenti; lo stato vive in `App.tsx` e scende ai componenti via props. |
| **Vite 8** | Dev server con hot reload e build di produzione in `dist/`. |
| **Tailwind CSS 4** | Stile tramite classi utility (plugin `@tailwindcss/vite`). |
| **motion** | Animazioni (transizioni tra sezioni, modali, toast). |
| **lucide-react** | Icone. |
| Canvas API del browser | Ridimensionamento e ricompressione delle foto prima dell'upload. |

### Backend

| Tecnologia | Uso |
|---|---|
| **Node.js 22 + tsx** | Esecuzione diretta di TypeScript, con riavvio automatico in sviluppo. |
| **Express 5** | Server HTTP e API REST sotto `/api`. In sviluppo serve anche il frontend tramite il middleware di Vite (una sola porta: 3000). |
| **PostgreSQL** | Database relazionale, con vincoli `CHECK` e chiavi esterne composite per garantire la coerenza dei dati. |
| **Prisma 7** (adapter `pg`) | ORM: schema dichiarativo, client tipizzato, migrazioni SQL versionate. |
| **Zod 4** | Validazione di ogni input (body, query, parametri) e delle variabili d'ambiente. |
| **jsonwebtoken + cookie-parser** | Sessione ospite: token firmato in un cookie `httpOnly`. |
| **helmet, cors, express-rate-limit** | Header di sicurezza, CORS opzionale, limiti di richieste. |
| **node:test** | Test unitari e di integrazione HTTP, senza librerie aggiuntive. |

### Perché queste scelte

- **Un solo linguaggio e un solo progetto:** i tipi delle risposte API sono importati direttamente dal backend nel client (`src/api/client.ts`), quindi un cambio di contratto rompe la compilazione invece che l'app in produzione.
- **PostgreSQL + Prisma:** i dati (ricette → ingredienti, piano → slot → ricetta) sono naturalmente relazionali; Prisma dà tipi sicuri, mentre i vincoli critici sono scritti in SQL e valgono anche se il codice sbaglia.
- **Assistente locale:** l'app non dipende da chiavi o costi di servizi esterni, risponde sempre e non inventa ricette o kcal che non esistono.

---

## 3. Architettura

```
┌──────────────────────── Browser ────────────────────────┐
│ React (App.tsx + components/)                           │
│   └─ src/api/client.ts  fetch('/api/…', credentials)    │
│        cookie httpOnly "mensa_session"                  │
└───────────────────────────┬─────────────────────────────┘
                            │ JSON (foto: corpo binario)
┌───────────────────────────▼─────────────────────────────┐
│ Express 5  (server/index.ts → app.ts)                   │
│  middleware: requestId · log · helmet · rate limit ·    │
│              solo-JSON per le modifiche · requireSession│
│  routes   → validano con Zod, leggono userId dal cookie │
│  services → regole di dominio (kcal, planner, spesa,    │
│             meal prep, immagini, chat/engine)           │
│  Prisma   → PostgreSQL                                  │
└─────────────────────────────────────────────────────────┘
```

Ogni modulo del backend segue lo stesso schema **routes → service → Prisma**:

- le **routes** sono sottili: validano l'input, chiamano il service, restituiscono la risposta;
- i **service** contengono le regole e ricevono sempre `userId` come primo argomento, così ogni query è filtrata sull'utente corrente;
- gli errori diventano un'unica forma JSON (`{ error: { code, message, details, requestId } }`) grazie a `middleware/errorHandler.ts`.

Il frontend non ricalcola nulla in locale: dopo ogni modifica sostituisce il proprio stato con la risposta del server, che è l'unica fonte di verità (kcal, lista della spesa, riepiloghi).

---

## 4. Organizzazione del codice

```
projectRecipe/
├── index.html                 # pagina HTML che monta React
├── vite.config.ts             # configurazione Vite (React + Tailwind)
├── prisma.config.ts           # configurazione Prisma CLI
├── .env.example               # variabili d'ambiente da copiare in .env
├── docs/BACKEND.md            # riferimento tecnico: API, schema DB, kcal
│
├── src/                       # ── FRONTEND ──
│   ├── main.tsx               # entry point React
│   ├── App.tsx                # stato globale, avvio sessione, caricamento dati, navigazione
│   ├── index.css              # stili globali Tailwind
│   ├── types.ts               # tipi usati dai componenti (Recipe, Ingredient, PlannedMeal…)
│   ├── api/
│   │   ├── client.ts          # client HTTP tipizzato (session, recipes, planner, chat, images)
│   │   └── adapters.ts        # conversione DTO dell'API ↔ tipi della UI
│   ├── components/
│   │   ├── TopNav.tsx               # barra superiore (mobile/tablet)
│   │   ├── DesktopSidebar.tsx       # barra laterale (desktop)
│   │   ├── RecipesView.tsx          # elenco ricette, ricerca, filtri
│   │   ├── RecipeDetailModal.tsx    # finestra del dettaglio
│   │   ├── RecipeDetailContent.tsx  # contenuto del dettaglio (ingredienti scalati, kcal)
│   │   ├── RecipeFormModal.tsx      # crea/modifica ricetta: foto, ingredienti, passaggi
│   │   ├── MealPlannerView.tsx      # planner settimanale, lista spesa, meal prep
│   │   ├── AiChefView.tsx           # chat con l'assistente
│   │   ├── ChatActionCard.tsx       # card Applica/Scarta per le proposte della chat
│   │   └── CategoryIcon.tsx         # icona per categoria
│   ├── utils/
│   │   ├── units.ts           # ★ condiviso con il backend: unità, q.b., pizzico, formattazione
│   │   ├── image.ts           # ridimensiona e ricomprime la foto prima dell'upload
│   │   └── mealPrep.ts        # quantità scalate sulle porzioni
│   ├── data/initialRecipes.ts # immagini di esempio selezionabili nel form
│   └── assets/images/         # foto delle ricette di esempio
│
├── server/                    # ── BACKEND ──
│   ├── index.ts               # avvio: Vite in sviluppo / file statici in produzione, chiusura pulita
│   ├── app.ts                 # createApp(): middleware + router (usato anche dai test)
│   ├── config/env.ts          # variabili d'ambiente validate all'avvio
│   ├── lib/                   # errori, logger JSON, client Prisma, utilità settimana
│   ├── middleware/
│   │   ├── session.ts         # sessione ospite: firma token, cookie, requireSession
│   │   ├── security.ts        # requestId, rate limit, blocco CSRF (solo JSON)
│   │   └── errorHandler.ts    # Zod / Prisma / AppError → errore JSON uniforme
│   ├── modules/
│   │   ├── session/           # crea o riprende il ricettario ospite, profilo (obiettivo kcal)
│   │   ├── images/            # upload e lettura delle foto
│   │   ├── recipes/           # CRUD, porzioni, kcal, ricette di esempio
│   │   ├── nutrition/         # tabella alimenti (kcal/100 g) e conversioni di unità
│   │   ├── planner/           # settimana, slot, lista spesa, meal prep
│   │   └── chat/              # conversazioni, azioni proposte, applica/scarta
│   │       └── engine/        # assistente locale: nlu.ts, assistant.ts, planProposal.ts
│   └── tests/                 # test unitari e di integrazione
│
└── prisma/
    ├── schema.prisma          # modello dati
    ├── migrations/            # SQL versionato (incl. vincoli CHECK)
    └── seed.ts                # utente demo per esplorare il DB
```

**Dove mettere le mani per…**

| Voglio cambiare… | File |
|---|---|
| Testi e layout di una sezione | `src/components/<Sezione>.tsx` |
| Le unità disponibili o come si scrivono | `src/utils/units.ts` (vale per frontend e backend) |
| Le regole di validazione di una ricetta | `server/modules/recipes/recipe.schemas.ts` |
| Le kcal di un alimento | `server/modules/nutrition/foods.ts` |
| Cosa capisce e risponde l'assistente | `server/modules/chat/engine/` |
| Il modello dati | `prisma/schema.prisma` + nuova migrazione |
| Le ricette di partenza di un nuovo utente | `server/modules/recipes/sampleRecipes.ts` |

---

## 5. Come funzionano le parti principali

### 5.1 Accesso libero (sessione ospite)

1. All'apertura, `App.tsx` chiama `POST /api/session`.
2. Se il browser ha già un cookie valido, il server riprende quel ricettario (200). Altrimenti crea un nuovo utente anonimo con 6 ricette di esempio (201).
3. Il server imposta il cookie `mensa_session`: un token firmato, `httpOnly` (JavaScript non può leggerlo), valido 365 giorni e rinnovato a ogni visita.
4. Tutte le altre API leggono l'utente da questo cookie (`requireSession`). Se il cookie scade o non è valido, il frontend crea in automatico una nuova sessione, una sola anche se più richieste falliscono insieme.

Il modello dati resta multi-utente: ogni browser è un utente separato e i dati di uno non sono mai visibili a un altro.

### 5.2 Foto personalizzata

```
File scelto ─► image.ts (browser)                ─► POST /api/images        ─► RecipeImage (DB)
               ridimensiona a max 1600 px            controlla il tipo reale     bytea, max 5 MB
               JPEG 85% (rimuove EXIF/GPS)           dai primi byte
                                                  ◄─ { url: "/api/images/<id>" }
Ricetta salvata con imageUrl = "/api/images/<id>"  ─► GET /api/images/<id>  (cache immutabile)
```

- Una foto sostituita o di una ricetta eliminata viene cancellata.
- Le foto caricate ma mai salvate in una ricetta (form annullato) vengono rimosse dopo 24 ore.

### 5.3 Ingredienti: unità, pizzico e q.b.

Le regole stanno in `src/utils/units.ts`, importato **sia dal form sia dal server**, così non possono divergere.

- Unità disponibili: `g, kg, ml, l, pz, cucchiaio, cucchiaino, tazza, bicchiere, fetta, spicchio, rametto, mazzetto, pizzico, q.b.`
- Le varianti scritte a mano vengono uniformate: `QB`, `q.b`, `quanto basta` → `q.b.`; `pizzichi` → `pizzico`; `grammi` → `g`.
- Con **q.b.** la quantità è sempre vuota (`null`); con ogni altra unità è obbligatoria. La regola è controllata tre volte: nel form, dalla validazione Zod e da un vincolo `CHECK` nel database.
- Le quantità si mostrano in italiano e al plurale corretto: "2 pizzichi", "1 cucchiaio", "Pepe q.b.".

### 5.4 Calcolo delle kcal

Per ogni ingrediente il server cerca l'alimento nella tabella interna (`foods.ts`, ~110 voci), converte l'unità in grammi (con densità e pesi medi per pezzo) e calcola le kcal. La ricetta riceve un'**origine del dato**:

- `calculated`: tutti gli ingredienti sono noti;
- `estimated`: alcuni non sono noti, quindi il totale è un minimo;
- `manual`: l'utente ha impostato le kcal per porzione a mano.

Sale, pepe e spezie (`q.b.` / `pizzico`) non fanno risultare "stimata" una ricetta. I dettagli sono in [`docs/BACKEND.md` §3](docs/BACKEND.md#3-calcolo-delle-kcal).

### 5.5 Planner, spesa e meal prep

- Il planner salva un piano per settimana (sempre ancorato al lunedì) con uno slot per giorno e pasto.
- La **lista della spesa** somma gli ingredienti di tutte le ricette pianificate, scalati sulle porzioni, unendo le voci con stesso nome e unità; gli ingredienti `q.b.` compaiono una volta sola, senza quantità.
- Il **meal prep** è calcolato a regole: raggruppa le ricette da cucinare in batch, individua basi comuni e indica cosa si congela.

### 5.6 Assistente AI Chef

L'assistente è un motore a regole che gira sul server, senza modelli esterni:

1. **`nlu.ts`** normalizza il messaggio e riconosce le entità usando i dati dell'utente (titoli, ingredienti, categorie, tag) e un vocabolario italiano fisso (giorni, pasti, quantità).
2. **`assistant.ts`** riconosce l'intento (cercare ricette, pianificare, lista spesa, alleggerire una ricetta, kcal…) e costruisce la risposta.
3. **`planProposal.ts`** propone pasti solo negli slot liberi, senza mai sovrascrivere quelli già pianificati.
4. Le modifiche proposte diventano **azioni** validate (`chat.actions.ts`) che l'utente applica o scarta dalla card; se i dati sono cambiati nel frattempo l'azione viene rifiutata (`409 STALE_SUGGESTION`).

---

## 6. Sicurezza e privacy

| Rischio | Protezione |
|---|---|
| Vedere i dati di un altro utente | Ogni query filtra su `userId`; chiavi esterne composite nel DB impediscono di collegare una ricetta altrui al proprio planner; una risorsa altrui risponde 404. |
| Furto della sessione via script (XSS) | Token in cookie `httpOnly`, mai in `localStorage`; CSP di helmet in produzione. |
| Richieste da altri siti (CSRF) | Le modifiche accettano solo `application/json` (le foto solo `image/*`), tipi che un form esterno non può inviare senza permesso CORS; cookie `SameSite=Lax`. |
| Abusi | Rate limit generale, sulle nuove sessioni (20 ogni 15 min per IP) e sulla chat. |
| File malevoli come "foto" | Tipo controllato dai primi byte del file, limite 5 MB, servito con `Content-Security-Policy: default-src 'none'`. |
| Posizione GPS nelle foto | Il browser ricodifica la foto prima dell'invio, eliminando i metadati EXIF. |
| Dati non validi | Zod su ogni input, vincoli `CHECK` nel DB, variabili d'ambiente verificate all'avvio. |
| Informazioni nei log | Logger JSON che oscura token e testo dei messaggi della chat. |

---

## 7. Test e qualità

```bash
npm test        # 34 test: unità (kcal, unità) + integrazione HTTP su un DB di test
npm run lint    # type-check TypeScript (tsc --noEmit)
npm run build   # build di produzione del frontend
```

- `server/tests/calories.test.ts`: tabella alimenti, conversioni, normalizzazione delle unità, formattazione, copertura con `q.b.`.
- `server/tests/api.test.ts`: chiama le API reali su un database dedicato (`TEST_DATABASE_URL`, svuotato a ogni esecuzione) e verifica sessioni ospite, isolamento tra utenti, ricette, `q.b.`/`pizzico`, upload foto, planner, lista spesa e chat.

---

## 8. Avvio in locale

Requisiti: **Node.js 22** e **PostgreSQL ≥ 14**.

```bash
npm install                          # dipendenze + generazione client Prisma
createdb mensa_dev && createdb mensa_test
cp .env.example .env                 # compila DATABASE_URL, TEST_DATABASE_URL, JWT_SECRET
npm run db:deploy                    # applica le migrazioni
npm run dev                          # app + API su http://localhost:3000
```

Facoltativo: `npm run db:seed` crea un utente demo, `npm run db:studio` apre un'interfaccia per esplorare il database.

**Produzione:** `npm run build && npm run db:deploy && npm start`. Con `NODE_ENV=production` il cookie diventa `Secure`, la CSP è attiva e il server serve la build in `dist/`.

---

## 9. Percorso di sviluppo

| Fase | Cosa è stato fatto |
|---|---|
| **1. Prototipo** | Nato da un template Google AI Studio: solo frontend React, dati salvati nel `localStorage` e un server minimale che chiamava l'API Gemini. |
| **2. Backend completo** | Server Express modulare con PostgreSQL e Prisma; registrazione e login; CRUD ricette; calcolo kcal con tabella alimenti; planner, lista spesa e meal prep calcolati dal server; validazione Zod, gestione errori uniforme, sicurezza e test. Il frontend è stato collegato alle API e il `localStorage` eliminato. |
| **3. Assistente locale** | L'integrazione con Gemini è stata sostituita da un assistente a regole che lavora sui dati dell'utente, con azioni da confermare (Applica/Scarta) invece di modifiche automatiche. |
| **4. Meal planner e chatbot** | Rifinitura del planner (kcal per giorno e per pasto, obiettivo giornaliero) e della chat (anteprime delle azioni, suggerimenti rapidi, proposte scartate). |
| **5. Accesso libero, foto e ingredienti** | Rimossi login, registrazione e password: ogni browser riceve un ricettario ospite. Aggiunto l'upload della foto del piatto. Standardizzate le unità degli ingredienti con `pizzico` e `q.b.`. Tradotti in inglese i nomi delle sezioni e della navigazione. |

Le modifiche al database di ogni fase sono in `prisma/migrations/`, in ordine cronologico.

---

## 10. Limiti noti e possibili sviluppi

- **I dati sono legati al browser:** senza login non si sincronizzano tra dispositivi e si perdono cancellando i cookie. Si potrebbe aggiungere un codice di recupero o un login facoltativo che "adotta" il ricettario ospite.
- **Lingua mista:** navigazione e titoli delle sezioni sono in inglese; descrizioni, categorie, giorni e risposte dell'assistente sono in italiano.
- **Foto nel database:** semplice e senza servizi esterni, adatto a un progetto di questa scala. Con molti utenti converrebbe uno storage dedicato (es. S3) con CDN.
- **Assistente a regole:** capisce le richieste previste dal vocabolario, non frasi arbitrarie. L'architettura ad azioni validate permetterebbe di collegare in futuro un modello linguistico senza cambiare il resto.
- **Kcal indicative:** la tabella alimenti è pensata per uso domestico, non clinico.
- `bcryptjs` è ancora tra le dipendenze ma non è più usato: si può rimuovere.
