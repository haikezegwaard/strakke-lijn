# Strakke Lijn

Realistische visgame in de browser. Je leest het water, kiest je aanpak en drilt de vis met hengel, molen en slip.

**Status: prototype.** Eén plas met dertien snoeken en vier soorten kunstaas. Je begint op de kant met een spinner en verdient met vangsten en opdrachten uitrusting en een roeiboot. Het beeld vanaf de oever is geschreven in WebGL2, zonder bibliotheken: water, lucht, bomen (`trees.ts`, met takken en blad per soort), riet, hengel en snoek worden volledig in code gemaakt.

## Draaien

Vereist Node 22.18 of nieuwer.

```sh
npm install
npm test        # simulatie met gesimuleerde vissers
npm run check   # types
npm run build   # maakt docs/index.html, los te openen in de browser
```

## Opbouw

- `src/sim`: de simulatie, zonder beeld of browser: plas (`pond.ts`), boot (`boat.ts`), worp en dril (`game.ts`), materiaal en vis, en de loopbaan met geld, winkel en opdrachten (`career.ts`). Vaste tijdstap van 1/240 s; dezelfde seed geeft dezelfde dril.
- `src/view`: het 3D-beeld (WebGL2), geluid en bediening. Leest de simulatie, verandert er niets aan. Vorm en diepte van de plas komen voor beeld en simulatie uit dezelfde getallen.
- `src/view/index.html`, `art.ts`: de bediening en de winkel. Productfoto's worden bij het laden gemaakt van dezelfde 3D-modellen als in het spel.
- `test`: gesimuleerde vissers die goed drillen, forceren of niets doen.

Materiaal- en gewichtswaarden zijn startwaarden en nog niet geijkt aan echt materiaal.

## Bediening

| Actie | Telefoon | Toetsenbord |
| --- | --- | --- |
| Rondkijken en richten | over het beeld slepen | pijl links en rechts |
| Roeien en sturen | knoppen onder Varen | pijltjestoetsen |
| Werpen, inhalen | rechterknop vasthouden | spatie |
| Hengel op, aanslaan | linkerknop vasthouden | pijl omhoog |
| Kunstaas kiezen | knoppen vóór de worp | tab en enter |
| Slip | schuif | pijl links en rechts |

## Online zetten

GitHub Pages serveert de map `docs`. Eenmalig instellen: Settings, Pages, bron "Deploy from a branch", branch `main`, map `/docs`. Draai na een wijziging `npm run build` en commit `docs/index.html` mee.
