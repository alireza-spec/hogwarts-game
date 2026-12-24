# Hogwarts — A Wizarding World

A full 3D open-world Harry Potter fan game that runs in the browser on phones,
desktops and laptops. Story mode follows the saga year by year; Open World mode
is free-roam student life. Everything is procedural code — castle, characters,
spells, quests, music and sound. No build step, no CDN at runtime.

> Fan-made, non-commercial tribute. Not affiliated with Warner Bros. or J.K. Rowling.
> Engine: [Three.js](https://threejs.org) r160 (MIT), vendored in `vendor/`.

## Play it

### GitHub Pages
1. Push this folder to a GitHub repository.
2. Repository **Settings → Pages → Build and deployment**: source *Deploy from a branch*,
   branch `main`, folder `/ (root)`.
3. Open `https://<your-user>.github.io/<repo>/` on phone or desktop.

### Locally
Any static server works (ES modules need http, not `file://`):

```bash
cd hogwarts-game
python3 -m http.server 8000
# open http://localhost:8000
```

Or `npx serve .` — same idea.

## What's inside

- **The world** — Hogwarts castle exterior and furnished interiors (Great Hall,
  Grand Staircase, classrooms, all four common rooms, library, Hospital Wing,
  Headmaster's office, Owlery, kitchens, Room of Requirement, Chamber of Secrets),
  courtyard, Black Lake, Forbidden Forest, Hagrid's hut, Quidditch pitch,
  Hogsmeade village, station and the Hogwarts Express.
- **Characters** — Harry, Ron, Hermione, Draco, Luna, Neville, Ginny, Fred, George
  and more are playable; teachers, ghosts, Dobby and dark wizards live in the world
  on daily schedules with in-character dialogue, relationships and duels.
  Or arrive as your own student and let the Sorting Hat decide.
- **Story mode** — Year 1 in full (Sorting, classes, flying lesson, troll,
  Quidditch, Norbert, Forbidden Forest, the trapdoor trials, the Mirror) and
  quest chains continuing through Years 2–7, plus side quests.
- **Open World** — attend or skip, explore, fly anywhere, swim the lake, sneak
  at night past Filch, duel, shop in Hogsmeade, brew potions, collect Chocolate
  Frog cards, earn house points.
- **Systems** — 26 spells with real effects, duelling AI, broom flight, Quidditch
  (Snitch, Bludgers, Quaffle goals), 12 potions / 18 ingredients, shop economy in
  galleons/sickles/knuts, relationships, house points, day/night cycle, weather,
  procedural music/ambience/spell sounds and spoken dialogue, 3 save slots.
- **Controls** — touch (thumbstick, swipe camera, buttons), keyboard + mouse,
  gamepad-friendly layout. Graphics quality scales for weak phones
  (built and tuned with Helio G99 / 4 GB RAM in mind).

## Controls

| Action | Desktop | Mobile |
|---|---|---|
| Move | W A S D | Left thumbstick |
| Run | Shift | Push stick to edge |
| Jump | Space | ⤒ button |
| Camera | Drag mouse, wheel zoom | Swipe right side, pinch zoom |
| Cast spell | Click / F | ✨ button |
| Choose spell | 1–6 or Q | Tap spell bar |
| Talk / use / door | E | ✋ button |
| Broom flight | B (Space up, Shift down) | 🧹 button |
| Stealth | C | — |
| Map / Inventory / Journal | M / I / J | ☰ menu tabs |
| Pause & save | Esc / P | ☰ button |

## Project structure

```
index.html          entry page, menus, HUD
src/main.js         engine, player, camera, quests wiring, panels
src/world.js        castle, grounds, interiors, colliders, doors, zones
src/characters.js   character models, animation, NPC schedules
src/data.js         character & house definitions
src/systems.js      spells/FX, duel AI, potions, shop, Quidditch, saves
src/quests.js       story/side quests, dialogues, sorting, quest manager
src/audio.js        procedural music, ambience, SFX, voices
src/style.css       menu/HUD styling
vendor/             Three.js r160 (MIT) — no CDN needed
tools/              headless smoke test
```

## Tests

```bash
node tools/smoke-test.mjs   # module + systems self-test, no browser needed
```
