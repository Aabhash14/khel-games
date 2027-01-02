# Bus Yatra (बस यात्रा)

A 3D Nepali long-route bus game on the real highways. Drive the painted Himali Yatayat bus from Kathmandu to Pokhara along the Trishuli, over the Siddhartha Highway's hill bends to Butwal, or flat out across the Terai on the East-West Highway. Stop in the yellow bay at every bazaar, let passengers off and on, keep them comfortable, and reach on time.

## Play

- Nepal drives on the **left**: keep to the left lane, oncoming traffic uses the right.
- **W / ↑** accelerate, **S / ↓** brake, **A D / ← →** steer, **Space** handbrake. Gears are automatic.
- **E / Enter** opens the door when you are stopped inside a stop's yellow bay. Passengers alight (fares paid), new ones board, then the door closes and the conductor calls the next stop.
- **H** horn: honk before the blind bends marked with a horn sign for a bonus. **C** camera: chase, driver's cab (dashboard, garland, swinging charm), cinematic. **P / Esc** pause.
- Touch: steer pads, pedals, and Horn / Door / Cam buttons.
- Comfort drops with hard braking, fast cornering, rough shoulders and collisions; damage comes from rails and traffic. Villages have a 40 km/h limit (speeding fines).
- Stars: 1 for finishing, 1 for comfort above 70% with damage under 35%, 1 for at least 60% of stops on time with none missed. Wrecking the bus (100% damage) ends the trip with no stars. A star unlocks the next route.

## How it is made

- `three.js` (vendored, MIT), plain scripts, no build step, no image, model or audio files. Needs WebGL 2.
- `js/gfx.js`, the renderer. Scene to HDR buffer, then fog, bloom and ACES grading:
  - **PBR textures**: 13 tiling sets (asphalt, rock, masonry, plaster, paint, metal, bark...) with colour, normal, roughness and metalness, drawn by shaders at load. Light comes from the sky (PMREM) plus a shadowed sun. Terrain blends grass, soil and rock by slope.
  - **Planar reflections**: the scene is rendered mirrored in the road plane under the bus (puddles and damp asphalt, blurred by roughness) and in the river surface on the Prithvi route.
  - **Emissive bloom**: lamps, tail lights, lit windows and street lamps output values far above 1; only light above the route's `thr` blooms.
  - **Volumetric fog**: ray-marched haze and drifting valley mist, with sun shafts from the shadow map and headlight beams at dusk.
  - Four quality levels (0 low to 3 ultra). A short benchmark behind the loading screen picks 1 to 3, and it steps down (as far as 0) if frames stay slow. Low has no mirrors, volumetric fog or bloom. Force one with `?q=0..3`.
- `js/models.js`: geometry kit that merges shaped parts into one mesh per material, and the bus, traffic, houses, people, signs and plants made with it.
- Light, weather and grading per route live in `TOD` in `js/game.js`.
- `js/nepal.js`: real border, peaks, rivers and highway stops. The road is a centripetal Catmull-Rom spline through the projected stops with hill wiggles between them; each stop-to-stop leg is scaled to about a minute of driving, while the HUD shows real remaining km and a game clock that keeps a realistic trip time.
- `js/world.js`: road ribbon, a road-following terrain strip (cut hillside with terraces on one side, gorge down to the river on the other) over a coarse far-terrain grid, guard rails and walls, river, instanced trees, rocks, grass, poles and km stones (culled by road distance), villages on level ground with bus bays, signboards (English and Nepali) and prayer flags, and skyline peaks placed by real bearing from the bus.
- `js/game.js`: bus dynamics in the road frame (distance along the road plus lateral offset and yaw), automatic gears, grades, comfort, traffic with gap keeping, stops and passengers, cameras, HUD and minimap.
- Dev: `?route=0|1|2` jumps into a trip; add `&auto=1` for the test autopilot, `&ff=30` to fast-forward 30 s, `&cam=1` for the cab view, `&q=3` for a fixed quality level. `BY.G._dbg()` exposes state.
- Saved locally (`localStorage` key `bus-yatra-v1`): best score and stars per route, language, sound.

When shipping changes, bump `CACHE` in `sw.js` and the `?v=` numbers in `index.html` together.
