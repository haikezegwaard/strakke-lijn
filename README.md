# Strakke Lijn

Realistische visgame in de browser. Je leest het water, kiest je aanpak en drilt de vis met hengel, molen en slip.

**Status: prototype.** Je begint met een vaste stok van bamboe en een dobber, op blankvoorn, rietvoorn, baars en brasem. Met de opbrengst koop je een langere carbon stok en daarna een werphengel, en daarmee vis je op snoek, baars, snoekbaars en roofblei met negen soorten kunstaas, waaronder een gelede swimbait en een glidebait. Met de karperhengel en beetmelder vis je met boilies op karper, en vanaf de boot met een zware hengel op meerval. Aas en lokvoer raken op, en in het riet kan je aas blijven hangen. Topstuk is de baitcaster, waarbij je de spoel met je duim remt. Later volgen betere spullen en een roeiboot. Het beeld vanaf de oever is geschreven in WebGL2, zonder bibliotheken: water, lucht, bomen (`trees.ts`, met takken en blad per soort), riet, hengel en snoek worden volledig in code gemaakt.

## Draaien

Vereist Node 22.18 of nieuwer.

```sh
npm install
npm test        # simulatie met gesimuleerde vissers
npm run check   # types
npm run build   # maakt docs/index.html, los te openen in de browser
```

## Opbouw

- `src/sim`: de simulatie, zonder beeld of browser: plas (`pond.ts`), boot (`boat.ts`), worp en dril (`game.ts`), vaste stok en dobber (`pole.ts`, `white.ts`), materiaal en vis, en de loopbaan met geld, winkel en opdrachten (`career.ts`). Vaste tijdstap van 1/240 s; dezelfde seed geeft dezelfde dril.
- `src/view`: het 3D-beeld (WebGL2), geluid en bediening. Leest de simulatie, verandert er niets aan. Vorm en diepte van de plas komen voor beeld en simulatie uit dezelfde getallen.
- `src/view/index.html`, `art.ts`: de bediening en de winkel. Productfoto's worden bij het laden gemaakt van dezelfde 3D-modellen als in het spel.
- `src/view/fish.ts`: de vissen, opgebouwd naar hun anatomie (profiel, kop in reliëf, vinstralen, schubben). Na een vangst ligt de vis op een onthaakmat met meetlat op ware grootte.
- `src/view/who.ts`: meerdere spelers op één toestel, elk met een eigen stand. Per speler kies je Makkelijk (één knop, overal vis, niets raakt kwijt), Middel (op tijd drukken, loslaten als de vis trekt, een plek zoeken) of Gewoon.
- `src/sim/swim.ts`: levend water. Scholen trekken rond, worden schuw en leren je aas kennen; snoek wil telkens een ander tempo. Kringen, belletjes en opspattende visjes verraden waar vis zit.
- `src/sim/ground.ts`, `big.ts`: zwaar aas op de bodem voor karper en meerval: wachten op de beetmelder, laten lopen, en niet draaien zolang hij lijn neemt.
- `src/sim/hunters.ts`: baars, snoekbaars en roofblei: waar ze liggen, welk aas ze pakken en hoe je het moet binnenvissen.
- `src/view/lures3d.ts`: het kunstaas, met schubfolie, glitter, hamerslag en een lijf dat echt scharniert.
- `src/sim/rewards.ts`: moeilijkheid en beloningen: medailles, aantallen, dagopdrachten, vondsten en zestien legendarische vissen. De moeilijkheid volgt hoe goed je het doet, en geluk heeft een vangnet: na elke misser groeit de kans.
- `src/view/board.ts`, `server/scorebord.sql`: het scorebord (zie onder).
- `src/view/buildings.ts`: gracht, kasteel, rivierbrug, vrachtschip en bergen, als 3D-model in code.
- `src/sim/sky.ts`: invloed van het weer op wat er bijt.
- `src/sim/places.ts`: acht visstekken (Polderplas, Poldervaart, Bosven, Groot meer, Stadsgracht, Kasteelvijver, De Rivier, Bergmeer) met eigen vorm, diepte, planten en vis. Nieuwe stekken ontdek je door te levelen. De vorm staat er dubbel: voor de simulatie en als GLSL.
- `src/view/weather.ts`: acht sfeerbeelden (licht, lucht, nevel, wind, regen) die in elkaar overvloeien. `nature.ts` maakt daar het geluid bij, zonder geluidsbestanden.
- `test`: gesimuleerde vissers die goed drillen, forceren of niets doen.

Materiaal- en gewichtswaarden zijn startwaarden en nog niet geijkt aan echt materiaal.

## Bediening

| Actie | Telefoon | Toetsenbord |
| --- | --- | --- |
| Rondkijken en richten | over het beeld slepen | pijl links en rechts |
| Roeien en sturen | knoppen onder Varen | pijltjestoetsen |
| Werpen, inhalen; met de stok: slaan en ophalen | grote knop vasthouden | spatie |
| Hengel op, aanslaan | linkerknop vasthouden | pijl omhoog |
| Kunstaas kiezen | knoppen vóór de worp | tab en enter |
| Slip, en met de stok de diepte van je aas | draaiknop | pijl links en rechts |

## Online zetten

GitHub Pages serveert de map `docs`. Eenmalig instellen: Settings, Pages, bron "Deploy from a branch", branch `main`, map `/docs`. Draai na een wijziging `npm run build` en commit `docs/index.html` mee.

## Scorebord

Het scorebord draait op een Supabase-project (`strakke-lijn`, Frankfurt). Het staat uit zodra `docs/scorebord.json` leeg is. Een eigen bord maken:

1. Voer `server/scorebord.sql` uit in de SQL Editor van het project.
2. Zet in `docs/scorebord.json` de Project URL bij `url` en de publishable key bij `key`. Die sleutel is openbaar; gebruik nooit de secret key.
3. Commit en push. In het spel verschijnt onder Vangsten het blad Scores.

Spelers doen zelf mee met een naam naar keuze en kunnen zich er weer afhalen. De tabel is dicht; alleen de drie functies in het SQL-bestand zijn bereikbaar. Scores komen van het toestel van de speler, dus wie wil kan binnen de grenzen van de tabel vals spelen.
