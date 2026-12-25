# fish-migration

An interactive map and calendar of when Ontario game fish run upstream, spawn and feed, worked out from water temperature.

Open `index.html` in a browser. There is nothing to install or build.

- **Map:** 63 rivers and 20 lakes, coloured by what fish are doing on the chosen date. Great Lakes are shaded by surface temperature.
- **Calendar:** all 24 fish, one fish across every river, or every fish in one river.
- **Temperature:** the normal year for each water, plus the actual 2026 readings for the Great Lakes.
- **Season shift:** move every date for a warm or cold year, or type in a thermometer reading.

## How dates are worked out

Each water has an average temperature curve fitted to real readings. A run starts when the curve crosses the temperature that species moves at. Spawning is when the curve is inside the species' spawning range, during its spawning months. The rules are in `data/species.json` and `model.js`.

## Limits

- Dates are for an average year. Real runs move by a week or two, and rain is not modelled.
- Steelhead, Chinook, coho and Atlantic salmon were tuned to Lake Ontario fish counts. Walleye uses a published figure. The other starting temperatures are estimates.
- Waters with few readings borrow a neighbour's curve, and the page says so.
- Open seasons are the general zone rules. Always check the [Ontario Fishing Regulations Summary](https://www.ontario.ca/document/ontario-fishing-regulations-summary).

## Working on it

Check the model against fishway counts:

```bash
node test/model.test.js
```

Rebuild `data/fish.js` and `data/geo.js` from the original sources (needs `numpy`, `openpyxl` and `curl`; downloads are kept in `.cache/`):

```bash
python3 scripts/build_data.py
```

Data sources are listed at the bottom of the page.
