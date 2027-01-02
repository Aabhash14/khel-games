# Futsal: architecture

Browser build: Three.js r149, WebGL 2, plain ES modules, no build step. Module 1 is the ball, the controls and the court. Module 2 is 5 v 5 with roles and formations. On top of those: the referee (`js/rules.js`), the bench (`js/bench.js`) and realistic players (`js/faces.js`, `js/bodies.js`).

## Systems

```mermaid
flowchart TB
  subgraph IN["Input (js/input.js)"]
    PE[Pointer Events and keyboard] --> Q[Event queue]
    Q --> GR[Gesture recogniser: tap, hold, flick, double flick]
    GR --> PG[Power gauge and 0.2 s kick buffer]
  end
  subgraph SIM["Fixed 60 Hz tick (js/match.js, no renderer, seeded)"]
    MT[Match: possession, duels, restarts, score]
    AI[Tactics: formation slots, role behaviour trees: js/tactics.js]
    KP[Keeper: js/match.js]
    KP --> LC
    LC[Locomotion, dribble, skills, kicks: js/players.js]
    BP[Ball physics, 4 substeps at 240 Hz: js/ball.js]
    AS[Aim solver: flies the real ball simulation]
    AI --> LC
    MT --> AI
    MT --> KP
    LC --> AS --> BP
    BP --> MT
  end
  subgraph VIEW["Every display frame (js/main.js)"]
    IP[Interpolate the last two ticks]
    FG[Player pose: planted gait, two-bone IK, ball contact: js/figure.js]
    NT[Net, Verlet rope grid: js/arena.js]
    CM[Camera, HUD, radar]
  end
  subgraph GPU["Frame (js/gfx.js)"]
    SH[Shadow map] --> MR[Planar mirror, HDR with mips: js/court.js]
    MR --> MP[Main pass, HDR, MSAA]
    MP --> BL[Bloom chain] --> FN[ACES, sharpen, grade]
    DR[Dynamic resolution] -.-> MR
    DR -.-> MP
  end
  PG -- intent per tick --> MT
  MT -- events --> AU[Synth audio: js/audio.js]
  MT --> IP --> FG --> SH
  BP --> NT --> SH
  IP --> CM --> MR
```

Rules that keep it modular:

- `constants.js`, `ball.js`, `input.js`, `players.js`, `tactics.js`, `rules.js`, `bench.js` and `match.js` never touch the DOM or Three.js. They run and are tested in Node.
- Input reaches the simulation only as one intent object per tick, plus the buffered kick. The same seed and the same input log give the same match on the same JavaScript engine. Lockstep play between different browsers would also need fixed `sin`, `cos` and `atan2` tables, because engines may round those differently.
- The renderer only reads the simulation. It never writes to it.

## Tactics (module 2)

A formation is four slots that move with the ball, one map for attack and one for defence. About three times a second each team shares its four outfield players across the slots at the lowest total cost: distance, plus a price for playing out of role. When somebody makes a run, the cheapest answer changes and team-mates fill in. That is the rotation; nothing is scripted.

| Formation | Shape | Price for leaving your role | After a pass |
| --- | --- | --- | --- |
| 1-2-1 Diamond | Pivot high, two wide alas, fixo behind the ball | 3.2 m | The ala runs to the back post after finding the pivot; the pivot spins off the marker |
| 2-2 Box | Two up, two back | 2.4 m | A forward crosses to the other side |
| 4-0 Four in line | No pivot | None | The passer cuts through the middle and the rest slide across |

The user picks a formation on the line-up screen or with the button at the top right during play. The computer changes at each kick-off: Diamond when level, Box when ahead, 4-0 when behind.

Behaviour trees, first match wins:

- **Pivot, on the ball:** restart, shoot, take on, lay off, shield, dribble.
- **Ala, on the ball:** restart, shoot, take on, pass, dribble.
- **Fixo, on the ball:** restart, shoot, pass early, carry. Never takes a rival on.
- **Off the ball:** receive, finish the run, collect a loose ball, (fixo) stay behind the ball, otherwise stand near the slot where a pass can reach.
- **Defending:** chase a loose ball, press (nearest player only), otherwise hold the slot and lean towards one marked rival.

Team-mates only tackle when the user calls for pressure; until then they contain. If the ball gets 3.5 m closer to another defender for 0.35 s and no button is held, the user gets that defender.

`match.auto = true` lets the computer play both sides. The start screen and the balance tests use it.

## Players

`tools/build_players.py` morphs MakeHuman's CC0 head with weighted shape targets, tints a photographic skin, paints stubble or a beard, fits hair, brows, lashes and eyes, and packs one 1024 px atlas and two meshes per player (about 8,000 to 12,500 triangles near, 1,200 to 4,900 far). The near one is used within 9 m of the camera. The sixteen faces take 5.0 MB. `tools/build_bodies.py`, which it calls, makes the bodies, hands and kit (7.0 MB).

