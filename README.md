# fish-migration

An interactive map and calendar of when Ontario game fish run upstream, spawn and feed, worked out from water temperature.

Open `index.html` in a browser. There is nothing to install or build.

- **Map:** 63 rivers and 20 lakes, coloured by what fish are doing on the chosen date, with fish swimming up the rivers that have a run on. Filter by area, by 100 km around a town, by fish, or to open seasons only.
- **Details:** pick a fish and a water for its year in steps, the usual temperature and flow, and the season with the rules that name that water.
- **Calendar:** all fish, one fish across every river, or every fish in one river, plus what starts and ends each month.
- **Fish:** a drawing, temperatures, size and habits for each of the 24 fish.
- **Water:** the normal temperature and flow through the year, the actual 2026 readings for the Great Lakes, and which fish suit the water on a date.
- **Warm or cold year:** move every date, or type in a thermometer reading.

The address keeps the view, for example `index.html#map-rainbow-at-credit`.

## How dates are worked out

Each water has an average temperature curve fitted to real readings. A run starts when the curve crosses the temperature that species moves at. Spawning is when the curve is inside the species' spawning range, during its spawning months. The rules are in `data/species.json` and `model.js`.

## Limits

- Dates are for an average year. Real runs move by a week or two. Rain is not in the dates, though each river shows how often its flow usually jumps.
- Steelhead, Chinook, coho and Atlantic salmon were tuned to Lake Ontario fish counts. Walleye uses a published figure. The other starting temperatures are estimates.
- Waters with few readings borrow a neighbour's curve, and the page says so.
- Seasons and river rules are read by a program from the province's pages. It can miss rules that do not name the river. Always check the [Ontario Fishing Regulations Summary](https://www.ontario.ca/document/ontario-fishing-regulations-summary).

## Working on it

Check the model against fishway counts, and the season reader against known dates:

```bash
node test/model.test.js
```

Rebuild `data/fish.js` and `data/geo.js` from the original sources (needs `numpy`, `openpyxl` and `curl`; downloads are kept in `.cache/`):

```bash
python3 scripts/build_data.py
```

`model.js` works out the dates, `seasons.js` reads season wording, `art.js` draws the fish and `app.js` runs the page. Data sources are listed on the About tab.
