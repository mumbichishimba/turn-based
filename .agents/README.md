# Project Aether Fracture — Agent & Developer Knowledgebase

3D tactical turn-based roguelike combining **Free Roam** stealth exploration with **AT-timeline Turn-Based Combat** built in Three.js and vanilla ES modules.

- **Repository:** `mumbichishimba/turn-based` (deploys to GitHub Pages via `.github/workflows/deploy.yml`)
- **Latest Baseline Commit:** `c632028` (45 room archetypes on Legacy Grid, 3-stage Fog of War, 29 tests across 5 suites)

---

## Stack & Commands

| Item | Details |
| :--- | :--- |
| Runtime | Node.js `v22+` (`"type": "module"`), browser ES modules |
| Renderer / Bundler | `three@^0.187.0`, `vite@^8.4.0` (`vite.config.js` sets `base: './'` + manual `three-vendor` chunk) |
| Dev Server | `npm run dev` |
| Run Tests | `npm test` (`node --test tests/*.test.js` — 5 suites, 29 tests) |
| Production Build | `npm run build` (**runs `npm test && vite build`** -> `./dist`) |
| Preview Build | `npm run preview` |

---

## Knowledgebase Map

| File | Focus |
| :--- | :--- |
| [architecture.md](./knowledge/architecture.md) | Module map, game-mode loop (`FREE_ROAM` / `AMBUSH_SETUP` / `TURN_BASED_COMBAT`), coordinate systems, 3D rendering, keybindings |
| [dungeon_and_grid.md](./knowledge/dungeon_and_grid.md) | Legacy macro-slot dungeon layout, progression graph, all **45 room archetypes** (21 core + 24 adapted), stairs/bridges/traversal, 3-stage Fog of War & minimap |
| [combat_and_data.md](./knowledge/combat_and_data.md) | Radiant & Magitech-AI units, 2-AP / AT timeline, combat math, AoE zones & elemental overlaps, 15 statuses, AI, patrol states & relics |
| [decisions_and_pitfalls.md](./knowledge/decisions_and_pitfalls.md) | Architectural history, non-obvious invariants checklist, automated test coverage & how to add rooms safely |

> Original feature & math design docs live in [`../docs/`](../docs/), with reference screenshots in `docs/images/`.

---

## Working Conventions

1. **Gate every change with `npm run build`** so all 29 tests across the 5 suites and Vite bundling stay green before committing/pushing to `main`.
2. **Avoid unnecessary `import(...)` async chunks.** `.github/workflows/deploy.yml` replaces `./dist` on every push to `main`; static top-level imports (like `RoomViewer` in `src/main.js`) prevent stale-hash 404 errors for open sessions.
3. **Preserve existing comments and docstrings** unless directly changing that logic.
