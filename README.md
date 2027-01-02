# Khel · खेल

Small, free browser games, shelved as boxes on one landing page. Turn a box over, then play.
No accounts, no installs, no build step. Everything is plain HTML, CSS and JavaScript, and every game works offline as an installable PWA.

Made by **Aabhash Shahi**.

## The games

| Game | What you do | Folder |
| --- | --- | --- |
| Himal Uddhar (हिमाल उद्धार) | 3D mountain rescue on real elevation data of the Everest region: land at Tengboche, winch climbers from the Khumbu Icefall and Ama Dablam, fly a storm to Gokyo, reach Camp Two. Volumetric clouds, real mountain shadows, film-style light | `himal-uddhar` |
| Hawai Jahaj (हवाईजहाज) | 3D flight sim over all of Nepal, built from satellite photographs and real elevation, with real airports, runways and peaks. Fly Kathmandu to Pokhara, the Kali Gandaki gorge to Jomsom, land at Lukla, or take the Everest mountain flight | `hawai-jahaj` |
| Bus Yatra (बस यात्रा) | 3D bus sim on Nepal's real highways: Prithvi (Kathmandu to Pokhara), Siddhartha (Pokhara to Butwal) and East-West. Stop at each bazaar, carry passengers, keep them comfortable and on time | `bus-yatra` |
| Ring Road Race (रिङरोड रेस) | 3D race with a Safa Tempo, a Sajha bus, a cycle rickshaw or a dirt bike, six on the grid and one lap: Kathmandu's Ring Road at dusk, a loop round Phewa Lake, or Mustang gravel up to Muktinath. Drift and slipstream to fill the nitro, then choose when to spend it | `ring-road-race` |
| IPL Auction (आईपीएल लिलामी) | Run one franchise through a full IPL mega auction against nine computer owners, then play the whole season ball by ball: live matches, scorecards, points table, Orange and Purple Caps | `ipl-auction` |
| Phewa Glide (फेवा उडान) | 3D paragliding over Pokhara: run off Sarangkot, climb in thermals with the vultures, fly prayer-flag rings over Phewa Lake, flare onto the Lakeside target | `phewa-glide` |
| Lakhey Run (लाखे दौड) | 3D runner: you teased Majipa Lakhey, now run old Kathmandu as a Newar boy or girl before he grabs you; pick Sun Gali or Mandir Bato at each fork | `lakhey-run` |
| Duo (जोडी) | Two players, one phone, 7 games: Memory, Pool, Who Is It?, Four in a Row, Dots & Boxes, Sea Battle, Animal Stack | `duo` |
| Imposter (नक्कली को?) | Pass-the-phone party game: everyone gets the secret word except the imposter. Clue, argue, point on 3 | `imposter` |
| Tuin Paar (तुइन पार) | River-crossing mind game: get everyone across on the tuin without anyone getting eaten. Daily puzzle, 12 levels, make your own | `tuin-paar` |
| Mol-Molai (मोलमोलाई) | Haggle, bluff and read shopkeepers' faces in Asan bazaar | `nepali-games/mol-molai` |
| Bato Harayo (बाटो हरायो) | Lost on a dark road. Ask strangers the way, not everyone tells the truth | `nepali-games/bato-harayo` |
| Indra Jatra (इन्द्रजात्रा) | Eight days of Yenya: raise the Yosin, carry Aji's flame, dare Majipa Lakhey, drive Kumari's chariot | `nepali-games/indra-jatra` |
| Changa Chet (चङ्गा चेट) | Dashain kite fight over Kathmandu rooftops | `nepali-games/changa-chet` |
| Himal Climb (हिमाल चढाइ) | Climb the 10 highest mountains on their real routes | `nepali-games/himal-climb` |
| Bagh-Chal (बाघ चाल) | Nepal's own board game on a carved wooden board: 4 tigers against 20 goats. Play the computer (3 levels), a friend on one phone, or the Daily Bagh | `nepali-games/bagh-chal` |
| Momo Rush (मःम रश) | Run a Kathmandu momo stall for a week: buy stock, fold, steam and serve, and decide who gets udharo | `nepali-games/momo-rush` |
| Tihar Diyo (तिहार दियो) | Turn the tiles so oil reaches every diyo without a drop spilling: 30 levels over the five nights of Tihar, plus a daily puzzle | `nepali-games/tihar-diyo` |
| Chautari Quiz (चौतारी क्विज) | Fifteen questions, one crore rupees, under the pipal tree: four lifelines, two safe steps, walk away any time | `nepali-games/chautari-quiz` |
| Umbra (छायाँ पजल) | 3D shadow puzzle: turn each plaster sculpture under the lamp until its shadow spells the hidden word, 12 sculptures | `shadow-puzzle` |
| Sound Garden (गाउने बगैँचा) | Plant seeds that grow into singing plants and turn your garden into an ambient song; share it as a link | `sound-garden` |
| Know Me | Open a pack, pull your personality card, dare friends to guess your answers | `know-me` |
| Pro Scout (प्रो स्काउट) | Guess the athlete from their eyes, career path, nickname or flag | `pro-scout` |
| Orbit Switch (अर्बिट स्विच) | One-button arcade: switch orbits, dodge blocks, grab stars | `orbit-switch` |
| Futsal (फुटसल) | 3D five-a-side, Kathmandu against Pokhara: formations, substitutions, fouls and cards. Early version | `futsal` |

Every game is in English and Nepali (use the EN / ने toggle). Each game folder has its own README with details.

## Run locally

Any static server works, for example:

```sh
python -m http.server 8765
```

Then open <http://localhost:8765/>. Opening `index.html` straight from disk also works for most games, but service workers and installing as an app need `http://`.

## Layout

```
index.html        landing page (the shelf of boxes)
assets/           landing page CSS, JS, fonts and box art
nepali-games/     games with a Nepali theme
himal-uddhar/                          3D rescue on real Everest terrain, with its own renderer
ring-road-race/                         3D tempo, bus, rickshaw and dirt bike racing on three circuits
hawai-jahaj/  bus-yatra/                3D simulators on the real Nepal map (hawai-jahaj/data holds about 130 MB of satellite and height tiles)
lakhey-run/  duo/  tuin-paar/  imposter/  know-me/  pro-scout/  orbit-switch/
shadow-puzzle/  sound-garden/                                                  other games
DESIGN.md  PRODUCT.md                 design system and product notes
```

## Hosting

Static files only, so any free static host works (Cloudflare Pages, GitHub Pages, Netlify).

## Credits

Hawai Jahaj map (full notes in `hawai-jahaj/README.md`): [Sentinel-2 cloudless 2024](https://cloudless.eox.at) by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2024), CC BY-NC-SA 4.0, **non-commercial use only**; © OpenStreetMap contributors (ODbL); Terrain Tiles; Copernicus DEM.
Himal Uddhar terrain: Terrain Tiles by Mapzen / Tilezen from SRTM and other public sources, data courtesy of the U.S. Geological Survey.
Fonts: Anton, Mukta, Kalam, Pacifico, Bungee, Bungee Shade, Yatra One and Hind (SIL Open Font License).
Tuin Paar characters: [Fluent Emoji 3D](https://github.com/microsoft/fluentui-emoji) by Microsoft (MIT License, see `tuin-paar/img/LICENSE-fluentui-emoji.txt`). Tuin Paar sounds: CC0 / CC BY / CC BY-SA recordings, listed in `tuin-paar/sfx/CREDITS.md`.

© 2026 Aabhash Shahi.