## Constants

All of them live in `js/constants.js`.

### Ball

| Constant | Value | Note |
| --- | --- | --- |
| Radius, mass | 0.100 m, 0.42 kg | Size 4: 62 to 64 cm round, 400 to 440 g |
| Restitution on court | 0.53 | A 2 m drop returns to about 0.55 m |
| Restitution on post, board | 0.62, 0.40 | |
| Sliding friction | 0.55 | Turns skid into roll; hollow sphere, I = 2/3 m r² |
| Rolling resistance | 0.10 g | About 1 m/s², plus air drag |
| Drag coefficient | 0.45 below 9 m/s, 0.22 above 15 m/s | Smooth blend between |
| Magnus lift | 1 / (2 + v / r w), capped at 0.38 | |
| Net spring, damping | 1500, 42 per unit mass | Almost no return force |
| Substeps | 4 per tick | At 33 m/s the ball moves 14 cm per substep, half the 28 cm ball-plus-post width, so it cannot skip a post |

### Power gauge

`power = clamp((held - 0.12) / full, 0, 1) ^ curve`

| Gauge | Full after | Curve | Colour |
| --- | --- | --- | --- |
| Normal | 0.85 s | 1.35 | Yellow, red above 0.82, where shots start to rise over the bar |
| Stunning | 1.05 s | 1.15 | Purple |

| Kick | Speed, empty to full | Tap | Wind-up | Spin |
| --- | --- | --- | --- | --- |
| Pass | 6 to 16 m/s | Weighted to arrive at 5 m/s | 0.10 s | Rolling |
| Through | 7 to 17 | Weighted to arrive at 3.5 m/s | 0.12 s | Rolling |
| Shoot | 15 to 27 | 21 | 0.17 s | 6 rad/s top |
| Finesse | 13 to 21 | 17 | 0.20 s | 52 rad/s side |
| Stunning pass | 12 to 22 | Weighted to arrive at 10 m/s | 0.34 s | Rolling |
| Stunning through | Set by distance (lofted) | Same | 0.36 s | 30 rad/s back |
| Stunning shot | 22 to 33 | 27 | 0.42 s | 34 rad/s top, so it dips |

### Gestures and movement

| Constant | Value |
| --- | --- |
| Button flick | 24 px within 0.22 s of the press |
| Stick flick | below 0.45 to above 0.80; two within 0.36 s for a sharp touch |
| Dash tap, then skill flick | up to 0.20 s, then within 0.30 s |
| Kick buffer | 0.20 s |
| Super cancel | Dash plus a stick direction at least 40° (0.7 rad) off the locked kick |
| Walk, jog, dash | 1.9, 4.7, 7.5 m/s, before player stats and stamina |
| Turn rate | 11 / (1 + v / 2.6) rad/s |
| Turns sharper than 100° | Brake below 1.6 m/s first |
| Match-up cone | 2.1 m radius, 55° each side, 0.95 m leg reach |

### Picture

| Constant | Value |
| --- | --- |
| Court roughness | 0.24 base, up to +0.34 in scuffs |
| Court F0, mirror gain | 0.045 (Schlick Fresnel), 1.15 |
| Mirror blur | mip = roughness × 5.2, five taps stretched vertically |
| Bloom | threshold 1.1, knee 0.5, strength 0.16 |
| Haze | 0.0045 per metre (exponential squared), shaft strength 0.03 |
| Exposure | 0.82, ACES fitted curve |
| Render scale steps | 1, 0.88, 0.76, 0.66, 0.56; down above 18.4 ms, up below 17.1 ms |

## Brief against build

| Area | Built | Not yet |
| --- | --- | --- |
| Court | Baked albedo, normal, roughness and AO; exact markings; scuffs; planar mirror | SSR fallback. Low tier uses a smaller mirror instead |
| Light | One shadow map that follows the play, analytic contact shadows, light shafts, haze | Baked GI, multi-cascade shadows, ray-marched volumetrics |
| Post | HDR, bloom, ACES, MSAA, sharpening | SSAO, TAA |
| Characters | Realistic heads, bodies and hands with two LODs, IK, cloth ripple shader, approximate skin scattering | Facial expression, motion-captured animation and motion matching |
| Rules | 5 v 5, goals, kick-ins, corners, 4-second clock, two halves, fouls and cards, penalties and the 10 m kick, back-pass rule, rolling substitutions | Advantage, extra time |
| AI | Pivot, ala, fixo and keeper; 1-2-1, 2-2 and 4-0 with rotation | Difficulty levels, set-piece routines, a flying keeper |
| Controls | Every gesture in the brief | Tuning against real thumbs |

Suggested order: motion matching, then SSAO, SSR and more LODs once real phones have been profiled.

In the futsal laws the direct free kick without a wall starts with the *sixth* foul of a half, not the fifth, so `RULES.FOULS` is five free and the next one is punished.
