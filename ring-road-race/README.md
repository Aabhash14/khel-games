# Ring Road Race (रिङरोड रेस)

3D racing in Nepal with the vehicles you see in Kathmandu. It is a bandh, so the roads are empty: six on the grid, one full lap, about a minute, at 130 km/h flat out and 160 with nitro.

## Circuits

- **Ring Road**, Kathmandu, dusk, tarmac. The lap follows the real junctions from Kalanki round to Sitapaila, at about 1:14 scale, with Swayambhu and Dharahara inside the ring.
- **Phewa Loop**, Pokhara, morning, tarmac. Round the lake past Tal Barahi, with Machhapuchhre behind. The loop is invented; the place names are real.
- **Mustang**, gravel, less grip. Jomsom, Kagbeni, Jharkot, Muktinath and back. Also an invented loop through real places.

## Play

- **W / ↑** accelerate, **S / ↓** brake and reverse, **A D / ← →** steer.
- **Space** while turning drifts. Drifting fills the nitro, and so does sitting in a rival's slipstream.
- **Shift / N** burns nitro. Spend it now, or save it for the last straight.
- Hit the gas just as the last light goes out for a launch boost.
- **C** camera (near, bonnet, far, drone from above), **H** horn, **R** back to the road, **P / Esc** pause.
- Touch: the car accelerates by itself; steer on the left, Drift / Nitro / Brake on the right.
- Potholes and resting cows (yaks in Mustang) sit just off the racing line.
- Two hidden shortcuts on every circuit, behind loose roofing sheets in Kathmandu and bushes elsewhere, which give way when you drive into them. Once you have driven one it is dashed in on the minimap. They save a few seconds, more for a vehicle that likes rough ground. Some rivals know them, except on easy.
- Four vehicles, all open from the start. Everyone on the grid drives the one you pick, so it is tempo against tempo, bus against bus: **Safa Tempo** (good all round), **Sajha bus** (fastest, heavy, slow to get going), **cycle rickshaw** (quick start, fast nitro, light) and **dirt bike** (best on gravel and off the road, easily knocked about). The colour you pick paints the tempo's green trim, the bus body, the rickshaw's hood, or the bike and its rider. Three rival levels.

## How it is made

- `three.js` (vendored, MIT), plain scripts, no build step. Every model, texture and sound is generated in code. Needs WebGL 2.
- `js/data.js`: circuits, vehicles, strings in both languages, and the track builder (spline, minimum corner radius, racing line, speed profile). `cuts` lists the shortcuts of each circuit; each has a path of its own, and distance along it is matched to the road so places and progress carry on.
- `js/kit.js`: geometry batching, lofted shells, noise, canvas textures. `js/surface.js`: tiling detail textures (concrete, rock, grass, gravel, leaves, bark, wood, roof tiles, brick, cloth, hide, paint, metal) projected from three sides, so models need no UVs; phones skip the relief. Rickshaw hoods, flags and paraglider wings let the sun through when it is behind them. Each one also varies the finish, and the road, windows and shutters have their own roughness maps, so glass and worn wheel tracks shine while plaster and dust stay matt. `js/ao.js`: ambient occlusion and contact shadows from a half-size depth pass, fed into the lighting of every standard material (off on phones, and dropped if frames stay slow). `js/shadow.js`: soft PCF shadows, crisp where things touch and softer with distance (phones use three.js's own soft filter). `js/sky.js`: high dynamic range sky from simulated scattering (sun height, haze and brightness per circuit are in `TH` in `js/world.js`); it lights and reflects in everything and sets the sun and fog colours. `js/water.js`: planar reflection on Phewa Lake, drawn from a mirrored camera at half size (off on phones, and dropped last if frames stay slow). `js/world.js`: light, terrain and scenery. `js/cars.js`: the four vehicles, with painted lettering on canvas textures, a rickshaw rider whose legs follow the pedals, and a dirt bike that leans as one, with a rider whose arms follow the bars and who stands up over rough ground.
- `js/dust.js`: dust, tyre smoke and grit from the wheels, heaviest on gravel and off the road, lit and shadowed by the sun.
- `js/fog.js`: volumetric mist and god rays, stepped through the sun's shadow map (`mist` per circuit in `TH`). Needs the depth pass in `js/ao.js`, so it is off on phones, and it is the first thing dropped if frames stay slow.
- `js/grade.js`: colour grade, added to three.js's ACES tone mapping: warm light, slightly cool shadows, a little more contrast and colour. The values at the top of the file set it.
- `js/race.js`: driving model, rivals, collisions, race rules, effects, cameras. Real units and real time: `mu` per circuit is the grip, and `top`, `acc`, `turn` and `grip` per vehicle set how it drives. The player gets a light steering aid (it follows part of the road's bend and straightens up hands off); rivals do not. Rivals use the same driving model as the player, with a small catch-up factor. Trees and big surfaces are cut into tiles so only what is in view is drawn. Aims for 60 frames a second: integrated graphics start at about a million pixels, and resolution, then mist, occlusion and reflections, drop if frames stay slow.
- `js/main.js`: menus, HUD, input, saving (`localStorage` key `ring-road-race-v1`).
- Dev: `?track=0|1|2` jumps into a race, `&car=0..3` picks the vehicle, `&auto` lets the computer drive (`&cuts` has it take the shortcuts), `&ao=0` turns ambient occlusion off, `&water=0` the lake's mirror, `&fog=0` the mist, `&grade=0` the colour grade. `RR.G.sim(seconds)` fast-forwards.

When shipping changes, bump `CACHE` in `sw.js` and the `?v=` numbers in `index.html` and `sw.js` together.
