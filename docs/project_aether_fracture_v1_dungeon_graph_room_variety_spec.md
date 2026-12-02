# Project Aether-Fracture V1 — Dungeon Graph, Stepped Rooms & Room Variety Spec

**Design Goal:** Generate compact, replayable 6–7 room dungeon floors on a `3×3` macro-slot grid (`48×48` tiles) that pair *Trails*-style Free Roam exploration with XCOM-style tactical rooms—using **binary stepped elevation (`0 | 1`)** and **modular room archetypes** so every floor plays differently without adding stacked-floor engine complexity.

---

## 1. Floor Progression & Core Rules

**High-Level Flow:**
`START` → **Play Area** (`COMBAT` + `KEY_A` + `KEY_B` + `BONUS`) → **`ANTECHAMBER`** (Fortified Elite Pod) → **`EXIT`** (Safe Extraction)

| Pillar | Locked Rule | Gameplay Effect |
| :--- | :--- | :--- |
| **Grid Footprint** | `3×3` macro-slots (`16×16` tiles each = `48×48`) | 6–7 active rooms; 2–3 empty void slots naturally isolate Fog of War and prevent cross-room aggro. |
| **Soft Gate (`2B`)** | 1 Key unlocks `EXIT`; 2 Keys shatter `ANTECHAMBER` defenses | Creates a real risk-reward choice: rush the fortified elite pod with 1 key, or hunt the 2nd key to strip their buffs first. |
| **Key Claim (`3B`)** | Wipe Pod → Activate Pedestal | Defeating a Key or Bonus room's pod unlocks its Aether Terminal; walking up to it in Free Roam claims the reward. |
| **Backtracking (`5A`)** | Cleared Stays Cleared | Zero respawns; once a room's pod is defeated, traversing back through it is completely safe. |
| **Safe Extraction (`6A`)** | No fight inside `EXIT` | Crossing the unlocked Aether Seal at the back of the `ANTECHAMBER` wins the floor. |

### Key & Gate State Machine
* **0 Keys:** The `EXIT` doorway inside the `ANTECHAMBER` is **Sealed (Red)**. The Antechamber's elite pod is **Fortified** (`+2 Armor` and full Aether Shields).
* **1 Key:** The `EXIT` doorway **Unlocks (Amber)**. You can fight through the **Fortified** Antechamber pod and extract early.
* **2 Keys:** The Antechamber's fortification **Shatters (Cyan)**. The elite pod loses its bonus Armor/Shields and starts with `+20` AT-Bar delay.

---

## 2. Deterministic 4-Pass Graph Generator

Before stamping any tiles or cover, the generator builds and validates the macro-graph:

### Pass 1: Carve the Skeleton (6–7 Slots)
1. Pick a random edge slot as `START`.
2. Run a constrained random walk to claim **5 to 6 additional orthogonal slots** (total 6–7).
3. Add **exactly 1 loop edge** between two adjacent non-Start rooms so the play area has a tactical flanking route.
4. **Leaf Check:** Verify the graph has **at least two degree-1 leaf nodes** (excluding `START`). One will become `EXIT`, and the other will become `BONUS`. If fewer than two exist, snip one non-bridge edge or re-roll the walk.

### Pass 2: Assign Room Roles (BFS Distance)
Run a Breadth-First Search (BFS) from `START`:
1. **`EXIT`:** Assign to the degree-1 leaf with the **highest hop distance** from `START`.
2. **`ANTECHAMBER`:** Assign to the sole neighbor directly connected to `EXIT`.
3. **`BONUS`:** Assign to a remaining degree-1 dead-end leaf (not `START` or `EXIT`).
4. **`KEY_A` & `KEY_B`:** Pick 2 middle rooms not directly adjacent to `START` (preferring opposite sides of the flanking loop when possible).
5. **`COMBAT`:** Any remaining 1–2 slots become standard combat connectors.

### Pass 3: Anti-Softlock Reachability Check
Run a flood-fill from `START` treating **both `EXIT` and `ANTECHAMBER` as impassable walls**:
* Confirm `KEY_A`, `KEY_B`, and `BONUS` are all reachable inside this subgraph.
* This guarantees the player never has to fight the fortified Antechamber just to reach the key meant to weaken it.

### Pass 4: Stepped Elevation Assignment (`0 | 1`)
* **Lower Tier (`elevation: 0`):** `START`, `COMBAT`, `KEY_A`, `BONUS`.
* **Upper Tier (`elevation: 1`):** `ANTECHAMBER` and `EXIT` (plus optionally `KEY_B` if it connects directly to a lower-tier room).
* **Stair Corridors:** Whenever an edge links a `0` room to a `1` room, split the 3-tile-wide corridor into:
  1. Lower flat approach (`elevation: 0`)
  2. 2-tile-long, 3-tile-wide **Grand Staircase** (`isStair: true`)
  3. Upper flat landing (`elevation: 1`)
* **Binary Rule:** Upper-tier rooms (`elevation: 1`) never spawn internal raised platforms. Internal `4×4` platforms only spawn inside lower-tier (`elevation: 0`) rooms.

