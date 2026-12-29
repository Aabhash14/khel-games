# Futsal (prototype)

A 3D futsal game for two thumbs. Two modules so far: ball physics, controls and the court, then 5 v 5 with roles, formations and realistic faces. It is not on the landing page yet.

```sh
python -m http.server 8765      # from the repository root, then open /futsal/
cd futsal && npm test           # physics, input and headless match tests (Node 20 or later, nothing to install)
```

URL options: `?debug=1` shows frame time, render scale and input delay. `?q=0`, `1` or `2` picks the quality tier. `?seed=7` fixes the random seed.

Keyboard: WASD or arrows to move, J pass / press, K through / switch, L shoot / match-up, Shift dash. Hold Space with a kick for a stunning one, I with L for a finesse shot.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the system diagram, every constant, and what is not built yet.

Three.js r149 (MIT). Anton and Mukta fonts (OFL, `fonts/OFL.txt`). Sounds are synthesised. The court, kits, bodies and hall are made in code.

Faces: head mesh, skins, hair and eyes from [MakeHuman](http://www.makehumancommunity.org) (CC0), morphed into ten invented people by `tools/build_faces.py`. They are synthetic and not modelled on anyone. The script's header says how to rebuild them.
