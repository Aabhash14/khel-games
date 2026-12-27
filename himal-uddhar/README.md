# Himal Uddhar · हिमाल उद्धार

3D mountain rescue around Sagarmatha. Fly a helicopter to trekkers and climbers in trouble, land or hover and winch them up, and get them to an aid post before time runs out.

- **Calls:** First light (Tengboche), The Icefall, Knife edge (Ama Dablam), Whiteout (Gokyo in a storm), Camp Two (6,400 m), and free flight. The people are made up; the places are real.
- **Controls:** W/S forward and back, A/D turn, arrow left/right slide, Space or arrow up climbs, Shift or arrow down descends, E winch, C camera, Esc pause. Touch sticks and gamepads work too.
- **Languages:** English and Nepali.

## How it is drawn

- `data/khumbu.png` is the real terrain: 52 by 60 km at 34 m per pixel, height packed in red and green (1000 to 9000 m).
- `js/render.js` is the renderer on top of three.js r149: a quadtree terrain with morphing detail levels, sun shadows and sky visibility ray marched once per time of day, ray marched clouds, height fog cut by mountain shadows, bloom, light shafts, filmic grading and FXAA.
- `js/world.js` builds the helicopter, villages, camps, forest, snow and rotor wash. `js/game.js` has flight, winch, calls and cameras. `js/main.js` is menus, controls and instruments.
- Graphics has Auto, Low, Medium, High and Ultra. Auto lowers resolution, then quality, to keep the game smooth. Needs WebGL 2 with float render targets.

`?call=0` to `?call=5` jumps straight into a call, `?q=1` to `?q=4` forces a quality level.

## Credits

Elevation: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) by Mapzen / Tilezen, from SRTM, GMTED2010 and other public sources (data courtesy of the U.S. Geological Survey). Font: Mukta (SIL Open Font License). three.js (MIT). Sounds are synthesised in code.
