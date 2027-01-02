# Hawai Jahaj (हवाईजहाज)

A 3D airplane simulator over the real map of Nepal. Take off from Tribhuvan, hop to Pokhara, fly up the Kali Gandaki gorge to Jomsom, land on the 530 m runway at Lukla, take the mountain flight past Everest, and cross the Mahabharat from Biratnagar. The ground is real: satellite photographs draped over measured elevation, at true scale, for the whole country, with every runway where it really is.

## Play

- **Throttle**: Shift / + / R up, Ctrl / − / X down (touch: slider on the left).
- **Pitch**: S / ↓ pulls the nose up, W / ↑ pushes it down. **Roll**: A / D or ← →. **Rudder**: Q / E. (Touch: stick on the right, drag down to pull back.)
- **F** flaps (0, 1, 2), **G** gear (the Twin Otter's is fixed), **B** or Space brakes, **C** camera (chase, cockpit, orbit, fly-by), drag to look around, **M** full map, **P** / Esc pause.
- Take off: full throttle, flaps 1, when the speed turns green pull back. Gear up after lift-off.
- Follow the magenta bug on the heading tape and the amber waypoint ring, then the cyan hoops down to the runway. The PAPI lights beside it show two red and two white on the right slope.
- Land: gear down, flaps 2, just above stall, wings level, lined up with the runway. Under 2 m/s sink is a butter landing, under 3.5 firm, under 5.5 hard, more is a crash. Brake to a stop to finish.
- Stars: one for landing at the destination, one for a butter or firm touchdown, one for beating the par time (a hard landing gets neither of the last two). Each mission unlocks the next. Free flight: any airport to any airport, either aircraft.

## How it is made

- `three.js` r149 (vendored, MIT). Plain scripts, no build step, no model or audio files.
- `js/render.js`: the renderer. Physical sky, volumetric clouds and their shadows, haze, sun shadows baked from the terrain, bloom, light shafts, filmic tone mapping, FXAA, and automatic resolution and quality to keep the frame rate up. Five kinds of light: dawn, morning, noon, sunset, monsoon.
- `js/terrain.js` and `js/tile-worker.js`: streaming terrain. A quadtree of tiles is loaded around the aircraft, decoded in a worker, uploaded one texture per frame, and blended between levels without popping.
- `js/plane.js`: the ATR-style turboprop and the Twin Otter, and their cockpits, built in code.
- `js/world.js`: runways, taxiways, aprons, lights, PAPI, terminals, buildings, trees, labels, guide hoops.
- `js/game.js`: arcade flight model, missions, cameras. Travel is compressed from about 3× near the ground to 12× at cruise so a route takes 3 to 6 minutes; displayed speeds and sink rates are real.
- `js/main.js`: menu, HUD, maps, touch controls, results. `js/audio.js`: synthesised sound. `js/nepal.js`: border, peaks, airports, cities, rivers.

### Map data (`data/`, about 130 MB)

Players download only the tiles near their route; those are cached for offline play, so a place must be visited online once. The cache holds the last 1600 files (about 65 MB), enough for all five missions.

| Folder | What | Detail |
| --- | --- | --- |
| `s/`, `base-s.webp` | satellite photographs, 512 px WebP | tiles of 32 km (whole country), 16 km, 8 km (routes, airports, 8000 m peaks), 4 km (airports) |
| `h/`, `base-h.webp` | elevation, lossless WebP (R,G height, B water) | 125 m down to 16 m per sample |
| `b/*.bin` | building footprints near airports | position, size, angle, height |
| `airports.json` | runways, taxiways, aprons, terminals | |

Changes made to the sources: elevation is levelled under the runways, and patches where Terrain Tiles had holes or spikes (0.15% of the map, mostly among the high peaks) are filled from the Copernicus DEM. Building heights are estimated where OpenStreetMap has none.

### Licences

- Satellite: Sentinel-2 cloudless 2024, https://cloudless.eox.at, by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2024), CC BY-NC-SA 4.0. **Non-commercial**: with ads, payments or a sale these tiles must be replaced. The tiles in `s/` and `base-s.webp` are cropped, reprojected and recompressed, and are shared under the same licence.
- Runways, buildings, water: © OpenStreetMap contributors, ODbL.
- Elevation: Terrain Tiles by Mapzen / Tilezen (SRTM and other public sources, courtesy of the U.S. Geological Survey), and Copernicus DEM: produced using Copernicus WorldDEM © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.

### Development

- Dev: `?fly=0..4` or `?fly=free` jumps into a flight; add `&air=1` to start airborne. `HJ.G.manual = true` stops the loop and `HJ.G.step(dt, n, draw)` drives it; `HJ.G.S` is the flight state.
- Saved locally (`localStorage` key `hawai-jahaj-v1`): stars and best scores per mission, free-flight choice, language, sound.

`HJ.G.place(lon, lat, alt, heading, camera, light)` puts the aircraft anywhere.

When shipping changes, bump `CACHE` and the `.js` / `.css` `?v=` numbers in `sw.js`, the `?v=` numbers in `index.html` and `WORKER` in `js/terrain.js` together. The map data has its own version: only when tiles change, bump `V` in `js/terrain.js`, the `data/` `?v=` numbers (`sw.js`, `js/game.js`, `js/world.js`) and `TILES` in `sw.js`; that makes every player download the map again.
