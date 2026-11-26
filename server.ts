import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY non configurata nel server. Verifica le impostazioni Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const VALID_DAYS = [
  'Lunedì',
  'Martedì',
  'Mercoledì',
  'Giovedì',
  'Venerdì',
  'Sabato',
  'Domenica',
];

const VALID_SLOTS = ['Colazione', 'Pranzo', 'Cena'];

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const { messages, recipes, currentPlan } = req.body as {
        messages: { role: 'user' | 'assistant'; content: string }[];
        recipes: Array<{
          id: string;
          title: string;
          category: string;
          prepTimeMinutes: number;
          servings: number;
          tags: string[];
          mealPrepNotes: string;
          ingredients: Array<{ name: string; quantity: number; unit: string }>;
        }>;
        currentPlan: Array<{
          day: string;
          slot: string;
          recipeId: string;
          servings: number;
          note?: string;
        }>;
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: 'Messaggi mancanti nella richiesta.' });
      }

      const ai = getAiClient();

      const recipeCatalogSummary = (recipes || []).map((r) => ({
        id: r.id,
        title: r.title,
        category: r.category,
        prepTimeMinutes: r.prepTimeMinutes,
        servings: r.servings,
        tags: r.tags,
        mealPrepNotes: r.mealPrepNotes,
        ingredients: r.ingredients.map((i) => `${i.quantity} ${i.unit} ${i.name}`),
      }));

      const planSummary = (currentPlan || []).map((p) => {
        const match = (recipes || []).find((r) => r.id === p.recipeId);
        return {
          day: p.day,
          slot: p.slot,
          recipeId: p.recipeId,
          recipeTitle: match?.title ?? 'Ricetta sconosciuta',
          servings: p.servings,
          note: p.note ?? '',
        };
      });

      const systemInstruction = `Sei l'assistente personale di Meal Prep per l'app "Mensa". Rispondi sempre in italiano naturale, chiaro e pratico.

CATALOGO PERSONALE DELL'UTENTE (usa ESCLUSIVAMENTE questi ID e titoli quando proponi pasti dal ricettario):
${JSON.stringify(recipeCatalogSummary, null, 2)}

PIANO SETTIMANALE CORRENTE:
${JSON.stringify(planSummary, null, 2)}

REGOLE FONDAMENTALI:
1. Dai sempre la priorità assoluta alle ricette già presenti nel catalogo personale dell'utente.
2. Quando proponi modifiche o un piano settimanale in \`proposedMeals\`, ogni elemento DEVE usare esattamente \`recipeId\` e \`recipeTitle\` presenti nel catalogo dell'utente. Non inventare mai ID falsi né spacciare piatti esterni come se fossero nel ricettario.
3. I giorni validi sono esclusivamente: ${VALID_DAYS.join(', ')}. Gli slot validi sono esclusivamente: ${VALID_SLOTS.join(', ')}.
4. Ottimizza in ottica meal prep: riutilizza basi (es. ragù di lenticchie o riso jasmine) su più giorni, suggerisci doppie porzioni quando ha senso, e specifica nella nota breve del pasto come prepararlo in anticipo.
5. Se l'utente chiede un tipo di piatto che NON esiste ancora nel catalogo (es. una vellutata o un secondo di carne non presente), dillo chiaramente in \`reply\` e puoi opzionalmente compilare \`suggestedRecipe\` con una bozza pronta da salvare, lasciando invece \`proposedMeals\` solo con ricette reali del catalogo.
6. Se la richiesta è puramente informativa e non richiede modifiche al calendario, lascia \`proposedMeals\` vuoto (\`[]\`).`;

      const conversationPrompt = messages
        .slice(-10)
        .map((m) => `${m.role === 'user' ? 'Utente' : 'Assistente'}: ${m.content}`)
        .join('\n\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: conversationPrompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description:
                  'Risposta conversazionale in italiano chiara e pratica sul piano o consiglio richiesto.',
              },
              proposedMeals: {
                type: Type.ARRAY,
                description:
                  'Elenco opzionale di pasti da applicare al planner settimanale usando esclusivamente recipeId dal catalogo personale.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    day: { type: Type.STRING },
                    slot: { type: Type.STRING },
                    recipeId: { type: Type.STRING },
                    recipeTitle: { type: Type.STRING },
                    servings: { type: Type.INTEGER },
                    note: { type: Type.STRING },
                  },
                  required: ['day', 'slot', 'recipeId', 'recipeTitle', 'servings'],
                },
              },
              batchPrepTips: {
                type: Type.ARRAY,
                description: 'Consigli pratici opzionali di preparazione anticipata / batch cooking.',
                items: { type: Type.STRING },
              },
              suggestedRecipe: {
                type: Type.OBJECT,
                description:
                  'Compila SOLO se l’utente chiede un piatto assente dal ricettario e vuoi proporne l’aggiunta.',
                properties: {
                  title: { type: Type.STRING },
                  category: { type: Type.STRING },
                  prepTimeMinutes: { type: Type.INTEGER },
                  servings: { type: Type.INTEGER },
                  tags: { type: Type.ARRAY, items: { type: Type.STRING } },
                  mealPrepNotes: { type: Type.STRING },
                  ingredients: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        quantity: { type: Type.NUMBER },
                        unit: { type: Type.STRING },
                        aisle: { type: Type.STRING },
                      },
                      required: ['name', 'quantity', 'unit', 'aisle'],
                    },
                  },
                  steps: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: [
                  'title',
                  'category',
                  'prepTimeMinutes',
                  'servings',
                  'tags',
                  'mealPrepNotes',
                  'ingredients',
                  'steps',
                ],
              },
            },
            required: ['reply'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);

      // Sanitize proposedMeals against actual recipe IDs so no invalid ID ever enters client state
      const validIds = new Set((recipes || []).map((r) => r.id));
      const sanitizedMeals = Array.isArray(parsed.proposedMeals)
        ? parsed.proposedMeals.filter(
            (m: { day?: string; slot?: string; recipeId?: string }) =>
              m &&
              typeof m.recipeId === 'string' &&
              validIds.has(m.recipeId) &&
              VALID_DAYS.includes(m.day ?? '') &&
              VALID_SLOTS.includes(m.slot ?? ''),
          )
        : [];

      res.json({
        reply: parsed.reply || 'Ecco una proposta basata sul tuo ricettario.',
        proposedMeals: sanitizedMeals,
        batchPrepTips: Array.isArray(parsed.batchPrepTips) ? parsed.batchPrepTips : [],
        suggestedRecipe: parsed.suggestedRecipe ?? undefined,
      });
    } catch (err: unknown) {
      console.error('Error in /api/chat:', err);
      const message =
        err instanceof Error ? err.message : 'Errore durante la comunicazione con Gemini AI.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/batch-prep', async (req, res) => {
    try {
      const { recipes, currentPlan } = req.body as {
        recipes: Array<{
          id: string;
          title: string;
          prepTimeMinutes: number;
          servings: number;
          mealPrepNotes: string;
          ingredients: Array<{ name: string; quantity: number; unit: string }>;
        }>;
        currentPlan: Array<{
          day: string;
          slot: string;
          recipeId: string;
          servings: number;
          note?: string;
        }>;
      };

      if (!Array.isArray(currentPlan) || currentPlan.length === 0) {
        return res.status(400).json({ error: 'Aggiungi almeno un pasto al planner settimanale.' });
      }

      const ai = getAiClient();

      const plannedDetails = currentPlan
        .map((p) => {
          const rec = (recipes || []).find((r) => r.id === p.recipeId);
          if (!rec) return null;
          return {
            day: p.day,
            slot: p.slot,
            title: rec.title,
            plannedServings: p.servings,
            prepTimeMinutes: rec.prepTimeMinutes,
            mealPrepNotes: rec.mealPrepNotes,
            ingredients: rec.ingredients,
          };
        })
        .filter(Boolean);

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Genera una guida pratica di Batch Cooking / Meal Prep per questo piano settimanale:\n${JSON.stringify(plannedDetails, null, 2)}`,
        config: {
          systemInstruction:
            'Sei uno chef esperto di meal prep domestico. Crea un piano operativo sintetico in italiano diviso in fasi (es. Domenica - Basi & Cotture Lunghe, In Settimana - Assemblaggio Rapido) e consigli di conservazione in frigo/freezer basati esclusivamente sulle ricette fornite.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              timeline: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    phase: { type: Type.STRING },
                    tasks: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: ['phase', 'tasks'],
                },
              },
              storageTips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['summary', 'timeline', 'storageTips'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err: unknown) {
      console.error('Error in /api/batch-prep:', err);
      const message =
        err instanceof Error ? err.message : 'Impossibile generare la guida batch cooking.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mensa server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