---

## 3. Tactical Room Archetypes (Variety Library)

Once roles and elevations are locked, each room stamps a **Room Archetype** onto its `10×10` to `12×12` interior. Every archetype strictly respects the **2-tile clear doorway apron** so no cover or hazard ever blocks an entrance.

### A. Combat & Connector Archetypes (`COMBAT` / `KEY`)

| Archetype | Tier | Interior Layout | Tactical Identity |
| :--- | :--- | :--- | :--- |
| **1. Pillared Hall** | `0` or `1` | Symmetrical grid of 4 Full Cover pillars flanked by low Half Cover barricades. | Classic XCOM firefight; clean sightlines with strong flanking lanes around the outer perimeter. |
| **2. Overwatch Gallery** | `0` only | One L-shaped `elevation: 1` balcony along a non-door wall with a 2-tile stair and Half Cover parapet. | High-stakes stealth (`1 → 0` vision cone); rewards sneaking under the cliff blind spot or rushing the stairs for `+10% Aim`. |
| **3. Sunken Courtyard** | `0` only | Central `elevation: 0` floor ringed on two opposite sides by `elevation: 1` walkways with stairs. | Prime **Ledge Drop** arena; `Shield Bash` and `Gale Surge` can shove enemies off the walkways for `+2` fall damage. |
| **4. Chasm Causeway** | `0` or `1` | Wide central 4-tile bridge with impassable void pits along the left/right edges and minimal Half Cover. | High-lethality chokepoint; favors Knight frontline holds, Piercing Shots, and knockback kills. |
| **5. Conduit Vault** | `0` or `1` | 2–3 volatile Aether Conduits placed next to central cover clusters. | Shooting a conduit detonates it in a 1-tile AoE (`3 DMG + Shocked`), turning positioning into an explosive trap. |
| **6. Barricade Crossroad** | `0` or `1` | One large `2×2` Full Cover monolith in the dead center, surrounded by diagonal Half Cover lanes. | Breaks long-range sightlines; forces close-quarters breaching, melee ambushes, and tight patrol evasion. |

### B. Key Room Archetypes (`KEY_A` / `KEY_B`)

| Archetype | Tier | Interior Layout | Tactical Identity |
| :--- | :--- | :--- | :--- |
| **7. Warden's Dais** | `0` only | Central `4×4` raised `elevation: 1` dais holding the **Key Pedestal**, with stairs on two opposite sides. | Pod patrols around the base of the dais; wiping them lets you ascend and claim the key. |
| **8. Twin-Pillar Vault** | `0` or `1` | Key Pedestal recessed against the back wall behind two Full Cover monoliths and staggered Half Cover. | Defensive killbox; encourages entering from the flanking loop corridor to hit the pod from the side. |

### C. Bonus Room Archetypes (`BONUS` — Dead-End)

| Archetype | Tier | Interior Layout | Reward on Terminal Activation |
| :--- | :--- | :--- | :--- |
| **9. Aether Reliquary** | `0` | Compact `8×8` shrine with 2 cover blocks and a glowing Emerald terminal. | **Full Squad Heal** (restores 100% HP and revives KO'd units). |
| **10. Chrono Spire** | `0` | Compact `8×8` chamber with a central Cyan spire and 4 corner pillars. | **Haste Blessing** (all Radiant units start the next combat with `-15` AT-Bar delay). |
| **11. Forge Cache** | `0` | Compact `8×8` armory with Half Cover weapon racks and an Amber terminal. | **Aether Plating** (`+1 Armor` to all Radiant units for the remainder of the floor). |

### D. Antechamber & Exit Archetypes (`ANTECHAMBER` / `EXIT`)

| Archetype | Tier | Interior Layout | Tactical Identity |
| :--- | :--- | :--- | :--- |
| **12. Fortified Sanctum** (`ANTECHAMBER`) | `1` (Elevated) | Flat elevated stone hall at the top of the 3-tile Grand Staircase; Half Cover breastworks face the stairs, and the **Aether Seal** sits on the rear wall. | Elite pod overlooks the stair approach; 2 Keys strip their fortification before you breach. |
| **13. Extraction Pad** (`EXIT`) | `1` (Elevated) | Small `6×6` safe sanctuary with a glowing gold Aether Portal in the center. | Stepping onto the portal completes the floor and advances to the next seed. |

---

## 4. Minimap & Visual Signposting

* **Color-Coded Room Roles:** `START` (Emerald), `COMBAT` (Cyan), `KEY` (Gold Key Icon), `BONUS` (Violet Diamond), `ANTECHAMBER` (Crimson), `EXIT` (Amber Portal).
* **Elevation Shading:** Render `elevation: 1` rooms on the minimap with a crisp bright border and small stair ticks on the connecting corridor so players can read verticality at a glance.
* **Room States:** `UNSEEN` (hidden) → `DISCOVERED` (full color) → `CLEARED` (dimmed slate; Key/Bonus icon turns into a checkmark once the pedestal is claimed).