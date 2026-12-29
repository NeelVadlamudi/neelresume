# Portfolio

Plain HTML, CSS and JavaScript. No build step.

| File | What it holds |
| --- | --- |
| `index.html` | All page text |
| `style.css` | Colors (top of file) and layout |
| `check.js` | The three checks a board reading must pass, and the three ways to break it |
| `play.js` | The 30 second game inside the opening scene: tap the records that can't be true |
| `app.js` | Train board, project picker, note search, skill grid for phones |
| `world.js` | The 3D version of the opening scene, in plain WebGL2: instanced cubes, PBR lighting, normal and alpha maps, a shadow map and a planar reflection. `gate.js` falls back to a flat drawing when it can't run |
| `gate.js` | The live detector and the space station scene in the first screen |
| `fx.js` | Motion: bars that grow, numbers that count, the November replay, the skill map |
| `img/` | The two university logos |
| `data/lantern.json` | Saved Lantern reading, shown when the live one can't be reached or fails a check |

Run it: `python3 -m http.server 8000`

Test it: `node --test tests/*.test.js`

Pictures: `px/` holds the hero sprite (4 frames, 64 x 64) and 29 scenes (150 x 90 pixels each). All original.

Fonts: Press Start 2P for the name, Jersey 20 for headings and numbers, Hanken Grotesk for text. All SIL Open Font License (license files in `fonts/`).
