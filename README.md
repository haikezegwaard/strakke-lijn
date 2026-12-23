# Strakke Lijn

Realistische visgame in de browser. Je leest het water, kiest je aanpak en drilt de vis met hengel, molen en slip.

**Status: fase 0.** Eén oever, één spinhengel, één snoek. Het zijaanzicht is een testscherm voor de dril; het 3D-beeld met three.js en WebGPU komt hierna.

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
- `src/bench`: het testscherm (canvas 2D).
- `test`: gesimuleerde vissers die goed drillen, forceren of niets doen.

Materiaal- en gewichtswaarden zijn startwaarden en nog niet geijkt aan echt materiaal.

## Bediening

| Actie | Telefoon | Toetsenbord |
| --- | --- | --- |
| Werpen, inhalen | rechterknop vasthouden | spatie |
| Hengel op, aanslaan | linkerknop vasthouden | pijl omhoog |
| Slip | schuif | pijl links en rechts |
