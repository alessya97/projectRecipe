/**
 * Tabella nutrizionale interna (kcal per 100 g di parte edibile).
 *
 * Valori indicativi arrotondati da tabelle di composizione degli alimenti
 * (CREA / USDA). Servono a un calcolo domestico, non a uso clinico.
 *
 * - `keys`: varianti del nome già normalizzate (minuscolo, senza accenti).
 *   Una chiave fa match se TUTTE le sue parole compaiono nel nome
 *   dell'ingrediente; vince la chiave con più parole (la più specifica).
 * - `density`: g per ml, per convertire unità di volume (default 1).
 * - `pieceGrams`: peso medio di 1 pezzo (per "pz").
 * - `units`: grammi per unità specifiche (fetta, gambo, spicchio…).
 */
export interface FoodEntry {
  name: string;
  keys: string[];
  kcal100: number;
  density?: number;
  pieceGrams?: number;
  units?: Record<string, number>;
}

export const FOODS: FoodEntry[] = [
  // --- Cereali, pane, pasta ---
  { name: 'Pasta secca', keys: ['pasta', 'spaghetti', 'rigatoni', 'penne', 'fusilli', 'linguine', 'trofie', 'farfalle', 'mezze maniche', 'paccheri', 'orecchiette', 'tagliatelle secche'], kcal100: 356 },
  { name: 'Pasta fresca', keys: ['pasta fresca', 'trofie fresche', 'tagliatelle', 'tagliatelle fresche', 'gnocchi'], kcal100: 280 },
  { name: 'Pasta integrale', keys: ['pasta integrale', 'spaghetti integrali', 'penne integrali'], kcal100: 340 },
  { name: 'Riso', keys: ['riso', 'riso jasmine', 'riso basmati', 'riso carnaroli', 'riso arborio', 'riso venere'], kcal100: 355 },
  { name: 'Riso cotto', keys: ['riso cotto', 'riso bollito'], kcal100: 130 },
  { name: 'Farina 00/0', keys: ['farina', 'farina 00', 'farina tipo 0', 'farina 0'], kcal100: 345 },
  { name: 'Farina integrale', keys: ['farina integrale'], kcal100: 320 },
  { name: 'Semola', keys: ['semola', 'semola rimacinata'], kcal100: 350 },
  { name: 'Couscous', keys: ['couscous', 'cous cous'], kcal100: 360 },
  { name: 'Quinoa', keys: ['quinoa'], kcal100: 368 },
  { name: 'Farro', keys: ['farro'], kcal100: 335 },
  { name: 'Orzo', keys: ['orzo perlato', 'orzo'], kcal100: 350 },
  { name: 'Avena', keys: ['avena', 'fiocchi di avena', 'fiocchi d avena'], kcal100: 380 },
  { name: 'Pane', keys: ['pane', 'pane casereccio', 'pane integrale', 'pagnotta', 'baguette'], kcal100: 265, units: { fetta: 40, fette: 40 } },
  { name: 'Pane in cassetta', keys: ['pane in cassetta', 'pancarre'], kcal100: 280, units: { fetta: 25, fette: 25 } },
  { name: 'Pangrattato', keys: ['pangrattato', 'pan grattato'], kcal100: 395 },
  { name: 'Savoiardi', keys: ['savoiardi', 'savoiardo'], kcal100: 390, pieceGrams: 10 },
  { name: 'Biscotti secchi', keys: ['biscotti'], kcal100: 430, pieceGrams: 8 },
  { name: 'Tortilla', keys: ['tortilla', 'piadina'], kcal100: 300, pieceGrams: 70 },

  // --- Legumi ---
  { name: 'Lenticchie secche', keys: ['lenticchie', 'lenticchie secche'], kcal100: 353 },
  { name: 'Lenticchie cotte', keys: ['lenticchie cotte', 'lenticchie lessate', 'lenticchie in scatola'], kcal100: 116 },
  { name: 'Ceci secchi', keys: ['ceci', 'ceci secchi'], kcal100: 364 },
  { name: 'Ceci cotti', keys: ['ceci cotti', 'ceci lessati', 'ceci in scatola'], kcal100: 139 },
  { name: 'Fagioli secchi', keys: ['fagioli', 'fagioli borlotti', 'fagioli cannellini'], kcal100: 333 },
  { name: 'Fagioli cotti', keys: ['fagioli cotti', 'fagioli lessati', 'fagioli in scatola', 'cannellini cotti', 'borlotti cotti'], kcal100: 110 },
  { name: 'Piselli', keys: ['piselli'], kcal100: 81 },
  { name: 'Edamame', keys: ['edamame'], kcal100: 121 },
  { name: 'Tofu', keys: ['tofu'], kcal100: 145 },

  // --- Verdura e frutta ---
  { name: 'Fagiolini', keys: ['fagiolini'], kcal100: 31 },
  { name: 'Asparagi', keys: ['asparagi', 'asparago'], kcal100: 20, pieceGrams: 20 },
  { name: 'Pomodoro', keys: ['pomodoro', 'pomodori', 'pomodorini', 'pomodori ciliegini'], kcal100: 18, pieceGrams: 120 },
  { name: 'Passata di pomodoro', keys: ['passata', 'passata di pomodoro', 'polpa di pomodoro', 'pelati', 'pomodori pelati'], kcal100: 30 },
  { name: 'Concentrato di pomodoro', keys: ['concentrato di pomodoro', 'doppio concentrato'], kcal100: 82 },
  { name: 'Carota', keys: ['carota', 'carote'], kcal100: 41, pieceGrams: 80 },
  { name: 'Sedano', keys: ['sedano'], kcal100: 16, pieceGrams: 40, units: { gambo: 40, gambi: 40, costa: 40, coste: 40 } },
  { name: 'Cipolla', keys: ['cipolla', 'cipolle', 'cipolla dorata', 'cipolla rossa', 'scalogno', 'cipollotto'], kcal100: 40, pieceGrams: 110 },
  { name: 'Aglio', keys: ['aglio'], kcal100: 149, pieceGrams: 40, units: { spicchio: 5, spicchi: 5 } },
  { name: 'Zucchina', keys: ['zucchina', 'zucchine'], kcal100: 17, pieceGrams: 200 },
  { name: 'Melanzana', keys: ['melanzana', 'melanzane'], kcal100: 25, pieceGrams: 300 },
  { name: 'Peperone', keys: ['peperone', 'peperoni'], kcal100: 26, pieceGrams: 160 },
  { name: 'Patata', keys: ['patata', 'patate'], kcal100: 77, pieceGrams: 170 },
  { name: 'Patata dolce', keys: ['patata dolce', 'patate dolci', 'patata americana'], kcal100: 86, pieceGrams: 200 },
  { name: 'Zucca', keys: ['zucca'], kcal100: 26 },
  { name: 'Broccoli', keys: ['broccoli', 'broccolo', 'cime di rapa'], kcal100: 34 },
  { name: 'Cavolfiore', keys: ['cavolfiore'], kcal100: 25 },
  { name: 'Spinaci', keys: ['spinaci', 'bietole', 'bieta'], kcal100: 23 },
  { name: 'Insalata', keys: ['insalata', 'lattuga', 'rucola', 'valeriana', 'songino', 'radicchio'], kcal100: 17 },
  { name: 'Funghi', keys: ['funghi', 'champignon', 'porcini'], kcal100: 22 },
  { name: 'Cetriolo', keys: ['cetriolo', 'cetrioli'], kcal100: 15, pieceGrams: 200 },
  { name: 'Mais', keys: ['mais'], kcal100: 86 },
  { name: 'Avocado', keys: ['avocado'], kcal100: 160, pieceGrams: 150 },
  { name: 'Limone', keys: ['limone', 'limoni', 'succo di limone'], kcal100: 29, density: 1.03, pieceGrams: 100 },
  { name: 'Mela', keys: ['mela', 'mele'], kcal100: 52, pieceGrams: 180 },
  { name: 'Banana', keys: ['banana', 'banane'], kcal100: 89, pieceGrams: 120 },
  { name: 'Frutti di bosco', keys: ['mirtilli', 'lamponi', 'more', 'frutti di bosco', 'fragole'], kcal100: 50 },
  { name: 'Erbe aromatiche', keys: ['rosmarino', 'basilico', 'prezzemolo', 'timo', 'salvia', 'menta', 'origano', 'erba cipollina', 'coriandolo'], kcal100: 50, units: { rametto: 1, rametti: 1, foglia: 0.5, foglie: 0.5, mazzetto: 20, ciuffo: 5 } },
  { name: 'Zenzero', keys: ['zenzero'], kcal100: 80 },

  // --- Proteine animali ---
  { name: 'Uova', keys: ['uovo', 'uova', 'uova fresche'], kcal100: 143, pieceGrams: 55 },
  { name: 'Albume', keys: ['albume', 'albumi'], kcal100: 52, pieceGrams: 33 },
  { name: 'Tuorlo', keys: ['tuorlo', 'tuorli'], kcal100: 322, pieceGrams: 17 },
  { name: 'Salmone', keys: ['salmone', 'filetti di salmone', 'filetto di salmone'], kcal100: 208, pieceGrams: 150 },
  { name: 'Salmone affumicato', keys: ['salmone affumicato'], kcal100: 117 },
  { name: 'Tonno al naturale', keys: ['tonno', 'tonno al naturale'], kcal100: 103 },
  { name: "Tonno sott'olio", keys: ['tonno sott olio', 'tonno all olio'], kcal100: 192 },
  { name: 'Merluzzo', keys: ['merluzzo', 'nasello', 'baccala', 'orata', 'branzino', 'spigola'], kcal100: 90 },
  { name: 'Gamberi', keys: ['gamberi', 'gamberetti', 'mazzancolle'], kcal100: 85 },
  { name: 'Petto di pollo', keys: ['pollo', 'petto di pollo', 'fesa di tacchino', 'tacchino'], kcal100: 110 },
  { name: 'Cosce di pollo', keys: ['cosce di pollo', 'sovracosce'], kcal100: 180 },
  { name: 'Manzo magro', keys: ['manzo', 'vitello', 'fesa di manzo', 'bistecca'], kcal100: 150 },
  { name: 'Macinato', keys: ['macinato', 'carne macinata', 'macinato di manzo'], kcal100: 230 },
  { name: 'Maiale', keys: ['maiale', 'lonza', 'salsiccia'], kcal100: 240 },
  { name: 'Prosciutto cotto', keys: ['prosciutto cotto'], kcal100: 215, units: { fetta: 20, fette: 20 } },
  { name: 'Prosciutto crudo', keys: ['prosciutto crudo', 'speck', 'bresaola'], kcal100: 240, units: { fetta: 15, fette: 15 } },
  { name: 'Pancetta', keys: ['pancetta', 'guanciale'], kcal100: 450 },

  // --- Latticini ---
  { name: 'Latte intero', keys: ['latte', 'latte intero'], kcal100: 64, density: 1.03 },
  { name: 'Latte parzialmente scremato', keys: ['latte parzialmente scremato', 'latte scremato'], kcal100: 46, density: 1.03 },
  { name: 'Bevanda vegetale', keys: ['latte di soia', 'latte di avena', 'latte di mandorla', 'bevanda vegetale'], kcal100: 40, density: 1.03 },
  { name: 'Yogurt bianco', keys: ['yogurt', 'yogurt bianco'], kcal100: 61, density: 1.05, pieceGrams: 125 },
  { name: 'Yogurt greco', keys: ['yogurt greco'], kcal100: 97, density: 1.05, pieceGrams: 170 },
  { name: 'Panna', keys: ['panna', 'panna fresca', 'panna da cucina'], kcal100: 300, density: 1.0 },
  { name: 'Burro', keys: ['burro'], kcal100: 717 },
  { name: 'Mascarpone', keys: ['mascarpone'], kcal100: 455 },
  { name: 'Ricotta', keys: ['ricotta'], kcal100: 146 },
  { name: 'Mozzarella', keys: ['mozzarella', 'fior di latte', 'burrata'], kcal100: 253, pieceGrams: 125 },
  { name: 'Feta', keys: ['feta'], kcal100: 264 },
  { name: 'Parmigiano', keys: ['parmigiano', 'parmigiano reggiano', 'grana', 'grana padano'], kcal100: 392 },
  { name: 'Pecorino', keys: ['pecorino', 'pecorino romano'], kcal100: 387 },

  // --- Condimenti, grassi, dispensa ---
  { name: "Olio d'oliva", keys: ['olio', 'olio extravergine', 'olio d oliva', 'olio di oliva', 'olio evo', 'olio di semi'], kcal100: 884, density: 0.92 },
  { name: 'Pesto genovese', keys: ['pesto', 'pesto genovese', 'pesto alla genovese'], kcal100: 450 },
  { name: 'Salsa di soia', keys: ['salsa di soia', 'soia', 'tamari'], kcal100: 53, density: 1.15 },
  { name: 'Aceto', keys: ['aceto', 'aceto balsamico', 'aceto di mele'], kcal100: 20, density: 1.01 },
  { name: 'Maionese', keys: ['maionese'], kcal100: 680 },
  { name: 'Senape', keys: ['senape'], kcal100: 66 },
  { name: 'Miele', keys: ['miele', 'miele millefiori'], kcal100: 304, density: 1.42 },
  { name: 'Zucchero', keys: ['zucchero', 'zucchero semolato', 'zucchero di canna', 'zucchero a velo'], kcal100: 392, density: 0.85 },
  { name: 'Sciroppo d acero', keys: ['sciroppo d acero', 'sciroppo di acero'], kcal100: 260, density: 1.32 },
  { name: 'Cacao amaro', keys: ['cacao', 'cacao amaro'], kcal100: 355 },
  { name: 'Cioccolato fondente', keys: ['cioccolato', 'cioccolato fondente'], kcal100: 545 },
  { name: 'Lievito di birra secco', keys: ['lievito di birra secco', 'lievito secco'], kcal100: 325 },
  { name: 'Lievito di birra fresco', keys: ['lievito di birra', 'lievito fresco'], kcal100: 105, pieceGrams: 25, units: { cubetto: 25, panetto: 25 } },
  { name: 'Lievito per dolci', keys: ['lievito per dolci', 'lievito chimico', 'bicarbonato'], kcal100: 150, units: { bustina: 16 } },
  { name: 'Pinoli', keys: ['pinoli', 'pinoli tostati'], kcal100: 673 },
  { name: 'Frutta secca', keys: ['noci', 'mandorle', 'nocciole', 'anacardi', 'pistacchi'], kcal100: 600 },
  { name: 'Semi', keys: ['semi di sesamo', 'sesamo', 'semi di chia', 'semi di lino', 'semi di girasole', 'semi di zucca'], kcal100: 570 },
  { name: 'Burro di arachidi', keys: ['burro di arachidi', 'burro d arachidi'], kcal100: 590 },
  { name: 'Olive', keys: ['olive', 'olive taggiasche', 'olive nere', 'olive verdi'], kcal100: 145 },
  { name: 'Capperi', keys: ['capperi'], kcal100: 23 },
  { name: 'Brodo vegetale', keys: ['brodo', 'brodo vegetale', 'brodo di pollo'], kcal100: 5 },
  { name: 'Vino', keys: ['vino', 'vino bianco', 'vino rosso'], kcal100: 75, density: 0.99 },

  // --- Zero o quasi zero kcal ---
  { name: 'Acqua', keys: ['acqua', 'acqua tiepida', 'acqua frizzante'], kcal100: 0 },
  { name: 'Sale', keys: ['sale', 'sale fino', 'sale grosso', 'sale in fiocchi'], kcal100: 0, units: { pizzico: 0.5 } },
  { name: 'Pepe e spezie', keys: ['pepe', 'pepe nero', 'paprika', 'curcuma', 'cumino', 'cannella', 'noce moscata', 'peperoncino', 'curry'], kcal100: 280, units: { pizzico: 0.3 } },
  { name: 'Caffè', keys: ['caffe', 'caffe espresso'], kcal100: 2 },
  { name: 'Tè', keys: ['te', 'tisana'], kcal100: 1 },
];
