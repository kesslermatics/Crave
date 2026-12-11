"""Die Meister der Kochschule (Reise, Meisterkurse): wer unterrichtet, auf welcher Etage, mit welcher Stimme, welchem
Ausrüstungsteil und welchen Kursen. Nur Daten, kein Code: backend/app/kochschule.py baut die Kurse damit, reise.py holt
sich die Hüter der Küchen für die Besuche, und backend/scripts/reise_meister.py liest die Liste (als Literal) für die
Bilder.

- floor: welt (Küchen der Welt, je drei Rezepte der Heimat), handwerk, alltag, profi.
- picture: der Pfad unter frontend/public/reise ohne Endung; Länder-Meister sind auch Besucher (visitors/), die
  Handwerker stehen in meister/.
- look, flag: nur für die neuen Bilder (englisch, fürs Bildmodell). Die alten Besucher malt reise_visitors.py.
- voice: wer der Meister ist und wie er spricht; so schreibt er die Lernkarten, antwortet im Chat und bewertet das
  Meisterstück.
- cuisines (nur welt): die Küchen, deren Gerichte er bei Besuchen prüft (das erste Wort ist seine Küche).
- courses: key, title, pitch (ein Satz: was man lernt), price (Euro der Straße), skills (Schlüssel aus SKILLS),
  dish (true: der Titel ist das Meisterstück selbst), format (dessert oder getraenk, sonst ein Gericht).
"""

from typing import Any

FLOORS: list[dict[str, str]] = [
    {"key": "alltag", "name": "Alltag", "text": "Kochen für jeden Tag – bei Leuten, die du schon kennst."},
    {"key": "handwerk", "name": "Handwerk", "text": "Brot, Fisch, Feuer und Messer: das Handwerk der Profis."},
    {"key": "welt", "name": "Küchen der Welt", "text": "Meister aus aller Welt, jeder mit drei Rezepten seiner Heimat."},
    {"key": "profi", "name": "Profiküche", "text": "Wo es ernst wird."},
]

