# Hawai Jahaj (हवाईजहाज)

A 3D airplane simulator over the real map of Nepal. Take off from Tribhuvan, hop to Pokhara, fly up the Kali Gandaki gorge to Jomsom, land on the 530 m runway at Lukla, take the mountain flight past Everest, and cross the Mahabharat from Biratnagar. Every airport sits at its real coordinates, elevation, runway heading and length.

## Play

- **Throttle**: Shift / + / R up, Ctrl / − / X down (touch: slider on the left).
- **Pitch**: S / ↓ pulls the nose up, W / ↑ pushes it down. **Roll**: A / D or ← →. **Rudder**: Q / E. (Touch: stick on the right, drag down to pull back.)
- **F** flaps (0, 1, 2), **G** gear (the Twin Otter's is fixed), **B** or Space brakes, **C** camera (chase, cockpit, orbit), **M** full map, **P** / Esc pause.
- Take off: full throttle, flaps 1, when the speed turns green pull back. Gear up after lift-off.
- Follow the magenta bug on the heading tape and the amber waypoint ring, then the cyan glide rings down to the runway (a light pillar marks the airport).
- Land: gear down, flaps 2, just above stall, wings level, lined up with the runway. Under 2 m/s sink is a butter landing, under 3.5 firm, under 5.5 hard, more is a crash. Brake to a stop to finish.
- Stars: one for landing at the destination, one for a butter or firm touchdown, one for beating the par time. Each mission unlocks the next. Free flight: any airport to any airport, either aircraft.

## How it is made

- `three.js` (vendored, MIT). Plain scripts, no build step, no image, model or audio files.
- `js/nepal.js`: shared Nepal geography (border, peaks, airports, cities, lakes, rivers, terrain height function).
- `js/world.js`: a 940 × 580 km terrain grid at 1.5 km (vertical ×1.8) coloured by height, Tibet and India desaturated outside the glowing crimson border wall; runway pads flattened to their real elevation, runways with markings and edge lights, instanced city buildings, river ribbons, lakes, peak and airport labels, sky dome, clouds; the turboprop and Twin Otter built from primitives with spinning props, retracting gear and nav lights; glide-path rings.
- `js/game.js`: arcade flight model (thrust, drag, stall speed by flap setting, bank turns, takeoff roll, touchdown checks), missions, cameras. Travel runs 12× real time so a route takes 2 to 5 minutes; displayed speeds and sink rates are real.
- `js/main.js`: menu, glass-cockpit HUD (speed, altitude, V/S, AGL, heading tape with bearing bug, attitude indicator, minimap and full map), touch controls, results and sharing. `js/audio.js`: synthesised engine, wind, gear, stall horn, touchdown.
- Dev: `?fly=0..4` or `?fly=free` jumps into a flight; add `&air=1` to start airborne. `HJ.G.manual = true` stops the loop and `HJ.G.step(dt, n, draw)` drives it; `HJ.G.S` is the flight state.
- Saved locally (`localStorage` key `hawai-jahaj-v1`): stars and best scores per mission, free-flight choice, language, sound.

When shipping changes, bump `CACHE` in `sw.js` and the `?v=` numbers in `index.html` together.
