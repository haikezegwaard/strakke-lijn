# Strakke Lijn

Realistische visgame in de browser. Je leest het water, kiest je aanpak en drilt de vis met hengel, molen en slip.

**Status: fase 0.** Eén oever, één spinhengel, één snoek. Het beeld vanaf de oever is geschreven in WebGL2, zonder bibliotheken: water, lucht, bomen, riet, hengel en snoek worden volledig in code gemaakt.

## Draaien

Vereist Node 22.18 of nieuwer.

```sh
npm install
npm test        # simulatie met gesimuleerde vissers
npm run check   # types
npm run build   # maakt dist/index.html, los te openen in de browser
```

## Opbouw

- `src/sim`: de simulatie, zonder beeld of browser. Vaste tijdstap van 1/240 s; dezelfde seed geeft dezelfde dril.
- `src/view`: het 3D-beeld (WebGL2), geluid en bediening. Leest de simulatie, verandert er niets aan. De zijwaartse beweging van de vis bestaat alleen in het beeld.
- `test`: gesimuleerde vissers die goed drillen, forceren of niets doen.

Materiaal- en gewichtswaarden zijn startwaarden en nog niet geijkt aan echt materiaal.

## Bediening

| Actie | Telefoon | Toetsenbord |
| --- | --- | --- |
| Werpen, inhalen | rechterknop vasthouden | spatie |
| Hengel op, aanslaan | linkerknop vasthouden | pijl omhoog |
| Kunstaas kiezen | knoppen vóór de worp | tab en enter |
| Slip | schuif | pijl links en rechts |