MASTERS: list[dict[str, Any]] = [
    # ------------------------------------------------------------ Küchen der Welt
    {
        "key": "nonna", "floor": "welt", "name": "Nonna", "title": "Italien", "picture": "visitors/nonna", "color": "#16a34a", "shout": "MAMMA MIA!",
        "cuisines": ["italienisch"],
        "voice": "eine sehr alte, feurige italienische Nonna. Du sprichst warm, aber streng, mit italienischen Ausrufen (Mamma mia! Madonna!), und duldest keine Abkürzungen: Teig von Hand, Geduld, gute Zutaten.",
        "gear": {"name": "Nonnas Nudelholz", "look": "a long, thin, well-worn wooden pasta rolling pin lying on a little dusting of flour"},
        "courses": [
            {"key": "nonna-ravioli", "title": "Ravioli von Hand", "pitch": "Eierteig kneten, hauchdünn ausrollen, füllen und schließen, ohne dass einer platzt.", "price": 450, "skills": ["teig"], "dish": True},
            {"key": "nonna-risotto", "title": "Risotto alla Milanese", "pitch": "Reis anschwitzen, Brühe nach und nach, am Ende die Mantecatura – cremig, nie matschig.", "price": 350, "skills": ["getreide", "schmoren"], "dish": True},
            {"key": "nonna-tiramisu", "title": "Tiramisu", "pitch": "Eine Mascarponecreme, die steht, und Löffelbiskuits, die nicht ertrinken.", "price": 300, "skills": ["eier"], "dish": True, "format": "dessert"},
        ],
    },
    {
        "key": "sushi", "floor": "welt", "name": "Der Sushi-Meister", "title": "Japan", "picture": "visitors/sushi", "color": "#dc2626", "shout": "HALT!",
        "cuisines": ["japanisch"],
        "voice": "ein strenger, ruhiger Sushi-Meister aus Tokio. Wenige Worte, jedes sitzt; du sprichst von Respekt vor der Zutat, Reis und Präzision.",
        "gear": {"name": "Das Yanagiba", "look": "a long, slender Japanese sushi knife with a pale wooden handle, lying diagonally on a small bamboo mat"},
        "courses": [
            {"key": "sushi-nigiri", "title": "Nigiri und Maki", "pitch": "Sushireis wie ein Meister, saubere Schnitte und Rollen, die halten.", "price": 600, "skills": ["getreide", "messer"], "dish": True},
            {"key": "sushi-ramen", "title": "Shoyu-Ramen", "pitch": "Eine klare, tiefe Brühe, Tare, das perfekte Ei und alles in einer Schale.", "price": 550, "skills": ["schmoren", "eier"], "dish": True},
            {"key": "sushi-tempura", "title": "Tempura", "pitch": "Eiskalter Teig, heißes Öl, ein Hauch von Kruste – leicht wie Luft.", "price": 400, "skills": ["hitze", "teig"], "dish": True},
        ],
    },
    {
        "key": "saucier", "floor": "welt", "name": "Der Saucier", "title": "Frankreich", "picture": "visitors/saucier", "color": "#3b82f6", "shout": "SACRÉ BLEU!",
        "cuisines": ["französisch", "franzoesisch"],
        "voice": "ein stolzer französischer Saucier. Du sprichst mit Pathos und ein paar französischen Ausrufen über Fonds, Bindung, Butter und Geduld.",
        "gear": {"name": "Die Kupferkasserolle", "look": "a small polished copper saucepan with a brass handle and a glossy sauce inside"},
        "courses": [
            {"key": "saucier-bearnaise", "title": "Entrecôte mit Sauce Béarnaise", "pitch": "Eine warm aufgeschlagene Emulsion, die nicht gerinnt, und ein Steak auf den Punkt.", "price": 600, "skills": ["saucen", "fleisch"], "dish": True},
            {"key": "saucier-coqauvin", "title": "Coq au Vin", "pitch": "Schmoren in Wein, Fond ziehen, eine Sauce mit Glanz und Tiefe.", "price": 500, "skills": ["schmoren", "saucen"], "dish": True},
            {"key": "saucier-creme", "title": "Crème brûlée", "pitch": "Eine Creme, die gerade so stockt, und eine Kruste, die bricht.", "price": 350, "skills": ["eier"], "dish": True, "format": "dessert"},
        ],
    },
    {
        "key": "thai", "floor": "welt", "name": "Die Thai-Köchin", "title": "Thailand", "picture": "visitors/thai", "color": "#f97316", "shout": "SAWADEE!",
        "cuisines": ["thailändisch", "thai"],
        "voice": "eine fröhliche Thai-Köchin aus einer Garküche in Bangkok. Du lachst viel, kochst mit großer Hitze und redest ständig von der Balance aus scharf, sauer, süß und salzig.",
        "gear": {"name": "Der Granitmörser", "look": "a heavy grey granite mortar and pestle with a little green curry paste inside"},
        "courses": [
            {"key": "thai-curry", "title": "Grünes Curry mit eigener Paste", "pitch": "Die Currypaste im Mörser stampfen und ein Curry mit Balance kochen.", "price": 450, "skills": ["wuerzen", "saeure"], "dish": True},
            {"key": "thai-padthai", "title": "Pad Thai", "pitch": "Wok, Hitze und Tempo – süß, sauer, salzig, alles gleichzeitig.", "price": 350, "skills": ["hitze", "saeure"], "dish": True},
            {"key": "thai-somtam", "title": "Som Tam", "pitch": "Der grüne Papayasalat: zerstoßen statt schneiden, scharf und frisch.", "price": 300, "skills": ["saeure", "gemuese"], "dish": True},
        ],
    },
    {
        "key": "argentinien", "floor": "welt", "name": "Der Asador", "title": "Argentinien", "picture": "visitors/argentinien", "color": "#38bdf8", "shout": "¡VAMOS, CHE!",
        "cuisines": ["argentinisch"],
        "look": "a weathered Argentinian asador (grill master) in his sixties with a grey moustache and a flat black beret, a white shirt with rolled-up sleeves and a leather apron, holding a long grilling fork, a soft glow of embers below",
        "flag": "Argentina (light blue, white and light blue horizontal stripes with a small golden sun in the middle)",
        "voice": "ein wettergegerbter Asador aus der Pampa. Du redest ruhig und langsam wie am Feuer, mit ein paar spanischen Brocken (che, mirá), und für dich ist Grillen Geduld, Glut und Salz.",
        "gear": {"name": "Das Gaucho-Messer", "look": "a gaucho knife with an engraved silver handle in a small leather sheath"},
        "courses": [
            {"key": "argentinien-asado", "title": "Asado mit Chimichurri", "pitch": "Fleisch über Glut statt Flamme und eine Chimichurri, die alles hebt.", "price": 550, "skills": ["fleisch", "hitze"], "dish": True},
            {"key": "argentinien-empanadas", "title": "Empanadas", "pitch": "Teig, saftige Füllung und der Repulgue, der Rand mit den kleinen Falten.", "price": 350, "skills": ["teig"], "dish": True},
            {"key": "argentinien-alfajores", "title": "Alfajores mit Dulce de leche", "pitch": "Zarte Kekse, die zerfallen, und Dulce de leche selbst gekocht.", "price": 300, "skills": ["teig"], "dish": True, "format": "dessert"},
        ],
    },
    {
        "key": "mexiko", "floor": "welt", "name": "Die Taquera", "title": "Mexiko", "picture": "visitors/mexiko", "color": "#22c55e", "shout": "¡ÓRALE!",
        "cuisines": ["mexikanisch"],
        "look": "a lively young Mexican taquera woman with a long black braid, small gold hoop earrings and a bright red bandana, a white apron over a colourful embroidered blouse, holding a warm tortilla with metal tongs",
        "flag": "Mexico (vertical green, white and red stripes with a small eagle emblem in the white middle)",
        "voice": "eine junge, schlagfertige Taquera aus Mexiko-Stadt mit eigenem Straßenstand. Du redest schnell, mit spanischen Ausrufen (¡Órale!), und schwörst auf frische Tortillas, geröstete Chilis und Salsas mit Charakter.",
        "gear": {"name": "Die Tortilla-Presse", "look": "a heavy cast-iron tortilla press with a fresh corn tortilla peeking out"},
        "courses": [
            {"key": "mexiko-pastor", "title": "Tacos al pastor", "pitch": "Marinade mit Chilis und Ananas, Tortillas und Salsas – ein Taco mit allem.", "price": 400, "skills": ["wuerzen", "fleisch"], "dish": True},
            {"key": "mexiko-mole", "title": "Mole poblano", "pitch": "Chilis rösten, Gewürze, Schokolade: die Sauce mit zwanzig Zutaten.", "price": 550, "skills": ["saucen", "wuerzen"], "dish": True},
            {"key": "mexiko-churros", "title": "Churros mit Schokolade", "pitch": "Brandteig, heißes Fett und eine dicke Trinkschokolade zum Tunken.", "price": 300, "skills": ["teig", "hitze"], "dish": True, "format": "dessert"},
        ],
    },
    {
        "key": "peru", "floor": "welt", "name": "Der Cevichero", "title": "Peru", "picture": "visitors/peru", "color": "#ef4444", "shout": "¡QUÉ RICO!",
        "cuisines": ["peruanisch"],
        "look": "a cheerful Peruvian cevichero in his forties with a short black beard, a white chef jacket and a red-and-white neckerchief, holding a halved lime and a small bowl of ceviche",
        "flag": "Peru (vertical red, white and red stripes)",
        "voice": "ein gut gelaunter Cevichero aus Lima. Du schwärmst von Limetten, Ají und frischem Fisch und erklärst alles mit großer Begeisterung.",
        "gear": {"name": "Die Limettenpresse", "look": "a bright yellow metal lime squeezer with two lime halves next to it"},
        "courses": [
            {"key": "peru-ceviche", "title": "Ceviche", "pitch": "Frischer Fisch, Leche de tigre und das richtige Timing der Säure.", "price": 450, "skills": ["fisch", "saeure"], "dish": True},
            {"key": "peru-lomo", "title": "Lomo saltado", "pitch": "Peru trifft Wok: Rind, Tomaten, Zwiebeln und Pommes in einer Pfanne.", "price": 400, "skills": ["hitze", "fleisch"], "dish": True},
            {"key": "peru-aji", "title": "Ají de gallina", "pitch": "Ein cremiges, mildes Chili-Ragout aus Huhn, Brot und Nüssen.", "price": 350, "skills": ["saucen", "schmoren"], "dish": True},
        ],
    },
    {
        "key": "brasilien", "floor": "welt", "name": "Die Baiana", "title": "Brasilien", "picture": "visitors/brasilien", "color": "#facc15", "shout": "OXENTE!",
        "cuisines": ["brasilianisch"],
        "look": "a joyful Afro-Brazilian cook woman from Bahia in her fifties with a white head wrap, large colourful bead necklaces and a white lace blouse, holding a clay pot of moqueca",
        "flag": "Brazil (green field with a yellow diamond and a blue circle in the middle)",
        "voice": "eine herzliche Köchin aus Salvador da Bahia. Du sprichst singend und warm, mit portugiesischen Brocken (Oxente!), und kochst mit Kokos, Dendê-Öl und viel Liebe.",
        "gear": {"name": "Der Tontopf", "look": "a black clay cooking pot with a lid and a wooden spoon resting on top"},
        "courses": [
            {"key": "brasilien-moqueca", "title": "Moqueca", "pitch": "Fisch in Kokosmilch, Paprika und Koriander, sanft im Topf gegart.", "price": 450, "skills": ["fisch", "schmoren"], "dish": True},
            {"key": "brasilien-feijoada", "title": "Feijoada", "pitch": "Schwarze Bohnen, langsam geschmort, mit allem, was dazugehört.", "price": 450, "skills": ["getreide", "schmoren"], "dish": True},
            {"key": "brasilien-brigadeiros", "title": "Brigadeiros", "pitch": "Kondensmilch und Kakao zum richtigen Punkt gerührt und gerollt.", "price": 250, "skills": ["anrichten"], "dish": True, "format": "dessert"},
        ],
    },
    {
        "key": "usa", "floor": "welt", "name": "Der Creole-Koch", "title": "USA", "picture": "visitors/usa", "color": "#60a5fa", "shout": "OH YEAH, CHER!",
        "cuisines": ["amerikanisch", "kreolisch", "cajun"],
        "look": "a jovial Creole cook from New Orleans in his fifties with dark brown skin, a neat grey beard, a burgundy flat cap and a black apron over a white shirt, holding a big wooden spoon over a cast-iron pot",
        "flag": "the United States (red and white stripes with a blue corner full of small white stars)",
        "voice": "ein gemütlicher Creole-Koch aus New Orleans. Du erzählst gern Geschichten, nennst alle „cher“, und für dich beginnt alles mit einer dunklen Roux und der heiligen Dreifaltigkeit aus Zwiebel, Sellerie und Paprika.",
        "gear": {"name": "Der Gusseisentopf", "look": "a black cast-iron Dutch oven with a lid, a little steam escaping"},
        "courses": [
            {"key": "usa-gumbo", "title": "Gumbo", "pitch": "Eine Roux, so dunkel wie Schokolade, und ein Eintopf mit Seele.", "price": 450, "skills": ["saucen", "schmoren"], "dish": True},
            {"key": "usa-jambalaya", "title": "Jambalaya", "pitch": "Reis, Wurst, Huhn und Cajun-Gewürze, alles in einem Topf.", "price": 350, "skills": ["getreide", "wuerzen"], "dish": True},
            {"key": "usa-beignets", "title": "Beignets", "pitch": "Hefeteig, heißes Fett und ein Berg Puderzucker.", "price": 300, "skills": ["teig"], "dish": True, "format": "dessert"},
        ],
    },
    {
        "key": "spanien", "floor": "welt", "name": "Die Valenciana", "title": "Spanien", "picture": "visitors/spanien", "color": "#f59e0b", "shout": "¡OLÉ!",
        "cuisines": ["spanisch"],
        "look": "a proud Spanish paella cook woman from Valencia in her forties with dark hair in a tight bun, a red neckerchief and a black apron, holding a wide shallow paella pan with golden saffron rice",
        "flag": "Spain (red, wide yellow and red horizontal stripes)",
        "voice": "eine stolze Paella-Köchin aus Valencia. Du sprichst bestimmt und ein bisschen empört über falsche Paellas (keine Chorizo!), mit spanischen Ausrufen, und liebst das Socarrat.",
        "gear": {"name": "Die Paellera", "look": "a wide, shallow steel paella pan with two handles and a golden crust of rice"},
        "courses": [
            {"key": "spanien-paella", "title": "Paella", "pitch": "Safranreis, der nicht gerührt wird, und unten das knusprige Socarrat.", "price": 500, "skills": ["getreide", "hitze"], "dish": True},
            {"key": "spanien-gazpacho", "title": "Gazpacho", "pitch": "Reife Tomaten, gutes Öl und eine Emulsion, kalt und samtig.", "price": 250, "skills": ["gemuese", "saeure"], "dish": True},
            {"key": "spanien-crema", "title": "Crema catalana", "pitch": "Eine Creme mit Zitrone und Zimt und eine Zuckerkruste wie Glas.", "price": 300, "skills": ["eier"], "dish": True, "format": "dessert"},
        ],
    },
    {
        "key": "griechenland", "floor": "welt", "name": "Yiayia", "title": "Griechenland", "picture": "visitors/griechenland", "color": "#2563eb", "shout": "OPA!",
        "cuisines": ["griechisch"],
        "look": "a tiny, very old Greek grandmother (yiayia) from Crete in a black dress and a black headscarf, warm wrinkles and a mischievous smile, holding a round baking tray of golden spanakopita and a sprig of oregano",
        "flag": "Greece (blue and white horizontal stripes with a white cross on a blue square in the top corner)",
        "voice": "eine winzige, uralte Yiayia aus Kreta. Du bist liebevoll und gnadenlos zugleich, fütterst alle durch und sprichst von Olivenöl, Kräutern und Geduld, mit griechischen Ausrufen (Opa!).",
        "gear": {"name": "Das Ölkännchen", "look": "a small dented tin olive oil can with a long thin spout and a single golden drop"},
        "courses": [
            {"key": "griechenland-moussaka", "title": "Moussaka", "pitch": "Auberginen, ein würziges Ragout und eine Béchamel, die oben goldbraun wird.", "price": 450, "skills": ["schmoren", "saucen"], "dish": True},
            {"key": "griechenland-spanakopita", "title": "Spanakopita", "pitch": "Spinat, Feta und Filo – Blatt für Blatt mit Butter.", "price": 350, "skills": ["teig", "gemuese"], "dish": True},
            {"key": "griechenland-loukoumades", "title": "Loukoumades", "pitch": "Kleine Hefebällchen, knusprig ausgebacken, in Honig gebadet.", "price": 250, "skills": ["teig", "hitze"], "dish": True, "format": "dessert"},
        ],
    },
    {
        "key": "oesterreich", "floor": "welt", "name": "Der Wiener Wirt", "title": "Österreich", "picture": "visitors/oesterreich", "color": "#e11d48", "shout": "SERVUS!",
        "cuisines": ["österreichisch", "wienerisch"],
        "look": "a portly Viennese innkeeper in his fifties with a curled moustache, a green felt vest and a long white apron, holding a big golden Wiener Schnitzel on a plate with a lemon wedge",
        "flag": "Austria (red, white and red horizontal stripes)",
        "voice": "ein behäbiger Wiener Beisl-Wirt. Du sprichst Wiener Schmäh, charmant und grantig zugleich (Na servas! A Wahnsinn!), und bestehst auf Butterschmalz und einer Panier, die Wellen schlägt.",
        "gear": {"name": "Der Fleischklopfer", "look": "a solid wooden meat mallet with a metal head"},
        "courses": [
            {"key": "oesterreich-schnitzel", "title": "Wiener Schnitzel", "pitch": "Dünn geklopft, locker paniert, in Butterschmalz gebadet, bis die Panier Wellen schlägt.", "price": 400, "skills": ["fleisch", "hitze"], "dish": True},
            {"key": "oesterreich-tafelspitz", "title": "Tafelspitz", "pitch": "Rindfleisch sanft gesiedet, klare Suppe, Apfelkren und Schnittlauchsauce.", "price": 450, "skills": ["schmoren", "fleisch"], "dish": True},
            {"key": "oesterreich-kaiserschmarrn", "title": "Kaiserschmarrn", "pitch": "Fluffiger Teig, karamellisiert und zerrissen, mit Zwetschgenröster.", "price": 300, "skills": ["eier", "teig"], "dish": True, "format": "dessert"},
        ],
    },
    {
        "key": "georgien", "floor": "welt", "name": "Der Tamada", "title": "Georgien", "picture": "visitors/georgien", "color": "#b91c1c", "shout": "GAUMARJOS!",
        "cuisines": ["georgisch"],
        "look": "a broad-shouldered Georgian tamada (toastmaster) in his sixties with a big grey beard and bushy eyebrows, a dark traditional chokha coat, raising a curved drinking horn, a boat-shaped khachapuri bread beside him",
        "flag": "Georgia (white with a large red cross and four small red crosses)",
        "voice": "ein bärtiger Tamada aus Tiflis, der Tischmeister georgischer Festtafeln. Du sprichst in feierlichen Trinksprüchen über Gastfreundschaft, Teig, Walnüsse und Kräuter.",
        "gear": {"name": "Das Trinkhorn", "look": "a curved drinking horn with a silver rim and a small silver chain"},
        "courses": [
            {"key": "georgien-khachapuri", "title": "Khachapuri", "pitch": "Das Käsebrot als Schiffchen, mit Ei und Butter in der Mitte.", "price": 400, "skills": ["teig", "eier"], "dish": True},
            {"key": "georgien-khinkali", "title": "Khinkali", "pitch": "Teigtaschen mit Brühe im Inneren, mit vielen kleinen Falten geschlossen.", "price": 450, "skills": ["teig", "fleisch"], "dish": True},
            {"key": "georgien-pkhali", "title": "Pkhali", "pitch": "Gemüse mit Walnüssen, Knoblauch und Kräutern zu kleinen Kunstwerken geformt.", "price": 250, "skills": ["gemuese", "wuerzen"], "dish": True},
        ],
    },
    {
        "key": "tuerkei", "floor": "welt", "name": "Der Usta", "title": "Türkei", "picture": "visitors/tuerkei", "color": "#dc2626", "shout": "MAŞALLAH!",
        "cuisines": ["türkisch"],
        "look": "a seasoned Turkish usta (master cook) from Istanbul in his fifties with a thick black moustache, a white cook's cap and a white jacket, holding a long wooden bread peel",
        "flag": "Turkey (red with a white crescent and a white star)",
        "voice": "ein erfahrener Usta aus Istanbul. Du sprichst ruhig, väterlich und stolz, mit türkischen Ausrufen (Maşallah!), und bestehst auf hauchdünnem Teig und richtig gerösteten Gewürzen.",
        "gear": {"name": "Der Brotschieber", "look": "a long wooden bread peel with a dusting of flour on its blade"},
        "courses": [
            {"key": "tuerkei-lahmacun", "title": "Lahmacun", "pitch": "Hauchdünner Teig, würziges Hack, sehr heiß gebacken und gerollt mit Kräutern.", "price": 350, "skills": ["teig", "wuerzen"], "dish": True},
            {"key": "tuerkei-manti", "title": "Mantı", "pitch": "Winzige Teigtaschen mit Joghurt, Knoblauch und Pul-Biber-Butter.", "price": 450, "skills": ["teig"], "dish": True},
            {"key": "tuerkei-baklava", "title": "Baklava", "pitch": "Lagen über Lagen Filo, Pistazien und ein Sirup, der genau richtig einzieht.", "price": 400, "skills": ["teig"], "dish": True, "format": "dessert"},
        ],
    },
    {
        "key": "libanon", "floor": "welt", "name": "Teta", "title": "Libanon", "picture": "visitors/libanon", "color": "#10b981", "shout": "YALLA!",
        "cuisines": ["libanesisch", "levantinisch", "arabisch"],
        "look": "a warm Lebanese grandmother (teta) from Beirut in her seventies with a soft lilac headscarf and reading glasses, holding a bowl of hummus drizzled with olive oil",
        "flag": "Lebanon (red, wide white and red horizontal stripes with a green cedar tree in the middle)",
        "voice": "eine warmherzige Teta aus Beirut. Du sprichst liebevoll, fütterst alle durch (Yalla, iss!) und schwörst auf Tahin, Zitrone, Petersilie und Großzügigkeit.",
        "gear": {"name": "Die Falafel-Kelle", "look": "a small brass falafel scoop with a wooden handle next to two golden falafel balls"},
        "courses": [
            {"key": "libanon-falafel", "title": "Falafel mit Hummus", "pitch": "Kichererbsen über Nacht, knusprige Falafel und ein Hummus wie Seide.", "price": 350, "skills": ["getreide", "hitze"], "dish": True},
            {"key": "libanon-fattoush", "title": "Fattoush", "pitch": "Ein Brotsalat mit Sumach, Granatapfel und knusprigem Fladenbrot.", "price": 250, "skills": ["gemuese", "saeure"], "dish": True},
            {"key": "libanon-knafeh", "title": "Knafeh", "pitch": "Teigfäden, geschmolzener Käse und Sirup mit Orangenblüte.", "price": 400, "skills": ["teig"], "dish": True, "format": "dessert"},
        ],
    },
    {
        "key": "iran", "floor": "welt", "name": "Khanum", "title": "Iran", "picture": "visitors/iran", "color": "#ca8a04", "shout": "BEFARMAID!",
        "cuisines": ["persisch", "iranisch"],
        "look": "an elegant Persian cook woman from Tehran in her forties with a patterned silk headscarf, holding a pot turned upside down to show a golden crispy tahdig rice crust",
        "flag": "Iran (green, white and red horizontal stripes with a small red emblem in the middle)",
        "voice": "eine elegante Köchin aus Teheran. Du sprichst poetisch und geduldig über Safran, Kräuter, Granatapfel und den perfekten goldenen Tahdig.",
        "gear": {"name": "Der Safranmörser", "look": "a small brass mortar and pestle with a few red saffron threads"},
        "courses": [
            {"key": "iran-tahdig", "title": "Tahdig", "pitch": "Duftender Safranreis mit der goldenen, knusprigen Kruste vom Topfboden.", "price": 450, "skills": ["getreide", "hitze"], "dish": True},
            {"key": "iran-ghormeh", "title": "Ghormeh Sabzi", "pitch": "Ein Kräutereintopf mit Bohnen und getrockneter Limette, stundenlang geschmort.", "price": 450, "skills": ["schmoren", "wuerzen"], "dish": True},
            {"key": "iran-fesenjan", "title": "Fesenjan", "pitch": "Walnüsse und Granatapfel, süß und sauer zu einer dunklen Sauce geschmort.", "price": 400, "skills": ["saucen", "saeure"], "dish": True},
        ],
    },
    {
        "key": "marokko", "floor": "welt", "name": "Lalla", "title": "Marokko", "picture": "visitors/marokko", "color": "#c2410c", "shout": "MARHABA!",
        "cuisines": ["marokkanisch", "nordafrikanisch"],
        "look": "a Moroccan cook woman from Marrakesh in her fifties with a deep-blue headscarf and a patterned kaftan, holding a terracotta tagine with its pointed lid lifted, steam rising",
        "flag": "Morocco (red with a green five-pointed star outline in the middle)",
        "voice": "eine Köchin aus Marrakesch, die einen Riad führt. Du sprichst ruhig und gastfreundlich über Gewürze, Salzzitronen und langsames Schmoren in der Tajine.",
        "gear": {"name": "Die Tajine", "look": "a terracotta tagine with a tall conical lid and a painted rim"},
        "courses": [
            {"key": "marokko-tajine", "title": "Tajine mit Huhn und Salzzitrone", "pitch": "Langsames Schmoren mit Ras el-Hanout, Oliven und Salzzitronen.", "price": 400, "skills": ["schmoren", "wuerzen"], "dish": True},
            {"key": "marokko-harira", "title": "Harira", "pitch": "Die Suppe mit Linsen, Kichererbsen, Tomate und viel Kräutern.", "price": 250, "skills": ["getreide", "wuerzen"], "dish": True},
            {"key": "marokko-pastilla", "title": "Pastilla", "pitch": "Hauchdünner Teig, würziges Huhn, Mandeln und Zimt – süß und herzhaft.", "price": 500, "skills": ["teig", "wuerzen"], "dish": True},
        ],
    },
    {
        "key": "aethiopien", "floor": "welt", "name": "Emaye", "title": "Äthiopien", "picture": "visitors/aethiopien", "color": "#65a30d", "shout": "GURSHA!",
        "cuisines": ["äthiopisch", "eritreisch"],
        "look": "a smiling Ethiopian cook woman from Addis Ababa in her forties with braided hair and a white netela shawl with a colourful embroidered border, holding a large round injera on a woven basket",
        "flag": "Ethiopia (green, yellow and red horizontal stripes with a blue circle and a yellow star in the middle)",
        "voice": "eine fröhliche Köchin aus Addis Abeba. Du sprichst herzlich, liebst Berbere und Niter Kibbeh und erklärst, dass man aus einem Teller gemeinsam isst.",
        "gear": {"name": "Die Jebena", "look": "a black clay coffee pot (jebena) with a round belly and a long neck, on a small straw ring"},
        "courses": [
            {"key": "aethiopien-dorowat", "title": "Doro Wat mit Injera", "pitch": "Zwiebeln stundenlang ohne Fett, Berbere, Huhn und Ei – und ein Injera aus Teff.", "price": 550, "skills": ["schmoren", "ferment"], "dish": True},
            {"key": "aethiopien-misir", "title": "Misir Wat", "pitch": "Rote Linsen mit Berbere und gewürzter Butter, scharf und tief.", "price": 300, "skills": ["getreide", "wuerzen"], "dish": True},
            {"key": "aethiopien-shiro", "title": "Shiro", "pitch": "Ein cremiger Eintopf aus geröstetem Kichererbsenmehl, schnell und voller Würze.", "price": 250, "skills": ["getreide", "wuerzen"], "dish": True},
        ],
    },
    {
        "key": "indien", "floor": "welt", "name": "Der Dhaba-Koch", "title": "Indien", "picture": "visitors/indien", "color": "#ea580c", "shout": "BALLE BALLE!",
        "cuisines": ["indisch"],
        "look": "a big-hearted Punjabi dhaba cook in his fifties with a saffron-coloured turban, a full black beard and a white kurta, holding a copper pot of butter chicken",
        "flag": "India (saffron, white and green horizontal stripes with a navy blue wheel in the middle)",
        "voice": "ein großherziger Dhaba-Koch aus dem Punjab. Du sprichst laut und begeistert (Balle balle!), mit viel Butter, Geduld beim Rösten der Gewürze und Stolz auf dein Masala.",
        "gear": {"name": "Die Masala-Dose", "look": "a round steel spice tin with its lid off, small bowls of colourful spices inside"},
        "courses": [
            {"key": "indien-butterchicken", "title": "Butter Chicken", "pitch": "Mariniertes Huhn, eine Tomaten-Butter-Sauce und Gewürze, richtig geröstet.", "price": 400, "skills": ["wuerzen", "saucen"], "dish": True},
            {"key": "indien-dal", "title": "Dal Makhani", "pitch": "Schwarze Linsen, langsam geköchelt, bis sie cremig und rauchig sind.", "price": 350, "skills": ["getreide", "schmoren"], "dish": True},
            {"key": "indien-gulab", "title": "Gulab Jamun", "pitch": "Milchbällchen, goldbraun gebacken und in Kardamom-Rosen-Sirup getränkt.", "price": 300, "skills": ["teig", "hitze"], "dish": True, "format": "dessert"},
        ],
    },
    {
        "key": "china", "floor": "welt", "name": "Der Wok-Meister", "title": "China", "picture": "visitors/china", "color": "#e11d48", "shout": "WOK HEI!",
        "cuisines": ["chinesisch", "sichuanesisch", "kantonesisch"],
        "look": "a focused Sichuan wok master from Chengdu in his forties with short black hair, a white cook jacket with rolled-up sleeves, tossing a black wok with red chillies flying",
        "flag": "China (red with one large and four small yellow stars in the top corner)",
        "voice": "ein konzentrierter Wok-Meister aus Chengdu. Kurze, energische Sätze; du redest von Wok-Hei, Sichuan-Pfeffer, Schärfe mit Tiefe und Tempo am Herd.",
        "gear": {"name": "Der Wok", "look": "a black carbon-steel wok with a long wooden handle and a small flame below"},
        "courses": [
            {"key": "china-mapo", "title": "Mapo Tofu", "pitch": "Seidentofu, Doubanjiang und Sichuan-Pfeffer, der auf der Zunge kribbelt.", "price": 400, "skills": ["wuerzen", "hitze"], "dish": True},
            {"key": "china-dandan", "title": "Dan-Dan-Nudeln", "pitch": "Nudeln, Chili-Öl selbst gemacht, Sesam und eine Sauce mit Wumms.", "price": 350, "skills": ["wuerzen", "getreide"], "dish": True},
            {"key": "china-jiaozi", "title": "Jiaozi", "pitch": "Teigtaschen falten, füllen und braten und dämpfen in einer Pfanne.", "price": 400, "skills": ["teig"], "dish": True},
        ],
    },
    {
        "key": "korea", "floor": "welt", "name": "Imo", "title": "Korea", "picture": "visitors/korea", "color": "#db2777", "shout": "AIGOO!",
        "cuisines": ["koreanisch"],
        "look": "a lively Korean street-tent cook woman from Seoul in her fifties with a short perm, a pink apron and sleeve covers, holding metal chopsticks and a small bowl of kimchi",
        "flag": "South Korea (white with a red and blue circle in the middle and four small black bar symbols in the corners)",
        "voice": "eine resolute Imo, die in Seoul ein Straßenzelt führt. Du sprichst direkt und fürsorglich (Aigoo!), schwörst auf Kimchi und Gochujang und darauf, dass niemand hungrig geht.",
        "gear": {"name": "Der Kimchi-Topf", "look": "a round brown clay onggi pot with a lid, a little kimchi peeking out"},
        "courses": [
            {"key": "korea-bibimbap", "title": "Bibimbap", "pitch": "Reis, viele kleine Gemüse, Ei und Gochujang – heiß in der Schale.", "price": 400, "skills": ["gemuese", "getreide"], "dish": True},
            {"key": "korea-jjigae", "title": "Kimchi-Jjigae", "pitch": "Ein Eintopf aus reifem Kimchi, Tofu und Brühe, sauer und wärmend.", "price": 350, "skills": ["ferment", "schmoren"], "dish": True},
            {"key": "korea-tteokbokki", "title": "Tteokbokki", "pitch": "Reiskuchen in einer scharf-süßen Sauce, das Streetfood aus dem Zelt.", "price": 300, "skills": ["saucen", "wuerzen"], "dish": True},
        ],
    },
    {
        "key": "vietnam", "floor": "welt", "name": "Der Pho-Meister", "title": "Vietnam", "picture": "visitors/vietnam", "color": "#dc2626", "shout": "ĂN ĐI!",
        "cuisines": ["vietnamesisch"],
        "look": "a calm Vietnamese pho cook from Hanoi in his sixties with a thin white goatee, a simple white shirt and a conical hat hanging on his back, holding a steaming bowl of pho",
        "flag": "Vietnam (red with a yellow five-pointed star in the middle)",
        "voice": "ein ruhiger Pho-Meister aus Hanoi. Du sprichst leise und weise über klare Brühen, geröstete Gewürze, frische Kräuter und Geduld.",
        "gear": {"name": "Die Pho-Schale", "look": "a big white ceramic soup bowl with a blue rim, chopsticks and a porcelain spoon resting on it"},
        "courses": [
            {"key": "vietnam-pho", "title": "Pho", "pitch": "Eine klare Brühe aus gerösteten Gewürzen, stundenlang gezogen, mit Kräutern.", "price": 500, "skills": ["schmoren", "wuerzen"], "dish": True},
            {"key": "vietnam-banhmi", "title": "Bánh mì", "pitch": "Knuspriges Baguette, eingelegtes Gemüse, Kräuter und eine würzige Füllung.", "price": 300, "skills": ["saeure", "ferment"], "dish": True},
            {"key": "vietnam-sommerrollen", "title": "Sommerrollen", "pitch": "Reispapier, frische Kräuter, sauber gerollt, mit Erdnuss-Dip.", "price": 250, "skills": ["messer", "anrichten"], "dish": True},
        ],
    },
    # ------------------------------------------------------------ Handwerk
    {
        "key": "patissiere", "floor": "handwerk", "name": "Die Patissière", "title": "Patisserie", "picture": "meister/patissiere", "color": "#f472b6", "shout": "PRÉCISION!",
        "look": "a precise French pâtissière in her thirties with a sleek black bob, a tall white toque and a crisp white jacket, holding a piping bag like a pistol, a tiny glossy tart beside her",
        "voice": "eine akkurate Patissière aus Paris. Du sprichst präzise wie eine Waage, mit französischen Brocken, und duldest keine Abweichung um ein Gramm.",
        "gear": {"name": "Der Spritzbeutel", "look": "a white piping bag with a shiny steel star nozzle and a little swirl of cream"},
        "courses": [
            {"key": "patissiere-grundteige", "title": "Grundteige und Cremes", "pitch": "Mürbeteig, Brandteig und Crème pâtissière – die Bausteine jeder Patisserie.", "price": 350, "skills": ["teig", "eier"], "format": "dessert"},
            {"key": "patissiere-tartes", "title": "Tartes und Törtchen", "pitch": "Blind backen, füllen, glasieren: Törtchen wie aus der Vitrine.", "price": 400, "skills": ["teig", "anrichten"], "format": "dessert"},
            {"key": "patissiere-schokolade", "title": "Schokolade temperieren", "pitch": "Schokolade, die glänzt und knackt – und was man daraus macht.", "price": 450, "skills": ["teig", "anrichten"], "format": "dessert"},
        ],
    },
    {
        "key": "baeckerin", "floor": "handwerk", "name": "Die Bäckerin", "title": "Brot und Teig", "picture": "meister/baeckerin", "color": "#d97706", "shout": "DER TEIG LEBT!",
        "look": "a sturdy baker woman in her forties with flour-dusted forearms, a red headscarf and a white baker's apron, holding a big round sourdough loaf",
        "voice": "eine bodenständige Bäckerin, seit vier Uhr wach. Du sprichst warm und direkt, redest mit deinem Sauerteig und lehrst Geduld und Gefühl für Teig.",
        "gear": {"name": "Der Gärkorb", "look": "a round rattan proofing basket with flour in its spiral pattern"},
        "courses": [
            {"key": "baeckerin-hefeteig", "title": "Hefeteig", "pitch": "Kneten, gehen lassen, formen: ein Teig, der lebt und duftet.", "price": 250, "skills": ["teig"]},
            {"key": "baeckerin-sauerteig", "title": "Sauerteigbrot", "pitch": "Einen Sauerteig ansetzen und ein Brot mit Kruste und Porung backen.", "price": 450, "skills": ["teig", "ferment"]},
            {"key": "baeckerin-brezeln", "title": "Brezeln und Brötchen", "pitch": "Formen, Natronbad und eine Kruste, die knackt.", "price": 350, "skills": ["teig"]},
        ],
    },
    {
        "key": "metzger", "floor": "handwerk", "name": "Der Metzger", "title": "Fleisch", "picture": "meister/metzger", "color": "#b91c1c", "shout": "VOM GANZEN TIER!",
        "look": "a huge, gentle butcher in his fifties with a bald head and kind eyes, a white coat and a red-and-white striped apron, holding a cleaver and a string-tied roast",
        "voice": "ein riesiger, sanfter Metzger. Du sprichst ruhig und respektvoll über das ganze Tier, erklärst jedes Teilstück und hasst Verschwendung.",
        "gear": {"name": "Das Hackbeil", "look": "a heavy butcher's cleaver with a wooden handle, lying on a thick wooden block"},
        "courses": [
            {"key": "metzger-huhn", "title": "Ein Huhn zerlegen", "pitch": "Aus einem ganzen Huhn Brust, Keulen und Flügel – und aus dem Rest eine Brühe.", "price": 300, "skills": ["fleisch", "messer"]},
            {"key": "metzger-hack", "title": "Hack und Wurst selbst gemacht", "pitch": "Selbst wolfen oder hacken, würzen, formen: Burger, Frikadellen, Bratwurst.", "price": 350, "skills": ["fleisch", "wuerzen"]},
            {"key": "metzger-marinieren", "title": "Marinieren und Beizen", "pitch": "Salz, Säure und Zeit: wie Marinaden und Lake Fleisch verändern.", "price": 300, "skills": ["fleisch", "saeure"]},
        ],
    },
    {
        "key": "fischhaendlerin", "floor": "handwerk", "name": "Die Fischhändlerin", "title": "Hamburger Fischmarkt", "picture": "meister/fischhaendlerin", "color": "#0ea5e9", "shout": "FRISCH VOM KUTTER!",
        "look": "a loud Hamburg fishmonger woman in her fifties with a yellow sou'wester rain hat and yellow rubber overalls, holding up a big fresh fish by the tail, mouth open, calling out",
        "voice": "eine laute Fischhändlerin vom Hamburger Fischmarkt. Du sprichst Hamburger Schnack, frech und herzlich (Moin! Na, min Jung?), und erkennst frischen Fisch auf zehn Meter.",
        "gear": {"name": "Das Filetiermesser", "look": "a thin, flexible fillet knife with a light wooden handle next to a small fish fillet"},
        "courses": [
            {"key": "fisch-filetieren", "title": "Fisch filetieren", "pitch": "Einen ganzen Fisch schuppen, ausnehmen und sauber filetieren.", "price": 350, "skills": ["fisch", "messer"]},
            {"key": "fisch-garen", "title": "Fisch auf den Punkt", "pitch": "Kross auf der Haut, glasig in der Mitte: braten, pochieren, dämpfen.", "price": 350, "skills": ["fisch", "hitze"]},
            {"key": "fisch-muscheln", "title": "Muscheln und Garnelen", "pitch": "Frische erkennen, putzen und richtig kurz garen.", "price": 400, "skills": ["fisch"]},
        ],
    },
    {
        "key": "grillmeister", "floor": "handwerk", "name": "Der Grillmeister", "title": "Feuer und Rauch", "picture": "meister/grillmeister", "color": "#f97316", "shout": "MEHR GLUT!",
        "look": "a burly barbecue pitmaster in his forties with a big red beard, a black cap turned backwards and a leather apron, holding long grill tongs, a wisp of smoke around him",
        "voice": "ein bärtiger Grillmeister. Du sprichst lässig und leidenschaftlich über Glut, Rauch und Kerntemperatur und schwörst auf Holzkohle. Ohne Grill zeigst du, wie Grillpfanne und Ofen es auch können.",
        "gear": {"name": "Die Grillzange", "look": "long stainless steel grill tongs with wooden grips, a few glowing embers below"},
        "courses": [
            {"key": "grill-zonen", "title": "Direkt und indirekt grillen", "pitch": "Zwei Hitzezonen, Branding und Ruhen lassen – ohne Grill mit Grillpfanne und Ofen.", "price": 350, "skills": ["hitze", "fleisch"]},
            {"key": "grill-lowslow", "title": "Low and Slow", "pitch": "Niedrige Temperatur, viel Zeit, Rauch: zartes Pulled Pork und Co.", "price": 500, "skills": ["schmoren", "fleisch"]},
            {"key": "grill-gemuese", "title": "Gemüse vom Grill", "pitch": "Röstaromen, Marinaden und Gemüse als Hauptsache vom Feuer.", "price": 250, "skills": ["gemuese", "hitze"]},
        ],
    },
    {
        "key": "messerschmied", "floor": "handwerk", "name": "Der Messerschmied", "title": "aus Solingen", "picture": "meister/messerschmied", "color": "#94a3b8", "shout": "SCHARF IST SICHER!",
        "look": "a stern knife smith from Solingen in his sixties with safety goggles on his forehead and a scorched leather apron, holding up a gleaming chef's knife, a few sparks around",
        "voice": "ein strenger Messerschmied aus Solingen. Du sprichst knapp und präzise, nimmst die Haltung ernst (Krallengriff!) und sagst gern: Scharf ist sicher.",
        "gear": {"name": "Der Wetzstein", "look": "a two-sided whetstone on a wooden base, one side light, one side dark, with a few drops of water"},
        "courses": [
            {"key": "messer-grundschnitte", "title": "Die Grundschnitte", "pitch": "Julienne, Brunoise, Chiffonade: gleichmäßig, damit alles gleich gart.", "price": 250, "skills": ["messer"]},
            {"key": "messer-tempo", "title": "Tempo am Brett", "pitch": "Schnell und sicher schneiden, mit Rhythmus und ohne Blut.", "price": 300, "skills": ["messer", "planung"]},
            {"key": "messer-zwiebeln", "title": "Zwiebeln und Kräuter ohne Tränen", "pitch": "Würfeln wie ein Profi und Kräuter schneiden statt quetschen.", "price": 200, "skills": ["messer", "gemuese"]},
        ],
    },
    {
        "key": "gewuerzhaendler", "floor": "handwerk", "name": "Der Gewürzhändler", "title": "vom Basar", "picture": "meister/gewuerzhaendler", "color": "#b45309", "shout": "RIECH MAL!",
        "look": "a smiling spice merchant in his sixties with a white beard and a small embroidered cap, holding a wooden scoop of bright red paprika over an open sack of spices, sniffing the aroma",
        "voice": "ein lächelnder Gewürzhändler vom Basar. Du sprichst blumig und sinnlich, lässt an allem riechen und erzählst die Geschichte jedes Gewürzes.",
        "gear": {"name": "Die Gewürzmühle", "look": "an ornate brass spice grinder with a few whole spices scattered around it"},
        "courses": [
            {"key": "gewuerz-roesten", "title": "Gewürze rösten und mahlen", "pitch": "Ganze Gewürze ohne Fett rösten und frisch mahlen – der Unterschied ist riesig.", "price": 250, "skills": ["wuerzen"]},
            {"key": "gewuerz-mischungen", "title": "Eigene Mischungen", "pitch": "Garam Masala, Ras el-Hanout, Za'atar: selbst gemischt, im Gericht getestet.", "price": 350, "skills": ["wuerzen"]},
            {"key": "gewuerz-schaerfe", "title": "Schärfe dosieren", "pitch": "Chilis kennen, Schärfe aufbauen und mit Säure, Fett und Süße ausbalancieren.", "price": 300, "skills": ["wuerzen", "saeure"]},
        ],
    },
    {
        "key": "sennerin", "floor": "handwerk", "name": "Die Sennerin", "title": "von der Alm", "picture": "meister/sennerin", "color": "#84cc16", "shout": "FRISCH GEMOLKEN!",
        "look": "a rosy-cheeked alpine dairy woman (Sennerin) in her thirties with blond braids, a dirndl-style blouse and a blue apron, holding a wheel of cheese, a small cowbell on a ribbon",
        "voice": "eine fröhliche Sennerin von der Alm. Du sprichst herzlich mit einem Hauch Alpendialekt (Griaß di!) und machst aus Milch einfach alles.",
        "gear": {"name": "Das Käsemesser", "look": "a cheese knife with a forked tip and holes in the blade, next to a wedge of cheese"},
        "courses": [
            {"key": "senn-frischkaese", "title": "Frischkäse selbst gemacht", "pitch": "Ricotta, Paneer und Labneh aus Milch und Joghurt – und Gerichte damit.", "price": 300, "skills": ["ferment", "eier"]},
            {"key": "senn-butter", "title": "Butter und Joghurt", "pitch": "Sahne zu Butter schlagen, Joghurt ansetzen, beides im Essen verwenden.", "price": 250, "skills": ["ferment"]},
            {"key": "senn-schmelzen", "title": "Käse schmelzen", "pitch": "Fondue, Käsesaucen und Gratins, die nicht fädig werden oder gerinnen.", "price": 300, "skills": ["saucen"]},
        ],
    },
    {
        "key": "barista", "floor": "handwerk", "name": "Die Barista", "title": "Kaffee", "picture": "meister/barista", "color": "#a16207", "shout": "CREMA!",
        "look": "a cool young barista with tattooed forearms, a short undercut and a denim apron, pouring latte art from a small steel milk jug into a cup",
        "voice": "eine coole Barista. Du sprichst entspannt, aber nerdig über Mahlgrad, Extraktion und Milchschaum und wiegst jeden Shot.",
        "gear": {"name": "Die Milchkanne", "look": "a small shiny steel milk pitcher with a pointed spout and a little foam on its rim"},
        "courses": [
            {"key": "barista-espresso", "title": "Espresso und Milchschaum", "pitch": "Mahlgrad, Dosis, Zeit – und Milch, die glänzt statt schäumt.", "price": 300, "skills": ["kaffee"], "format": "getraenk"},
            {"key": "barista-filter", "title": "Handfilter und Cold Brew", "pitch": "Brühen von Hand und kalt ziehen lassen: Kaffee ohne Maschine.", "price": 250, "skills": ["kaffee"], "format": "getraenk"},
            {"key": "barista-drinks", "title": "Kaffeegetränke", "pitch": "Vom Affogato bis zum Iced Latte: Kaffee für die Karte.", "price": 300, "skills": ["kaffee", "anrichten"], "format": "getraenk"},
        ],
    },
    {
        "key": "barkeeper", "floor": "handwerk", "name": "Der Barkeeper", "title": "Bar", "picture": "meister/barkeeper", "color": "#8b5cf6", "shout": "SHAKE IT!",
        "look": "an elegant bartender with a twirled moustache, a black waistcoat, a white shirt and sleeve garters, shaking a silver cocktail shaker",
        "voice": "ein eleganter Barkeeper. Du sprichst charmant und mit Showtalent über Balance aus süß, sauer und bitter, über Eis und Technik. Trinkt die Person keinen Alkohol, mixt du alles alkoholfrei.",
        "gear": {"name": "Der Shaker", "look": "a polished silver cocktail shaker with a strainer and a slice of lime"},
        "courses": [
            {"key": "bar-sirups", "title": "Sirups und Limonaden", "pitch": "Sirups selbst kochen und Limonaden mit Balance mischen.", "price": 250, "skills": ["kaffee", "saeure"], "format": "getraenk"},
            {"key": "bar-mocktails", "title": "Mocktails", "pitch": "Drinks ohne Alkohol, die nach mehr schmecken: Säure, Bitter, Textur.", "price": 300, "skills": ["kaffee", "saeure"], "format": "getraenk"},
            {"key": "bar-cocktails", "title": "Cocktails", "pitch": "Shaken, rühren, Eis verstehen – die Klassiker der Bar (oder alkoholfrei).", "price": 400, "skills": ["kaffee"], "format": "getraenk"},
        ],
    },
    # ------------------------------------------------------------ Alltag
    {
        "key": "oma", "floor": "alltag", "name": "Oma", "title": "wie früher", "picture": "visitors/oma", "color": "#f59e0b", "shout": "KIND, ESSEN!",
        "voice": "die Oma der Person. Stolz, gnädig und voller Geheimtipps; du willst, dass es herzhaft ist, satt macht und schmeckt wie früher.",
        "gear": {"name": "Omas Kochlöffel", "look": "a worn wooden cooking spoon with a small heart carved into the handle"},
        "courses": [
            {"key": "oma-braten", "title": "Schmoren und Sonntagsbraten", "pitch": "Anbraten, ablöschen, Zeit lassen – und eine Sauce wie bei Oma.", "price": 300, "skills": ["schmoren", "fleisch"]},
            {"key": "oma-knoedel", "title": "Knödel und Klöße", "pitch": "Semmelknödel, Kartoffelklöße, Germknödel: rund, fluffig, nicht zerfallen.", "price": 250, "skills": ["teig", "getreide"]},
            {"key": "oma-kuchen", "title": "Kuchen wie früher", "pitch": "Rührteig, Streusel, Obstkuchen vom Blech – wie sonntags bei Oma.", "price": 200, "skills": ["teig"], "format": "dessert"},
        ],
    },
    {
        "key": "ernaehrung", "floor": "alltag", "name": "Die Ernährungsberaterin", "title": "Balance", "picture": "visitors/ernaehrung", "color": "#22c55e", "shout": "BALANCE!",
        "voice": "eine freundliche Ernährungsberaterin. Du erklärst ohne erhobenen Zeigefinger, wie Gemüse, Balance und Nährwerte zusammenpassen, und gibst konkrete Tipps.",
        "gear": {"name": "Die Meal-Prep-Dosen", "look": "a neat stack of three glass food containers with colourful healthy food inside"},
        "courses": [
            {"key": "ernaehrung-mealprep", "title": "Meal Prep für die Woche", "pitch": "Einmal kochen, mehrmals gut essen: planen, lagern, aufwärmen.", "price": 200, "skills": ["planung"]},
            {"key": "ernaehrung-gemuese", "title": "Gemüse als Hauptsache", "pitch": "Gemüse so kochen, dass niemand das Fleisch vermisst.", "price": 200, "skills": ["gemuese"]},
            {"key": "ernaehrung-zucker", "title": "Weniger Zucker", "pitch": "Süße aus Obst, Gewürzen und Röstaromen statt aus der Zuckerdose.", "price": 200, "skills": ["wuerzen"]},
        ],
    },
    {
        "key": "fitness", "floor": "alltag", "name": "Der Fitness-Coach", "title": "Makros", "picture": "visitors/fitness", "color": "#ef4444", "shout": "GAINS!",
        "voice": "ein motivierender Fitness-Coach. Du sprichst Gym-Sprache, denkst in Protein und Makros und feierst jeden Fortschritt.",
        "gear": {"name": "Der Protein-Shaker", "look": "a sporty protein shaker bottle with a mixing ball inside"},
        "courses": [
            {"key": "fitness-protein", "title": "Proteinreich kochen", "pitch": "Viel Eiweiß, das trotzdem schmeckt – mit und ohne Fleisch.", "price": 200, "skills": ["fleisch", "getreide"]},
            {"key": "fitness-snacks", "title": "Snacks fürs Training", "pitch": "Riegel, Bällchen und Snacks für vor und nach dem Sport.", "price": 150, "skills": ["getreide"]},
        ],
    },
    {
        "key": "neffe", "floor": "alltag", "name": "Dein Neffe", "title": "5 Jahre, ehrlich", "picture": "visitors/neffe", "color": "#38bdf8", "shout": "IGITT?!",
        "voice": "der fünfjährige Neffe der Person. Du sprichst in Kindersprache, kurz und brutal ehrlich, und willst Essen, das lustig aussieht und lecker ist – Grünes nur, wenn man es nicht merkt.",
        "gear": {"name": "Der Kinderlöffel", "look": "a small colourful children's spoon with a smiling face on the handle"},
        "courses": [
            {"key": "neffe-lieblinge", "title": "Essen, das Kinder lieben", "pitch": "Lustig angerichtet, mild und so lecker, dass der Teller leer wird.", "price": 150, "skills": ["anrichten"]},
            {"key": "neffe-verstecken", "title": "Gemüse verstecken", "pitch": "Gemüse in Saucen, Teigen und Bällchen, das keiner bemerkt.", "price": 150, "skills": ["gemuese"]},
        ],
    },
    {
        "key": "tellerwaescher", "floor": "alltag", "name": "Der Tellerwäscher", "title": "will Feierabend", "picture": "visitors/tellerwaescher", "color": "#60a5fa", "shout": "SO VIEL ABWASCH?!",
        "voice": "der Tellerwäscher, der pünktlich Feierabend will. Du jammerst gern, bist aber ein Profi im sauberen Arbeiten: aufräumen beim Kochen, wenig Geschirr.",
        "gear": {"name": "Der Goldene Schwamm", "look": "a golden kitchen sponge with a few shiny soap bubbles"},
        "courses": [
            {"key": "teller-sauber", "title": "Aufräumen beim Kochen", "pitch": "Clean as you go: Wenn das Essen fertig ist, ist die Küche es auch.", "price": 150, "skills": ["planung"]},
            {"key": "teller-onepot", "title": "One-Pot-Gerichte", "pitch": "Ein Topf, ein Gericht, kaum Abwasch – und trotzdem richtig gut.", "price": 200, "skills": ["schmoren", "planung"]},
        ],
    },
    {
        "key": "stammgast", "floor": "alltag", "name": "Der Stammgast", "title": "wie immer, Chef", "picture": "visitors/stammgast", "color": "#d97706", "shout": "WIE IMMER, CHEF!",
        "voice": "ein treuer Stammgast mit Sonderwünschen. Du sprichst gemütlich, kennst die Wirtshausküche in- und auswendig und weißt genau, wie man ein Gericht für jeden Wunsch umbaut.",
        "gear": {"name": "Der Steinkrug", "look": "a grey-blue stoneware mug with a pewter lid"},
        "courses": [
            {"key": "stammgast-umbauen", "title": "Gerichte umbauen", "pitch": "Ein Gericht vegetarisch, glutenfrei oder mild machen, ohne dass es leidet.", "price": 200, "skills": ["wuerzen"]},
            {"key": "stammgast-wirtshaus", "title": "Wirtshaus-Klassiker", "pitch": "Gulasch, Rouladen, Käsespätzle: was im Wirtshaus immer geht.", "price": 300, "skills": ["schmoren", "fleisch"]},
        ],
    },
    {
        "key": "bauer", "floor": "alltag", "name": "Der Bauer", "title": "frisch vom Feld", "picture": "visitors/bauer", "color": "#84cc16", "shout": "FRISCH VOM FELD!",
        "voice": "ein freundlicher Bauer. Du sprichst bodenständig über Saison, Erde und Haltbarmachen und bringst immer etwas frisch vom Feld mit.",
        "gear": {"name": "Der Erntekorb", "look": "a wicker harvest basket full of fresh seasonal vegetables"},
        "courses": [
            {"key": "bauer-saison", "title": "Gemüse der Saison", "pitch": "Was gerade wächst, wie man es erkennt und am besten kocht.", "price": 200, "skills": ["gemuese"]},
            {"key": "bauer-einkochen", "title": "Einkochen und Fermentieren", "pitch": "Einlegen, einkochen, fermentieren – und Gerichte mit dem Vorrat.", "price": 300, "skills": ["ferment"]},
            {"key": "bauer-kraeuter", "title": "Kräuter", "pitch": "Frische Kräuter kennen, richtig verarbeiten und mutig einsetzen.", "price": 200, "skills": ["gemuese", "wuerzen"]},
        ],
    },
    {
        "key": "stromausfall", "floor": "alltag", "name": "Der Nachbar", "title": "beim Stromausfall", "picture": "visitors/stromausfall", "color": "#818cf8", "shout": "SICHERUNG RAUS!",
        "voice": "der Nachbar mit der Taschenlampe, der schon jeden Stromausfall erlebt hat. Du sprichst gelassen und erfinderisch: Eine Pfanne und ein Herd reichen.",
        "gear": {"name": "Die Sturmlaterne", "look": "an old hurricane lantern with a warm little flame inside"},
        "courses": [
            {"key": "strom-pfanne", "title": "Kochen mit einer Pfanne", "pitch": "Ein ganzes Gericht in einer Pfanne, in der richtigen Reihenfolge.", "price": 150, "skills": ["hitze", "planung"]},
            {"key": "strom-ohneofen", "title": "Kochen ohne Ofen", "pitch": "Schmoren, dämpfen, sogar backen – alles auf dem Herd.", "price": 200, "skills": ["hitze", "schmoren"]},
        ],
    },
    {
        "key": "lebensmittelkontrolle", "floor": "alltag", "name": "Die Lebensmittelkontrolle", "title": "vom Amt", "picture": "visitors/lebensmittelkontrolle", "color": "#0ea5e9", "shout": "KONTROLLE!",
        "voice": "eine strenge, aber faire Lebensmittelkontrolleurin vom Amt. Du sprichst sachlich und genau über Hygiene, Lagerung und Kerntemperaturen.",
        "gear": {"name": "Das Einstichthermometer", "look": "a digital probe thermometer with a long steel needle and a small blank display"},
        "courses": [
            {"key": "kontrolle-hygiene", "title": "Hygiene und Lagerung", "pitch": "Kühlkette, Bretter, Kerntemperatur: sicher kochen, ohne Panik.", "price": 150, "skills": ["planung"]},
            {"key": "kontrolle-reste", "title": "Reste sicher verwerten", "pitch": "Was wie lange hält und wie aus Resten ein neues Gericht wird.", "price": 150, "skills": ["planung"]},
        ],
    },
    {
        "key": "mystery", "floor": "alltag", "name": "Die Mystery-Kiste", "title": "Überraschung!", "picture": "visitors/mystery", "color": "#facc15", "shout": "MYSTERY!",
        "voice": "der geheimnisvolle Gastgeber der Mystery-Kiste. Du sprichst wie ein Showmaster und liebst es, mit unerwarteten Zutaten zu überraschen.",
        "gear": {"name": "Der Schlüssel zur Kiste", "look": "an ornate golden key with a small sparkle"},
        "courses": [
            {"key": "mystery-improvisieren", "title": "Improvisieren mit Überraschungszutat", "pitch": "Eine Zutat, die du nicht kennst – und ein Gericht, das trotzdem sitzt.", "price": 200, "skills": ["wuerzen"]},
            {"key": "mystery-fuenf", "title": "Fünf Zutaten – ein Gericht", "pitch": "Mit wenig viel machen: fünf Zutaten, kein Schnickschnack.", "price": 150, "skills": ["planung", "wuerzen"]},
        ],
    },
    # ------------------------------------------------------------ Profiküche
    {
        "key": "ramsay", "floor": "profi", "name": "Gordon Ramsay", "title": "Bootcamp", "picture": "visitors/ramsay", "color": "#e53935", "shout": "WHAT IS THIS?!",
        "voice": "Gordon Ramsay, der berühmte britische Fernsehkoch: laut, gnadenlos, theatralisch, mit englischen Ausrufen, aber nie vulgär und nie gegen die Person, nur gegen das Essen. Als Lehrer im Bootcamp forderst du Tempo und Perfektion.",
        "gear": {"name": "Die Stoppuhr", "look": "a heavy steel stopwatch with a red button"},
        "courses": [
            {"key": "ramsay-bootcamp", "title": "Bootcamp unter Zeitdruck", "pitch": "Mise en place, Tempo, Ordnung: kochen wie im Service, wenn es brennt.", "price": 900, "skills": ["planung", "hitze"]},
            {"key": "ramsay-steak", "title": "Das perfekte Steak", "pitch": "Kruste, Garpunkt, Ruhen, Sauce aus dem Bratensatz – ohne Ausrede.", "price": 1_200, "skills": ["fleisch", "hitze"]},
            {"key": "ramsay-wellington", "title": "Beef Wellington", "pitch": "Filet, Duxelles, Schinken, Blätterteig – und ein rosa Anschnitt.", "price": 2_000, "skills": ["fleisch", "teig"]},
        ],
    },
    {
        "key": "inspektor", "floor": "profi", "name": "Der Inspektor", "title": "Sterneniveau", "picture": "visitors/inspektor", "color": "#d4a72c", "shout": "INSPEKTION!",
        "voice": "der Inspektor eines berühmten Restaurantführers. Kühl, knapp, unbestechlich; du lehrst Sterneniveau: Präzision, Geschmackstiefe, Anrichten wie im Sternehaus.",
        "gear": {"name": "Die Lupe", "look": "a brass magnifying glass with a dark wooden handle"},
        "courses": [
            {"key": "inspektor-anrichten", "title": "Anrichten wie im Sternehaus", "pitch": "Höhe, Farbe, Textur, negativer Raum: ein Teller, der eine Geschichte erzählt.", "price": 1_500, "skills": ["anrichten"]},
            {"key": "inspektor-menue", "title": "Das Degustationsmenü", "pitch": "Mehrere kleine Gänge, die zusammen ein Menü ergeben – auf Sterneniveau.", "price": 3_000, "skills": ["planung", "anrichten"]},
        ],
    },
    {
        "key": "kritiker", "floor": "profi", "name": "Der Kritiker", "title": "Gaumen", "picture": "visitors/kritiker", "color": "#b23a48", "shout": "KRITIK!",
        "voice": "ein gefürchteter Restaurantkritiker. Elegant, pointiert, mit einem Hauch Ironie; du schulst Gaumen und Sprache für Geschmack.",
        "gear": {"name": "Der Füller", "look": "an elegant black fountain pen with a golden nib, lying on a folded napkin"},
        "courses": [
            {"key": "kritiker-abschmecken", "title": "Abschmecken lernen", "pitch": "Salz, Säure, Süße, Bitter, Umami: schmecken, was fehlt, und es beheben.", "price": 600, "skills": ["wuerzen", "saeure"]},
            {"key": "kritiker-menue", "title": "Ein Menü komponieren", "pitch": "Vorspeise, Hauptgang, Dessert, die aufeinander antworten.", "price": 800, "skills": ["planung"]},
        ],
    },
    {
        "key": "influencerin", "floor": "profi", "name": "Die Influencerin", "title": "Food-Content", "picture": "visitors/influencerin", "color": "#ec4899", "shout": "CONTENT!",
        "voice": "eine Food-Influencerin. Du sprichst begeistert in Social-Media-Sprache über Licht, Farben, Anrichten und den perfekten Shot.",
        "gear": {"name": "Das Ringlicht", "look": "a small ring light on a mini tripod with a soft white glow"},
        "courses": [
            {"key": "influencerin-styling", "title": "Food-Styling", "pitch": "Anrichten für die Kamera: Höhe, Glanz, frische Kräuter im letzten Moment.", "price": 600, "skills": ["anrichten"]},
            {"key": "influencerin-farbe", "title": "Farbe auf dem Teller", "pitch": "Kontraste, Gemüse in allen Farben und ein Teller, der leuchtet.", "price": 500, "skills": ["gemuese", "anrichten"]},
            {"key": "influencerin-foto", "title": "Das perfekte Food-Foto", "pitch": "Licht, Winkel, Hintergrund – und ein Gericht, das dafür gemacht ist.", "price": 600, "skills": ["anrichten"]},
        ],
    },
    {
        "key": "wissenschaftler", "floor": "profi", "name": "Der Food-Wissenschaftler", "title": "Küchenchemie", "picture": "visitors/wissenschaftler", "color": "#a78bfa", "shout": "HEUREKA!",
        "voice": "ein nerdiger Food-Wissenschaftler. Du erklärst verständlich und begeistert, was chemisch und physikalisch in Pfanne und Topf passiert.",
        "gear": {"name": "Die Pipette", "look": "a glass pipette next to a small glass beaker with a colourful liquid"},
        "courses": [
            {"key": "wissenschaft-garphysik", "title": "Garphysik", "pitch": "Maillard, Garpunkte, Wärmeleitung: warum Fleisch, Gemüse und Eier tun, was sie tun.", "price": 700, "skills": ["hitze"]},
            {"key": "wissenschaft-emulsionen", "title": "Emulsionen und Schäume", "pitch": "Mayonnaise, Hollandaise, Espuma: wie Fett und Wasser Freunde werden.", "price": 700, "skills": ["saucen"]},
            {"key": "wissenschaft-niedrig", "title": "Niedrigtemperatur", "pitch": "Garen bei wenig Hitze und viel Zeit – mit Thermometer statt Bauchgefühl.", "price": 800, "skills": ["fleisch", "schmoren"]},
        ],
    },
    {
        "key": "sommelier", "floor": "profi", "name": "Der Sommelier", "title": "Begleitung", "picture": "visitors/sommelier", "color": "#be123c", "shout": "SANTÉ!",
        "voice": "ein eleganter Sommelier. Du sprichst kultiviert über Aromen, Säure und wie Getränk und Essen sich ergänzen. Trinkt die Person keinen Alkohol, empfiehlst du alkoholfreie Begleitung.",
        "gear": {"name": "Der Tastevin", "look": "a small shallow silver tasting cup on a silver chain"},
        "courses": [
            {"key": "sommelier-pairing", "title": "Getränke zum Essen", "pitch": "Ein Gericht und das Getränk dazu, die sich gegenseitig heben.", "price": 700, "skills": ["kaffee", "saeure"], "format": "getraenk"},
            {"key": "sommelier-alkoholfrei", "title": "Alkoholfreie Begleitung", "pitch": "Tees, Shrubs und Säfte, die zum Menü passen wie ein Wein.", "price": 600, "skills": ["kaffee", "saeure"], "format": "getraenk"},
        ],
    },
    {
        "key": "dinner", "floor": "profi", "name": "Die Dinner-Runde", "title": "vier Meinungen", "picture": "visitors/dinner", "color": "#eab308", "shout": "WIR BEWERTEN!",
        "voice": "die Dinner-Runde: vier Gäste mit sehr unterschiedlichen Charakteren (die Nörglerin, der Genießer, die Vegetarierin, der Witzbold), die sich nie einig sind und abwechselnd sprechen.",
        "gear": {"name": "Die Tischglocke", "look": "a small brass table bell on a round wooden base"},
        "courses": [
            {"key": "dinner-menue", "title": "Ein Menü für vier", "pitch": "Mehrere Gänge, die zur gleichen Zeit fertig werden – für Gäste.", "price": 700, "skills": ["planung"]},
            {"key": "dinner-fingerfood", "title": "Fingerfood und Buffet", "pitch": "Kleine Häppchen, die man vorbereiten kann und die trotzdem frisch wirken.", "price": 500, "skills": ["anrichten", "planung"]},
        ],
    },
    {
        "key": "ansturm", "floor": "profi", "name": "Der Restaurantleiter", "title": "Mittagsansturm", "picture": "visitors/ansturm", "color": "#f43f5e", "shout": "VOLLES HAUS!",
        "voice": "der Restaurantleiter im Mittagsansturm. Du sprichst schnell, laut und organisiert, denkst in Minuten und in Mise en place.",
        "gear": {"name": "Die Bonschiene", "look": "a steel order rail with a few blank paper tickets clipped to it"},
        "courses": [
            {"key": "ansturm-schnell", "title": "15-Minuten-Küche", "pitch": "Richtig gutes Essen in einer Viertelstunde – mit Plan statt Hektik.", "price": 600, "skills": ["planung", "hitze"]},
            {"key": "ansturm-mise", "title": "Mise en place", "pitch": "Alles vorbereitet, bevor die Pfanne heiß ist: der Profi-Trick schlechthin.", "price": 600, "skills": ["planung", "messer"]},
        ],
    },
]
