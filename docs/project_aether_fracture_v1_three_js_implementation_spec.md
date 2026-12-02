# Project Aether-Fracture V1 — Three.js & GitHub Pages Blueprint

**Stack:** Vanilla ES Modules + Three.js (`0.187.0` via CDN Import Map) + HTML/CSS DOM HUD  
**Deployment:** Static GitHub Pages (zero build step, zero bundler)  
**Core Loop:** XCOM Tactical Grid & Cover Movement + *Trails of Cold Steel* AT-Bar Turn Order

---

## 1. V1 Scope Lock

Everything outside this table is vaulted until V1 has a playable start-to-finish battle loop in the browser.

| System | V1 Lock | Explicitly Cut for V1 |
| :--- | :--- | :--- |
| **Presentation** | Flat 24×24 square logical grid rendered with an Orthographic Isometric Three.js camera | Multi-tier vertical cliffs, ladders, bridges, rivers |
| **Factions** | 4 Radiant Player Units vs. 1 Enemy Faction (**Magitech-AI**, 3 archetypes) | Other 9 factions, faction monuments |
| **Maps** | 1 Biome, flat 24×24 BSP arena targeting **30% Full / 40% Half / 30% Open** cover ratio | 27 biomes, procedural archipelago overworld, trap rooms |
| **Hub / Downtime** | 2D HTML/CSS overlay with 4 tabs (*Squad, Armory, Research, Deploy*) | Walkable 3D Academy |
| **Assets** | Color-coded Three.js capsules, cover boxes, and emissive tile planes | Custom GLTF rigs, shaders, lighting overhauls |

---

## 2. Repository Structure & GitHub Pages Setup

```text
aether-fracture/
├── index.html                  # Import map (Three.js 0.187.0) + Canvas + DOM HUD
├── css/
│   └── style.css               # AT-Bar, Action Bar, Unit Stats, 4-Tab Academy Hub
└── src/
    ├── main.js                 # Three.js scene, orthographic camera, raycast input loop
    ├── data/
    │   ├── statuses.js         # StatusEffect enum & runtime class
    │   ├── skills.js           # All 14 skills (AP cost, CD, AT delay, targeting)
    │   └── units.js            # 4 Radiant + 3 Magitech-AI immutable blueprints
    └── battle/
        ├── gridManager.js      # A* pathfinding, BFS range, cover/flank, LoS, mutations
        ├── bspGenerator.js     # Flat 24x24 BSP arena with 30/40/30 cover distribution
        ├── unitController.js   # Runtime stats, statuses, Three.js mesh & async tweens
        ├── combatManager.js    # Trails AT-Bar queue + XCOM action/Overwatch state machine
        └── enemyAI.js          # Deterministic utility AI for the 3 Magitech-AI archetypes
```

### Zero-Build `index.html` Import Map

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Project Aether-Fracture V1</title>
  <link rel="stylesheet" href="./css/style.css" />
  <script type="importmap">
    {
      "imports": {
        "three": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js",
        "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/"
      }
    }
  </script>
</head>
<body>
  <div id="hud-at-bar"></div>
  <div id="hud-action-bar"></div>
  <script type="module" src="./src/main.js"></script>
</body>
</html>
```

---

## 3. Hybrid Combat Rules: XCOM Movement + Trails AT-Bar

### XCOM Movement & Tactical Grid
* **Action Economy:** When a unit reaches `AT = 0`, it receives **2 AP** for its turn.
  * **Move:** 1 AP (up to `moveRange` tiles via A* pathing; cannot cut diagonally around solid cover).
  * **Basic Attack:** 1 AP.
  * **Overwatch:** 1 AP (ends turn, watches range for enemy movement).
  * **Active Skills:** 1 AP or 2 AP.
* **Cover & Flanking:** Cardinal neighbors provide `HALF` (+20% Defense) or `FULL` / `WALL` (+40% Defense). If the dot product between the incoming attack vector and every adjacent cover normal is $\le 0$, the target is **Flanked** (0% cover defense, +25% crit chance).
* **Step-by-Step Interrupts:** Moving units step tile-by-tile. Entering a tile inside an enemy's `Overwatch` or `Suppressive Beam` triggers a reaction shot mid-move (unless using `Phase Lunge`).

### Trails AT-Bar Turn Order
* Instead of alternating faction turns, every living unit (and active `Telegraphed Rift` detonation) sits on a shared **Action Time (AT) timeline**.
* **Initialization:** At battle start, each unit's initial AT is `Math.round(1000 / unit.spd)` (with minor deterministic tie-breaker by ID).
* **Advancing Time:** Find the entry with the lowest `at` value (`minAT`). Subtract `minAT` from every entry on the timeline. The entry at `at === 0` acts immediately.
* **Post-Turn Delay Formula:**
  $$\text{AT}_{\text{delay}} = \left\lfloor \frac{(\text{BaseDelay} + \text{ActionDelay}) \times 100}{\text{SPD}} \right\rfloor$$
  * **Base Turn Delay:** `20` (Wait/Pass without acting = `12`).
  * **Per-Action Delay:** Move (`+5`), Basic Attack (`+8`), Overwatch (`+10`), 1-AP Skill (`+10` to `+15`), 2-AP Heavy Skill (`+20` to `+25`).
* **Status & Mutation Ticking:**
  * Unit statuses (`Bleeding`, `Pinned`, `Shocked`, `Marked`, `Aegis Stance`, `Iron Armor`) tick on the **affected unit's own AT turn**.
  * `Ferric Bulwark` ticks down each time its caster (Lithomancer) starts a turn.
  * `Telegraphed Rift` inserts a **virtual Rift Event** onto the AT-Bar with `at = 40`. Players can see on the turn bar exactly which units can move out of the 3×3 blast zone before detonation.

---

## 4. Locked V1 Roster (Stats + SPD + Skills)

### Radiant Squad (Player — 4 Units)

| Class | HP | Armor | SPD | Move | Range | DMG | Aim | Skill 1 (1 AP) | Skill 2 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- | :--- |
| **Knight** | 12 | 1 | 95 | 5 | 1 | 5 | 85 | **Shield Bash** *(CD 2, +12 AT)*: Hit + 1-tile knockback (+2 dmg on wall slam) | **Aegis Stance** *(1 AP, CD 2, +10 AT)*: -50% dmg taken + melee auto-counter |
| **Ranger** | 8 | 0 | 115 | 6 | 8 | 4 | 80 | **Pinning Shot** *(CD 2, +10 AT)*: 75% dmg + **Pinned** (-2 Move, no Overwatch) | **Radiant Execution** *(2 AP, CD 3, +22 AT)*: Ignores Half Cover, +50% crit dmg vs Flanked/`Shocked` |
| **Stormcaller** | 8 | 0 | 105 | 5 | 6 | 4 | 80 | **Arc Bolt** *(CD 2, +12 AT)*: Chains to 1 enemy within 2 tiles + **Shocked** | **Gale Surge** *(1 AP, CD 3, +15 AT)*: 3×3 AoE, 50% dmg + pushes 1 tile from center |
| **Lithomancer** | 10 | 1 | 100 | 5 | 5 | 4 | 75 | **Ferric Bulwark** *(CD 3, +12 AT)*: Spawns 1-tile Half Cover (3 turns) within 4 tiles | **Iron Mend** *(1 AP, CD 2, +12 AT)*: Heals ally (4 HP) + **+2 Armor** (1 turn) |

### Magitech-AI (Enemy — 3 Archetypes)

| Archetype | HP | Armor | SPD | Move | Range | DMG | Aim | Skill 1 | Skill 2 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- | :--- |
| **Striker-Shell** | 7 | 0 | 120 | 7 | 1 | 4 | 80 | **Phase Lunge** *(2 AP, CD 2, +22 AT)*: 5-tile straight dash + hit, ignores Overwatch | **Rending Slash** *(1 AP, CD 2, +12 AT)*: Shreds 2 Armor + **Bleeding** (1 dmg/turn, 2 turns) |
| **Aether-Fusilier** | 8 | 0 | 100 | 5 | 7 | 4 | 75 | **Suppressive Beam** *(2 AP, CD 2, +20 AT)*: Locks target (-25% Aim, reaction shot on move) | **Arcane Mark** *(1 AP, CD 2, +10 AT)*: **Marked** (+15% enemy Hit for 2 turns) |
| **Archon-Vessel** | 14 | 2 | 85 | 4 | 6 | 5 | 75 | **Telegraphed Rift** *(1 AP, CD 3, +18 AT)*: Marks 3×3 zone; detonates at AT +40 (6 dmg, destroys cover) | **Siphon Ward** *(1 AP, CD 3, +12 AT)*: Grants +3 Shield HP to self/ally within 5 tiles |

---

## 5. Data Schemas (`src/data/`)

### `src/data/statuses.js`

```javascript
export const StatusType = Object.freeze({
  NONE: 'NONE',
  PINNED: 'PINNED',             // -2 Move, cannot Overwatch
  SHOCKED: 'SHOCKED',           // -20% Aim, +2 damage taken from next hit
  BLEEDING: 'BLEEDING',         // 1 damage at start of affected unit's turn
  MARKED: 'MARKED',             // +15% enemy Hit chance against this unit
  SUPPRESSED: 'SUPPRESSED',     // -25% Aim, reaction shot on move; breaks if source moves/damaged
  AEGIS_STANCE: 'AEGIS_STANCE', // -50% damage taken, auto-counters first melee hit
  IRON_ARMOR: 'IRON_ARMOR'      // +2 temporary Armor
});

export class StatusEffect {
  constructor(type, turnsLeft = 1, magnitude = 0, sourceUnit = null) {
    this.type = type;
    this.turnsLeft = turnsLeft;
    this.magnitude = magnitude;
    this.sourceUnit = sourceUnit;
  }

  tick() {
    this.turnsLeft -= 1;
    return this.turnsLeft <= 0;
  }
}
```

### `src/data/skills.js`

```javascript
import { StatusType } from './statuses.js';

export const TargetType = Object.freeze({
  ENEMY: 'ENEMY',
  ALLY: 'ALLY',
  SELF: 'SELF',
  GROUND_AOE: 'GROUND_AOE',
  EMPTY_TILE: 'EMPTY_TILE',
  LINE_DASH: 'LINE_DASH'
});

export const EffectType = Object.freeze({
  DAMAGE: 'DAMAGE',
  KNOCKBACK: 'KNOCKBACK',
  CHAIN: 'CHAIN',
  SPAWN_COVER: 'SPAWN_COVER',
  HEAL_BUFF: 'HEAL_BUFF',
  SHIELD: 'SHIELD',
  STANCE: 'STANCE',
  SUPPRESS: 'SUPPRESS',
  DEBUFF_ONLY: 'DEBUFF_ONLY',
  TELEGRAPH_RIFT: 'TELEGRAPH_RIFT'
});

export const SKILLS = Object.freeze({
  // --- Radiant Skills ---
  shield_bash: {
    id: 'shield_bash', name: 'Shield Bash', apCost: 1, cooldown: 2, atDelay: 12,
    targetType: TargetType.ENEMY, range: 1, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.KNOCKBACK, damageMult: 1.0, flatAmount: 2
  },
  aegis_stance: {
    id: 'aegis_stance', name: 'Aegis Stance', apCost: 1, cooldown: 2, atDelay: 10,
    targetType: TargetType.SELF, range: 0, aoeRadius: 0, requiresLos: false,
    effectType: EffectType.STANCE, applyStatus: StatusType.AEGIS_STANCE, statusDuration: 1
  },
  pinning_shot: {
    id: 'pinning_shot', name: 'Pinning Shot', apCost: 1, cooldown: 2, atDelay: 10,
    targetType: TargetType.ENEMY, range: 8, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, damageMult: 0.75,
    applyStatus: StatusType.PINNED, statusDuration: 1
  },
  radiant_execution: {
    id: 'radiant_execution', name: 'Radiant Execution', apCost: 2, cooldown: 3, atDelay: 22,
    targetType: TargetType.ENEMY, range: 8, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, damageMult: 1.0, ignoresHalfCover: true,
    bonusCritDamagePct: 0.5, bonusVsStatus: StatusType.SHOCKED
  },
  arc_bolt: {
    id: 'arc_bolt', name: 'Arc Bolt', apCost: 1, cooldown: 2, atDelay: 12,
    targetType: TargetType.ENEMY, range: 6, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.CHAIN, damageMult: 1.0, chainTargets: 1, chainRadius: 2,
    applyStatus: StatusType.SHOCKED, statusDuration: 1
  },
  gale_surge: {
    id: 'gale_surge', name: 'Gale Surge', apCost: 1, cooldown: 3, atDelay: 15,
    targetType: TargetType.GROUND_AOE, range: 6, aoeRadius: 1, requiresLos: true,
    effectType: EffectType.KNOCKBACK, damageMult: 0.5
  },
  ferric_bulwark: {
    id: 'ferric_bulwark', name: 'Ferric Bulwark', apCost: 1, cooldown: 3, atDelay: 12,
    targetType: TargetType.EMPTY_TILE, range: 4, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.SPAWN_COVER, statusDuration: 3
  },
  iron_mend: {
    id: 'iron_mend', name: 'Iron Mend', apCost: 1, cooldown: 2, atDelay: 12,
    targetType: TargetType.ALLY, range: 5, allowSelf: true, requiresLos: false,
    effectType: EffectType.HEAL_BUFF, flatAmount: 4,
    applyStatus: StatusType.IRON_ARMOR, statusDuration: 1, statusMagnitude: 2
  },

  // --- Magitech-AI Skills ---
  phase_lunge: {
    id: 'phase_lunge', name: 'Phase Lunge', apCost: 2, cooldown: 2, atDelay: 22,
    targetType: TargetType.LINE_DASH, range: 5, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, damageMult: 1.0, ignoresOverwatch: true
  },
  rending_slash: {
    id: 'rending_slash', name: 'Rending Slash', apCost: 1, cooldown: 2, atDelay: 12,
    targetType: TargetType.ENEMY, range: 1, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, damageMult: 1.0, armorShred: 2,
    applyStatus: StatusType.BLEEDING, statusDuration: 2, statusMagnitude: 1
  },
  suppressive_beam: {
    id: 'suppressive_beam', name: 'Suppressive Beam', apCost: 2, cooldown: 2, atDelay: 20,
    targetType: TargetType.ENEMY, range: 7, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.SUPPRESS,
    applyStatus: StatusType.SUPPRESSED, statusDuration: 1
  },
  arcane_mark: {
    id: 'arcane_mark', name: 'Arcane Mark', apCost: 1, cooldown: 2, atDelay: 10,
    targetType: TargetType.ENEMY, range: 7, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DEBUFF_ONLY,
    applyStatus: StatusType.MARKED, statusDuration: 2
  },
  telegraphed_rift: {
    id: 'telegraphed_rift', name: 'Telegraphed Rift', apCost: 1, cooldown: 3, atDelay: 18,
    targetType: TargetType.GROUND_AOE, range: 6, aoeRadius: 1, requiresLos: true,
    effectType: EffectType.TELEGRAPH_RIFT, flatAmount: 6, riftDelayAT: 40
  },
  siphon_ward: {
    id: 'siphon_ward', name: 'Siphon Ward', apCost: 1, cooldown: 3, atDelay: 12,
    targetType: TargetType.ALLY, range: 5, allowSelf: true, requiresLos: false,
    effectType: EffectType.SHIELD, flatAmount: 3
  }
});
```

### `src/data/units.js`

```javascript
export const Faction = Object.freeze({
  RADIANT: 0,
  MAGITECH_AI: 1
});

export const UNIT_BLUEPRINTS = Object.freeze({
  knight: {
    archetype: 'knight', name: 'Knight', faction: Faction.RADIANT, color: 0x3b82f6,
    maxHp: 12, armor: 1, spd: 95, moveRange: 5, attackRange: 1, baseDamage: 5, aim: 85, crit: 15,
    skills: ['shield_bash', 'aegis_stance']
  },
  ranger: {
    archetype: 'ranger', name: 'Ranger', faction: Faction.RADIANT, color: 0x10b981,
    maxHp: 8, armor: 0, spd: 115, moveRange: 6, attackRange: 8, baseDamage: 4, aim: 80, crit: 20,
    skills: ['pinning_shot', 'radiant_execution']
  },
  stormcaller: {
    archetype: 'stormcaller', name: 'Stormcaller', faction: Faction.RADIANT, color: 0x06b6d4,
    maxHp: 8, armor: 0, spd: 105, moveRange: 5, attackRange: 6, baseDamage: 4, aim: 80, crit: 15,
    skills: ['arc_bolt', 'gale_surge']
  },
  lithomancer: {
    archetype: 'lithomancer', name: 'Lithomancer', faction: Faction.RADIANT, color: 0xf59e0b,
    maxHp: 10, armor: 1, spd: 100, moveRange: 5, attackRange: 5, baseDamage: 4, aim: 75, crit: 10,
    skills: ['ferric_bulwark', 'iron_mend']
  },
  striker_shell: {
    archetype: 'striker_shell', name: 'Striker-Shell', faction: Faction.MAGITECH_AI, color: 0xef4444,
    maxHp: 7, armor: 0, spd: 120, moveRange: 7, attackRange: 1, baseDamage: 4, aim: 80, crit: 15,
    skills: ['phase_lunge', 'rending_slash']
  },
  aether_fusilier: {
    archetype: 'aether_fusilier', name: 'Aether-Fusilier', faction: Faction.MAGITECH_AI, color: 0xd946ef,
    maxHp: 8, armor: 0, spd: 100, moveRange: 5, attackRange: 7, baseDamage: 4, aim: 75, crit: 10,
    skills: ['suppressive_beam', 'arcane_mark']
  },
  archon_vessel: {
    archetype: 'archon_vessel', name: 'Archon-Vessel', faction: Faction.MAGITECH_AI, color: 0x9333ea,
    maxHp: 14, armor: 2, spd: 85, moveRange: 4, attackRange: 6, baseDamage: 5, aim: 75, crit: 10,
    skills: ['telegraphed_rift', 'siphon_ward']
  }
});
```

---

## 6. Grid Manager (`src/battle/gridManager.js`)

Replaces Godot's `AStarGrid2D` with a fast, zero-dependency A* pathfinder, BFS reachable-tile solver, cardinal cover/flanking math, Bresenham LoS, knockback resolution, and Three.js greybox geometry management.

```javascript
import * as THREE from 'three';

export const CoverType = Object.freeze({
  NONE: 0,
  HALF: 1, // +20% def, blocks flanking, allows LoS
  FULL: 2, // +40% def, blocks flanking, blocks LoS unless adjacent
  WALL: 3  // Indestructible full cover + blocks LoS
});

export const CARDINAL_DIRS = [
  { x: 0, y: -1 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 }
];

const ALL_DIRS = [
  ...CARDINAL_DIRS,
  { x: -1, y: -1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: 1, y: 1 }
];

export class GridManager {
  constructor(scene, width = 24, height = 24, tileSize = 2.0) {
    this.scene = scene;
    this.width = width;
    this.height = height;
    this.tileSize = tileSize;

    this.cells = [];
    this.activeBulwarks = []; // { x, y, turnsLeft, ownerId }
    this.activeRifts = new Map(); // riftId -> { id, cells, damage, source, visuals }

    this.geometryGroup = new THREE.Group();
    this.vfxGroup = new THREE.Group();
    this.scene.add(this.geometryGroup);
    this.scene.add(this.vfxGroup);

    this.initialize(width, height);
  }

  initialize(width = 24, height = 24) {
    this.width = width;
    this.height = height;
    this.activeBulwarks = [];
    this.activeRifts.clear();
    this._clearGroup(this.geometryGroup);
    this._clearGroup(this.vfxGroup);

    this.cells = Array.from({ length: width }, (_, x) =>
      Array.from({ length: height }, (_, y) => ({
        x, y, cover: CoverType.NONE, occupant: null, visual: null
      }))
    );

    this._buildFloorMesh();
  }

  inBounds(x, y) {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  gridToWorld(x, y, yOffset = 0) {
    return new THREE.Vector3(
      (x + 0.5) * this.tileSize,
      yOffset,
      (y + 0.5) * this.tileSize
    );
  }

  worldToGrid(vec3) {
    return {
      x: Math.floor(vec3.x / this.tileSize),
      y: Math.floor(vec3.z / this.tileSize)
    };
  }

  isSolid(x, y) {
    if (!this.inBounds(x, y)) return true;
    const c = this.cells[x][y];
    return c.cover !== CoverType.NONE || c.occupant !== null;
  }

  setCover(x, y, coverType, spawnMesh = true) {
    if (!this.inBounds(x, y)) return;
    const cell = this.cells[x][y];
    if (cell.visual) {
      this.geometryGroup.remove(cell.visual);
      cell.visual = null;
    }
    cell.cover = coverType;
    if (spawnMesh && coverType !== CoverType.NONE) {
      cell.visual = this._spawnCoverMesh(x, y, coverType);
    }
  }

  setOccupant(x, y, unit) {
    if (!this.inBounds(x, y)) return;
    this.cells[x][y].occupant = unit;
  }

  getOccupant(x, y) {
    return this.inBounds(x, y) ? this.cells[x][y].occupant : null;
  }

  // --- A* Pathfinding (No Diagonal Corner-Cutting) ---
  getMovePath(start, goal, maxSteps = Infinity) {
    if (!this.inBounds(goal.x, goal.y) || this.isSolid(goal.x, goal.y)) return [];
    if (start.x === goal.x && start.y === goal.y) return [];

    const key = (p) => `${p.x},${p.y}`;
    const open = [{ ...start, g: 0, f: Math.abs(goal.x - start.x) + Math.abs(goal.y - start.y) }];
    const cameFrom = new Map();
    const gScore = new Map([[key(start), 0]]);

    while (open.length > 0) {
      open.sort((a, b) => a.f - b.f);
      const curr = open.shift();
      if (curr.x === goal.x && curr.y === goal.y) {
        const path = [];
        let node = curr;
        while (node) {
          path.unshift({ x: node.x, y: node.y });
          node = cameFrom.get(key(node));
        }
        return path.length - 1 <= maxSteps ? path : [];
      }

      for (const dir of ALL_DIRS) {
        const nx = curr.x + dir.x;
        const ny = curr.y + dir.y;
        if (!this.inBounds(nx, ny)) continue;
        if (this.isSolid(nx, ny) && !(nx === goal.x && ny === goal.y)) continue;

        // Prevent diagonal clipping past corners
        if (dir.x !== 0 && dir.y !== 0) {
          if (this.isSolid(curr.x + dir.x, curr.y) || this.isSolid(curr.x, curr.y + dir.y)) {
            continue;
          }
        }

        const tentativeG = curr.g + 1;
        const nk = `${nx},${ny}`;
        if (tentativeG < (gScore.get(nk) ?? Infinity)) {
          cameFrom.set(nk, curr);
          gScore.set(nk, tentativeG);
          const h = Math.abs(goal.x - nx) + Math.abs(goal.y - ny);
          open.push({ x: nx, y: ny, g: tentativeG, f: tentativeG + h });
        }
      }
    }
    return [];
  }

  getReachableCells(origin, moveRange) {
    const reachable = [];
    const visited = new Map([[`${origin.x},${origin.y}`, 0]]);
    const queue = [origin];

    while (queue.length > 0) {
      const curr = queue.shift();
      const dist = visited.get(`${curr.x},${curr.y}`);
      if (dist >= moveRange) continue;

      for (const dir of CARDINAL_DIRS) {
        const nx = curr.x + dir.x;
        const ny = curr.y + dir.y;
        const k = `${nx},${ny}`;
        if (!this.inBounds(nx, ny) || visited.has(k) || this.isSolid(nx, ny)) continue;
        visited.set(k, dist + 1);
        reachable.push({ x: nx, y: ny, dist: dist + 1 });
        queue.push({ x: nx, y: ny });
      }
    }
    return reachable;
  }

  // --- Cover, Flanking & Bresenham LoS ---
  getCoverAgainst(attacker, defender) {
    const dx = attacker.x - defender.x;
    const dy = attacker.y - defender.y;
    if (dx * dx + dy * dy <= 1) return CoverType.NONE; // Melee ignores cover

    let best = CoverType.NONE;
    for (const dir of CARDINAL_DIRS) {
      const nx = defender.x + dir.x;
      const ny = defender.y + dir.y;
      if (!this.inBounds(nx, ny)) continue;
      const c = this.cells[nx][ny].cover;
      if (c === CoverType.NONE) continue;

      if (dx * dir.x + dy * dir.y > 0) {
        const eff = c === CoverType.WALL ? CoverType.FULL : c;
        if (eff > best) best = eff;
      }
    }
    return best;
  }

  isFlanked(attacker, defender) {
    return this.getCoverAgainst(attacker, defender) === CoverType.NONE;
  }

  getCoverDefenseBonus(cover) {
    if (cover === CoverType.HALF) return 20;
    if (cover === CoverType.FULL || cover === CoverType.WALL) return 40;
    return 0;
  }

  hasLineOfSight(a, b) {
    const line = this._bresenham(a, b);
    if (line.length <= 2) return true;

    for (let i = 1; i < line.length - 1; i++) {
      const c = line[i];
      const cover = this.cells[c.x][c.y].cover;
      if (cover === CoverType.WALL) return false;
      if (cover === CoverType.FULL) {
        const adjStart = Math.abs(c.x - a.x) + Math.abs(c.y - a.y) === 1;
        const adjEnd = Math.abs(c.x - b.x) + Math.abs(c.y - b.y) === 1;
        if (!adjStart && !adjEnd) return false;
      }
    }
    return true;
  }

  // --- Knockback (Shield Bash & Gale Surge) ---
  resolveKnockback(targetCell, pushDir) {
    const stepX = Math.sign(pushDir.x);
    const stepY = Math.sign(pushDir.y);
    const dest = { x: targetCell.x + stepX, y: targetCell.y + stepY };

    if (!this.inBounds(dest.x, dest.y) || this.isSolid(dest.x, dest.y)) {
      return { moved: false, newCell: targetCell, hitObstacle: true };
    }

    const unit = this.getOccupant(targetCell.x, targetCell.y);
    if (unit) {
      this.setOccupant(targetCell.x, targetCell.y, null);
      this.setOccupant(dest.x, dest.y, unit);
    }
    return { moved: true, newCell: dest, hitObstacle: false };
  }

  // --- Cell Mutations: Ferric Bulwark & Telegraphed Rift ---
  spawnFerricBulwark(x, y, ownerId, durationTurns = 3) {
    if (this.isSolid(x, y)) return false;
    this.setCover(x, y, CoverType.HALF, true);
    const mesh = this.cells[x][y].visual;
    if (mesh) {
      mesh.material = new THREE.MeshStandardMaterial({
        color: 0x598cb8, metalness: 0.75, roughness: 0.3
      });
    }
    this.activeBulwarks.push({ x, y, ownerId, turnsLeft: durationTurns });
    return true;
  }

  tickBulwarksForOwner(ownerId) {
    for (let i = this.activeBulwarks.length - 1; i >= 0; i--) {
      if (this.activeBulwarks[i].ownerId !== ownerId) continue;
      this.activeBulwarks[i].turnsLeft -= 1;
      if (this.activeBulwarks[i].turnsLeft <= 0) {
        const { x, y } = this.activeBulwarks[i];
        this.activeBulwarks.splice(i, 1);
        if (this.cells[x][y].cover === CoverType.HALF) {
          this.setCover(x, y, CoverType.NONE);
        }
      }
    }
  }

  createTelegraphedRift(riftId, center, radius = 1, damage = 6, source = null) {
    const affected = [];
    const visuals = [];
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        const x = center.x + dx;
        const y = center.y + dy;
        if (!this.inBounds(x, y) || this.cells[x][y].cover === CoverType.WALL) continue;
        affected.push({ x, y });
        visuals.push(this._spawnRiftWarning(x, y));
      }
    }
    this.activeRifts.set(riftId, { id: riftId, cells: affected, damage, source, visuals });
    return affected;
  }

  detonateRift(riftId) {
    const rift = this.activeRifts.get(riftId);
    if (!rift) return [];
    this.activeRifts.delete(riftId);

    for (const v of rift.visuals) this.vfxGroup.remove(v);

    const hits = [];
    for (const { x, y } of rift.cells) {
      const cov = this.cells[x][y].cover;
      if (cov === CoverType.HALF || cov === CoverType.FULL) {
        this.destroyCoverAt(x, y);
      }
      const occupant = this.getOccupant(x, y);
      if (occupant) {
        hits.push({ unit: occupant, cell: { x, y }, damage: rift.damage, source: rift.source });
      }
    }
    return hits;
  }

  destroyCoverAt(x, y) {
    if (!this.inBounds(x, y)) return;
    const cov = this.cells[x][y].cover;
    if (cov === CoverType.NONE || cov === CoverType.WALL) return;
    this.activeBulwarks = this.activeBulwarks.filter((b) => !(b.x === x && b.y === y));
    this.setCover(x, y, CoverType.NONE);
  }

  // --- Helpers & Greybox Meshes ---
  _bresenham(a, b) {
    const pts = [];
    let x0 = a.x, y0 = a.y;
    const dx = Math.abs(b.x - x0), dy = -Math.abs(b.y - y0);
    const sx = x0 < b.x ? 1 : -1, sy = y0 < b.y ? 1 : -1;
    let err = dx + dy;
    while (true) {
      pts.push({ x: x0, y: y0 });
      if (x0 === b.x && y0 === b.y) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    return pts;
  }

  _buildFloorMesh() {
    const geo = new THREE.BoxGeometry(this.width * this.tileSize, 0.2, this.height * this.tileSize);
    const mat = new THREE.MeshStandardMaterial({ color: 0x262930 });
    const floor = new THREE.Mesh(geo, mat);
    floor.position.set(this.width * this.tileSize * 0.5, -0.1, this.height * this.tileSize * 0.5);
    floor.name = 'TacticalFloor';
    this.geometryGroup.add(floor);

    const gridHelper = new THREE.GridHelper(
      this.width * this.tileSize, this.width, 0x3f4552, 0x323742
    );
    gridHelper.position.set(this.width * this.tileSize * 0.5, 0.01, this.height * this.tileSize * 0.5);
    this.geometryGroup.add(gridHelper);
  }

  _spawnCoverMesh(x, y, coverType) {
    const height = coverType === CoverType.HALF ? 0.9 : coverType === CoverType.FULL ? 1.8 : 2.6;
    const color = coverType === CoverType.HALF ? 0x8c8573 : coverType === CoverType.FULL ? 0x615d57 : 0x383840;
    const geo = new THREE.BoxGeometry(this.tileSize * 0.9, height, this.tileSize * 0.9);
    const mat = new THREE.MeshStandardMaterial({ color });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(this.gridToWorld(x, y, height * 0.5));
    this.geometryGroup.add(mesh);
    return mesh;
  }

  _spawnRiftWarning(x, y) {
    const geo = new THREE.PlaneGeometry(this.tileSize * 0.92, this.tileSize * 0.92);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xd926f2, transparent: true, opacity: 0.45, side: THREE.DoubleSide
    });
    const plane = new THREE.Mesh(geo, mat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.copy(this.gridToWorld(x, y, 0.05));
    this.vfxGroup.add(plane);
    return plane;
  }

  _clearGroup(group) {
    while (group.children.length > 0) group.remove(group.children[0]);
  }
}
```

---

## 7. BSP Arena Generator (`src/battle/bspGenerator.js`)

Generates a flat 24×24 tactical arena with perimeter walls, carved BSP rooms connected by 2-tile-wide corridors, guaranteed safe spawn zones (South for Radiant, North for Magitech-AI), and interior cover tuned to the **30% Full / 40% Half / 30% Open** ratio without sealing off traversal.

```javascript
import { CoverType, CARDINAL_DIRS } from './gridManager.js';

class BSPNode {
  constructor(x, y, w, h) {
    this.x = x; this.y = y; this.w = w; this.h = h;
    this.left = null; this.right = null; this.room = null;
  }

  split(minSize = 7) {
    if (this.left || this.right) return false;
    let splitH = Math.random() > 0.5;
    if (this.w > this.h && this.w / this.h >= 1.25) splitH = false;
    else if (this.h > this.w && this.h / this.w >= 1.25) splitH = true;

    const max = (splitH ? this.h : this.w) - minSize;
    if (max <= minSize) return false;

    const cut = Math.floor(minSize + Math.random() * (max - minSize));
    if (splitH) {
      this.left = new BSPNode(this.x, this.y, this.w, cut);
      this.right = new BSPNode(this.x, this.y + cut, this.w, this.h - cut);
    } else {
      this.left = new BSPNode(this.x, this.y, cut, this.h);
      this.right = new BSPNode(this.x + cut, this.y, this.w - cut, this.h);
    }
    return true;
  }
}

export class BSPGenerator {
  static generateArena(grid, width = 24, height = 24) {
    grid.initialize(width, height);

    // 1. Fill interior with WALL, then carve BSP rooms + corridors
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        grid.setCover(x, y, CoverType.WALL, false);
      }
    }

    const root = new BSPNode(1, 1, width - 2, height - 2);
    const leaves = [];
    const queue = [root];

    while (queue.length > 0) {
      const node = queue.shift();
      if (node.split(7)) {
        queue.push(node.left, node.right);
      } else {
        leaves.push(node);
      }
    }

    // Carve rooms (leave 1-tile margin inside each leaf)
    const rooms = [];
    for (const leaf of leaves) {
      const rw = Math.max(4, leaf.w - 2);
      const rh = Math.max(4, leaf.h - 2);
      const rx = leaf.x + 1;
      const ry = leaf.y + 1;
      leaf.room = { x: rx, y: ry, w: rw, h: rh, cx: Math.floor(rx + rw / 2), cy: Math.floor(ry + rh / 2) };
      rooms.push(leaf.room);

      for (let x = rx; x < rx + rw; x++) {
        for (let y = ry; y < ry + rh; y++) {
          grid.setCover(x, y, CoverType.NONE, false);
        }
      }
    }

    // Connect rooms with 2-tile-wide corridors so flanking lanes always exist
    for (let i = 1; i < rooms.length; i++) {
      this._carveCorridor(grid, rooms[i - 1], rooms[i]);
    }

    // 2. Carve guaranteed spawn bays (South = Radiant, North = Magitech-AI)
    const playerSpawns = this._carveSpawnZone(grid, Math.floor(width / 2) - 2, height - 4, 4);
    const enemySpawns = this._carveSpawnZone(grid, Math.floor(width / 2) - 2, 2, 3);

    // Connect spawn bays to nearest room
    this._carveCorridor(grid, { cx: Math.floor(width / 2), cy: height - 3 }, rooms[rooms.length - 1]);
    this._carveCorridor(grid, { cx: Math.floor(width / 2), cy: 3 }, rooms[0]);

    // 3. Populate interior cover: 30% Full / 40% Half / 30% Open (scaled to ~22% tile density)
    //    Ensures tactical lanes remain open while cover distribution hits the 30/40/30 mix.
    const spawnSet = new Set([...playerSpawns, ...enemySpawns].map((p) => `${p.x},${p.y}`));
    for (let x = 2; x < width - 2; x++) {
      for (let y = 4; y < height - 4; y++) {
        if (grid.cells[x][y].cover !== CoverType.NONE) continue;
        if (spawnSet.has(`${x},${y}`)) continue;
        if (this._hasAdjacentCover(grid, x, y)) continue; // Avoid clumping cover into choke-blocks

        const roll = Math.random();
        if (roll < 0.24) {
          // Inside cover placements: ~43% Full (30/70) and ~57% Half (40/70)
          const coverRoll = Math.random();
          const type = coverRoll < 0.43 ? CoverType.FULL : CoverType.HALF;
          grid.setCover(x, y, type, false);
        }
      }
    }

    // 4. Spawn Three.js meshes once all carving & cover decisions are finalized
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        const cov = grid.cells[x][y].cover;
        if (cov !== CoverType.NONE) {
          grid.setCover(x, y, cov, true);
        }
      }
    }

    return { playerSpawns, enemySpawns };
  }

  static _carveCorridor(grid, a, b) {
    let x = a.cx, y = a.cy;
    while (x !== b.cx) {
      grid.setCover(x, y, CoverType.NONE, false);
      if (grid.inBounds(x, y + 1) && y + 1 < grid.height - 1) {
        grid.setCover(x, y + 1, CoverType.NONE, false);
      }
      x += Math.sign(b.cx - x);
    }
    while (y !== b.cy) {
      grid.setCover(x, y, CoverType.NONE, false);
      if (grid.inBounds(x + 1, y) && x + 1 < grid.width - 1) {
        grid.setCover(x + 1, y, CoverType.NONE, false);
      }
      y += Math.sign(b.cy - y);
    }
  }

  static _carveSpawnZone(grid, startX, startY, count) {
    const spawns = [];
    for (let i = 0; i < count; i++) {
      const sx = startX + i;
      const sy = startY;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (grid.inBounds(sx + dx, sy + dy) && sx + dx > 0 && sx + dx < grid.width - 1 && sy + dy > 0 && sy + dy < grid.height - 1) {
            grid.setCover(sx + dx, sy + dy, CoverType.NONE, false);
          }
        }
      }
      spawns.push({ x: sx, y: sy });
    }
    return spawns;
  }

  static _hasAdjacentCover(grid, x, y) {
    let neighbors = 0;
    for (const d of CARDINAL_DIRS) {
      if (grid.cells[x + d.x][y + d.y].cover !== CoverType.NONE) neighbors++;
    }
    return neighbors >= 2;
  }
}
```

---

## 8. Unit Controller (`src/battle/unitController.js`)

Manages mutable runtime combat state, cooldowns, statuses, Trails AT-Bar value, Three.js capsule visuals, and async movement/knockback tweens.

```javascript
import * as THREE from 'three';
import { StatusEffect, StatusType } from '../data/statuses.js';
import { SKILLS } from '../data/skills.js';

export class UnitController {
  constructor(id, blueprint, startCell, grid, scene) {
    this.id = id;
    this.data = blueprint;
    this.grid = grid;
    this.scene = scene;

    // Runtime Stats
    this.hp = blueprint.maxHp;
    this.maxHp = blueprint.maxHp;
    this.shield = 0;
    this.armor = blueprint.armor;
    this.spd = blueprint.spd;
    this.ap = 2;

    // Trails AT-Bar state
    this.at = Math.round(1000 / this.spd);
    this.turnActionDelay = 0;

    // Tactical state
    this.gridPos = { ...startCell };
    this.isOverwatching = false;
    this.suppressingTarget = null;
    this.statuses = [];
    this.cooldowns = new Map(); // skillId -> turnsRemaining

    // Three.js Greybox Capsule
    this.mesh = this._createCapsuleMesh(blueprint.color);
    this.mesh.position.copy(grid.gridToWorld(startCell.x, startCell.y, 0.9));
    this.scene.add(this.mesh);
    this.grid.setOccupant(startCell.x, startCell.y, this);
  }

  isDead() {
    return this.hp <= 0;
  }

  getEffectiveMoveRange() {
    const pinnedPenalty = this.hasStatus(StatusType.PINNED) ? 2 : 0;
    return Math.max(1, this.data.moveRange - pinnedPenalty);
  }

  getEffectiveArmor() {
    const bonus = this.getStatus(StatusType.IRON_ARMOR)?.magnitude ?? 0;
    return Math.max(0, this.armor + bonus);
  }

  getEffectiveAim() {
    let aim = this.data.aim;
    if (this.hasStatus(StatusType.SHOCKED)) aim -= 20;
    if (this.hasStatus(StatusType.SUPPRESSED)) aim -= 25;
    return Math.max(5, aim);
  }

  // --- Turn Lifecycle (Trails AT-Bar) ---
  onTurnStart() {
    this.ap = 2;
    this.turnActionDelay = 0;
    this.isOverwatching = false;
    this.clearSuppressionLink();

    // Tick cooldowns
    for (const [skillId, cd] of this.cooldowns.entries()) {
      if (cd <= 1) this.cooldowns.delete(skillId);
      else this.cooldowns.set(skillId, cd - 1);
    }

    // Tick statuses (Bleeding deals damage at start of turn)
    for (let i = this.statuses.length - 1; i >= 0; i--) {
      const st = this.statuses[i];
      if (st.type === StatusType.BLEEDING) {
        this.takeDamage(st.magnitude || 1, true);
      }
      if (st.tick()) {
        this.statuses.splice(i, 1);
      }
    }
  }

  computeNextATDelay() {
    const baseDelay = this.turnActionDelay === 0 ? 12 : 20; // Waiting is faster
    return Math.floor(((baseDelay + this.turnActionDelay) * 100) / this.spd);
  }

  spendAp(cost, atDelay = 5) {
    this.ap = Math.max(0, this.ap - cost);
    this.turnActionDelay += atDelay;
  }

  canUseSkill(skillId) {
    const skill = SKILLS[skillId];
    if (!skill) return false;
    if (this.ap < skill.apCost) return false;
    if ((this.cooldowns.get(skillId) ?? 0) > 0) return false;
    return true;
  }

  triggerCooldown(skillId) {
    const skill = SKILLS[skillId];
    if (skill && skill.cooldown > 0) {
      this.cooldowns.set(skillId, skill.cooldown);
    }
  }

  // --- Damage, Healing, Shield & Statuses ---
  takeDamage(rawAmount, ignoreArmor = false) {
    if (this.isDead()) return 0;

    // Taking damage breaks Suppressive Beam immediately
    this.clearSuppressionLink();

    let dmg = rawAmount;
    if (this.hasStatus(StatusType.SHOCKED)) {
      dmg += 2;
      this.removeStatus(StatusType.SHOCKED); // Consumed on next hit
    }
    if (this.hasStatus(StatusType.AEGIS_STANCE)) {
      dmg = Math.ceil(dmg * 0.5);
    }
    if (!ignoreArmor) {
      dmg = Math.max(1, dmg - this.getEffectiveArmor());
    }

    // Shield absorbs first
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, dmg);
      this.shield -= absorbed;
      dmg -= absorbed;
    }

    this.hp = Math.max(0, this.hp - dmg);
    this._flashDamage();

    if (this.isDead()) {
      this.grid.setOccupant(this.gridPos.x, this.gridPos.y, null);
      this.scene.remove(this.mesh);
    }
    return dmg;
  }

  heal(amount) {
    if (this.isDead()) return;
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  addShield(amount) {
    if (this.isDead()) return;
    this.shield += amount;
  }

  shredArmor(amount) {
    this.armor = Math.max(0, this.armor - amount);
  }

  addStatus(type, duration = 1, magnitude = 0, sourceUnit = null) {
    if (type === StatusType.NONE) return;
    this.removeStatus(type);
    this.statuses.push(new StatusEffect(type, duration, magnitude, sourceUnit));
  }

  hasStatus(type) {
    return this.statuses.some((s) => s.type === type);
  }

  getStatus(type) {
    return this.statuses.find((s) => s.type === type) ?? null;
  }

  removeStatus(type) {
    this.statuses = this.statuses.filter((s) => s.type !== type);
  }

  clearSuppressionLink() {
    if (this.suppressingTarget) {
      this.suppressingTarget.removeStatus(StatusType.SUPPRESSED);
      this.suppressingTarget = null;
    }
  }

  // --- Async Three.js Movement Tween ---
  tweenToCell(cell, durationMs = 180) {
    const start = this.mesh.position.clone();
    const end = this.grid.gridToWorld(cell.x, cell.y, 0.9);

    return new Promise((resolve) => {
      const t0 = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - t0) / durationMs);
        this.mesh.position.lerpVectors(start, end, t);
        if (t < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }

  _createCapsuleMesh(colorHex) {
    const geo = new THREE.CapsuleGeometry(0.45, 0.9, 4, 8);
    const mat = new THREE.MeshStandardMaterial({ color: colorHex });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.unitId = this.id;
    return mesh;
  }

  _flashDamage() {
    const orig = this.data.color;
    this.mesh.material.color.setHex(0xffffff);
    setTimeout(() => {
      if (!this.isDead()) this.mesh.material.color.setHex(orig);
    }, 140);
  }
}
```

---

## 9. Combat Manager (`src/battle/combatManager.js`)

Combines the **Trails AT-Bar Queue** with **XCOM 2-AP action execution**, step-by-step Overwatch/Suppression interrupts, and virtual `Telegraphed Rift` timeline entries.

```javascript
import { Faction, UNIT_BLUEPRINTS } from '../data/units.js';
import { SKILLS, EffectType } from '../data/skills.js';
import { StatusType } from '../data/statuses.js';
import { CoverType } from './gridManager.js';
import { BSPGenerator } from './bspGenerator.js';
import { UnitController } from './unitController.js';

export const CombatState = Object.freeze({
  BATTLE_START: 'BATTLE_START',
  AT_ADVANCE: 'AT_ADVANCE',
  UNIT_TURN_START: 'UNIT_TURN_START',
  PLAYER_INPUT: 'PLAYER_INPUT',
  TARGETING: 'TARGETING',
  EXECUTING_ACTION: 'EXECUTING_ACTION',
  AI_THINKING: 'AI_THINKING',
  BATTLE_END: 'BATTLE_END'
});

export class CombatManager {
  constructor(grid, enemyAI, scene, onHudUpdate) {
    this.grid = grid;
    this.enemyAI = enemyAI;
    this.scene = scene;
    this.onHudUpdate = onHudUpdate;

    this.state = CombatState.BATTLE_START;
    this.units = [];
    this.timeline = []; // Entries: { kind: 'unit'|'rift', at: number, ref: UnitController|string }
    this.activeUnit = null;
    this.pendingSkill = null;
    this._riftCounter = 0;
  }

  startBattle() {
    this.state = CombatState.BATTLE_START;
    const { playerSpawns, enemySpawns } = BSPGenerator.generateArena(this.grid, 24, 24);

    const playerRoster = ['knight', 'ranger', 'stormcaller', 'lithomancer'];
    const enemyRoster = ['striker_shell', 'aether_fusilier', 'archon_vessel'];

    this.units = [];
    this.timeline = [];

    playerRoster.forEach((key, idx) => {
      const u = new UnitController(`p_${idx}`, UNIT_BLUEPRINTS[key], playerSpawns[idx], this.grid, this.scene);
      this.units.push(u);
      this.timeline.push({ kind: 'unit', at: u.at, ref: u });
    });

    enemyRoster.forEach((key, idx) => {
      const u = new UnitController(`e_${idx}`, UNIT_BLUEPRINTS[key], enemySpawns[idx], this.grid, this.scene);
      this.units.push(u);
      this.timeline.push({ kind: 'unit', at: u.at, ref: u });
    });

    this.advanceATBar();
  }

  // --- Trails AT-Bar Advancement ---
  async advanceATBar() {
    if (this._checkBattleEnd()) return;
    this.state = CombatState.AT_ADVANCE;

    // Strip dead units from timeline
    this.timeline = this.timeline.filter((e) => e.kind === 'rift' || !e.ref.isDead());
    this.timeline.sort((a, b) => a.at - b.at);

    const next = this.timeline[0];
    const delta = next.at;
    for (const entry of this.timeline) entry.at -= delta;

    // Handle Virtual Rift Detonation Event
    if (next.kind === 'rift') {
      this.timeline.shift();
      this.state = CombatState.EXECUTING_ACTION;
      const hits = this.grid.detonateRift(next.ref);
      for (const hit of hits) {
        hit.unit.takeDamage(hit.damage, false);
      }
      this._notifyHud();
      if (!this._checkBattleEnd()) this.advanceATBar();
      return;
    }

    // Unit Turn Start
    this.activeUnit = next.ref;
    this.state = CombatState.UNIT_TURN_START;
    this.activeUnit.onTurnStart();
    this.grid.tickBulwarksForOwner(this.activeUnit.id);

    if (this.activeUnit.isDead()) {
      this.advanceATBar();
      return;
    }

    this._notifyHud();

    if (this.activeUnit.data.faction === Faction.RADIANT) {
      this.state = CombatState.PLAYER_INPUT;
    } else {
      this.state = CombatState.AI_THINKING;
      await this._runEnemyTurn(this.activeUnit);
    }
  }

  endActiveUnitTurn() {
    const entry = this.timeline.find((e) => e.kind === 'unit' && e.ref === this.activeUnit);
    if (entry) {
      entry.at = this.activeUnit.computeNextATDelay();
    }
    this.activeUnit = null;
    this.pendingSkill = null;
    this.advanceATBar();
  }

  // --- Deterministic Preview for Trails AT-Bar UI ---
  getTurnOrderPreview(count = 10) {
    return [...this.timeline]
      .filter((e) => e.kind === 'rift' || !e.ref.isDead())
      .sort((a, b) => a.at - b.at)
      .slice(0, count)
      .map((e) => ({
        kind: e.kind,
        at: e.at,
        name: e.kind === 'rift' ? 'Rift Detonation' : e.ref.data.name,
        faction: e.kind === 'rift' ? Faction.MAGITECH_AI : e.ref.data.faction
      }));
  }

  // --- Action Execution (XCOM Rules) ---
  async executeAction(unit, action) {
    this.state = CombatState.EXECUTING_ACTION;

    if (action.type === 'move') {
      await this._executeMove(unit, action.path, false);
    } else if (action.type === 'basic_attack') {
      unit.spendAp(1, 8);
      this._resolveAttack(unit, action.targetUnit, { damageMult: 1.0 });
    } else if (action.type === 'overwatch') {
      if (!unit.hasStatus(StatusType.PINNED)) {
        unit.isOverwatching = true;
        unit.spendAp(unit.ap, 10); // Ends turn
      }
    } else if (action.type === 'skill') {
      await this._executeSkill(unit, SKILLS[action.skillId], action.targetCell, action.targetUnit);
    } else if (action.type === 'wait') {
      unit.ap = 0;
    }

    this._notifyHud();
    if (this._checkBattleEnd()) return;

    if (unit.isDead() || unit.ap <= 0) {
      this.endActiveUnitTurn();
    } else if (unit.data.faction === Faction.RADIANT) {
      this.state = CombatState.PLAYER_INPUT;
      this._notifyHud();
    }
  }

  async _executeMove(unit, path, ignoresOverwatch = false) {
    unit.clearSuppressionLink();
    unit.spendAp(1, 5);
    this.grid.setOccupant(unit.gridPos.x, unit.gridPos.y, null);

    for (let i = 1; i < path.length; i++) {
      const step = path[i];
      await unit.tweenToCell(step);
      unit.gridPos = { ...step };

      if (!ignoresOverwatch) {
        const watcher = this._findTriggeredWatcher(unit);
        if (watcher) {
          watcher.isOverwatching = false;
          this._resolveAttack(watcher, unit, { damageMult: 1.0, aimPenalty: 10 });
          if (unit.isDead()) return;
        }
      }
    }
    this.grid.setOccupant(unit.gridPos.x, unit.gridPos.y, unit);
  }

  async _executeSkill(unit, skill, targetCell, targetUnit) {
    unit.spendAp(skill.apCost, skill.atDelay);
    unit.triggerCooldown(skill.id);

    switch (skill.effectType) {
      case EffectType.DAMAGE:
        if (skill.id === 'phase_lunge' && targetUnit) {
          const path = this.grid.getMovePath(unit.gridPos, targetCell, skill.range);
          if (path.length > 1) await this._executeMove(unit, path, true);
        }
        if (targetUnit && !unit.isDead()) {
          this._resolveAttack(unit, targetUnit, skill);
        }
        break;

      case EffectType.KNOCKBACK:
        if (skill.aoeRadius > 0) {
          // Gale Surge (3x3)
          for (let dx = -skill.aoeRadius; dx <= skill.aoeRadius; dx++) {
            for (let dy = -skill.aoeRadius; dy <= skill.aoeRadius; dy++) {
              const victim = this.grid.getOccupant(targetCell.x + dx, targetCell.y + dy);
              if (victim && victim.data.faction !== unit.data.faction) {
                this._resolveAttack(unit, victim, skill);
                if (!victim.isDead()) {
                  const kb = this.grid.resolveKnockback(victim.gridPos, { x: dx || 1, y: dy });
                  if (kb.moved) { victim.gridPos = kb.newCell; await victim.tweenToCell(kb.newCell, 120); }
                }
              }
            }
          }
        } else if (targetUnit) {
          // Shield Bash
          this._resolveAttack(unit, targetUnit, skill);
          if (!targetUnit.isDead()) {
            const dir = { x: targetUnit.gridPos.x - unit.gridPos.x, y: targetUnit.gridPos.y - unit.gridPos.y };
            const kb = this.grid.resolveKnockback(targetUnit.gridPos, dir);
            if (kb.hitObstacle) targetUnit.takeDamage(skill.flatAmount || 2, true);
            else { targetUnit.gridPos = kb.newCell; await targetUnit.tweenToCell(kb.newCell, 120); }
          }
        }
        break;

      case EffectType.CHAIN:
        if (targetUnit) {
          this._resolveAttack(unit, targetUnit, skill);
          const secondary = this.units.find(
            (u) => !u.isDead() && u !== targetUnit && u.data.faction !== unit.data.faction &&
            Math.abs(u.gridPos.x - targetUnit.gridPos.x) + Math.abs(u.gridPos.y - targetUnit.gridPos.y) <= skill.chainRadius
          );
          if (secondary) this._resolveAttack(unit, secondary, skill);
        }
        break;

      case EffectType.SPAWN_COVER:
        this.grid.spawnFerricBulwark(targetCell.x, targetCell.y, unit.id, skill.statusDuration);
        break;

      case EffectType.HEAL_BUFF:
        if (targetUnit) {
          targetUnit.heal(skill.flatAmount);
          targetUnit.addStatus(skill.applyStatus, skill.statusDuration, skill.statusMagnitude, unit);
        }
        break;

      case EffectType.SHIELD:
        if (targetUnit) targetUnit.addShield(skill.flatAmount);
        break;

      case EffectType.STANCE:
        unit.addStatus(skill.applyStatus, skill.statusDuration, 0, unit);
        break;

      case EffectType.SUPPRESS:
        if (targetUnit) {
          unit.suppressingTarget = targetUnit;
          targetUnit.addStatus(StatusType.SUPPRESSED, skill.statusDuration, 0, unit);
        }
        break;

      case EffectType.DEBUFF_ONLY:
        if (targetUnit) targetUnit.addStatus(skill.applyStatus, skill.statusDuration, 0, unit);
        break;

      case EffectType.TELEGRAPH_RIFT: {
        const riftId = `rift_${++this._riftCounter}`;
        this.grid.createTelegraphedRift(riftId, targetCell, skill.aoeRadius, skill.flatAmount, unit);
        this.timeline.push({ kind: 'rift', at: skill.riftDelayAT || 40, ref: riftId });
        break;
      }
    }
  }

  _resolveAttack(attacker, defender, mod = {}) {
    let cover = this.grid.getCoverAgainst(attacker.gridPos, defender.gridPos);
    if (mod.ignoresHalfCover && cover === CoverType.HALF) cover = CoverType.NONE;

    const flanked = cover === CoverType.NONE;
    let hitChance = attacker.getEffectiveAim() - this.grid.getCoverDefenseBonus(cover) - (mod.aimPenalty ?? 0);
    if (defender.hasStatus(StatusType.MARKED)) hitChance += 15;
    hitChance = Math.max(5, Math.min(100, hitChance));

    if (Math.random() * 100 > hitChance) return false; // Miss

    let critChance = attacker.data.crit + (flanked ? 25 : 0);
    const isCrit = Math.random() * 100 <= critChance;

    let dmg = Math.round(attacker.data.baseDamage * (mod.damageMult ?? 1.0));
    if (isCrit) {
      let critMult = 1.5;
      if (mod.bonusCritDamagePct && (flanked || defender.hasStatus(mod.bonusVsStatus))) {
        critMult += mod.bonusCritDamagePct;
      }
      dmg = Math.round(dmg * critMult);
    }

    if (mod.armorShred) defender.shredArmor(mod.armorShred);
    defender.takeDamage(dmg, false);

    if (!defender.isDead() && mod.applyStatus) {
      defender.addStatus(mod.applyStatus, mod.statusDuration ?? 1, mod.statusMagnitude ?? 0, attacker);
    }

    // Knight Aegis Stance melee auto-counter
    const dist = Math.abs(attacker.gridPos.x - defender.gridPos.x) + Math.abs(attacker.gridPos.y - defender.gridPos.y);
    if (!defender.isDead() && dist === 1 && defender.hasStatus(StatusType.AEGIS_STANCE)) {
      defender.removeStatus(StatusType.AEGIS_STANCE);
      attacker.takeDamage(defender.data.baseDamage, false);
    }
    return true;
  }

  _findTriggeredWatcher(movingUnit) {
    // 1. Suppressive Beam reaction shot
    const sup = movingUnit.getStatus(StatusType.SUPPRESSED);
    if (sup && sup.sourceUnit && !sup.sourceUnit.isDead()) {
      movingUnit.removeStatus(StatusType.SUPPRESSED);
      sup.sourceUnit.suppressingTarget = null;
      return sup.sourceUnit;
    }
    // 2. Standard Overwatch
    return this.units.find(
      (u) => !u.isDead() && u.isOverwatching && u.data.faction !== movingUnit.data.faction &&
      Math.hypot(u.gridPos.x - movingUnit.gridPos.x, u.gridPos.y - movingUnit.gridPos.y) <= u.data.attackRange &&
      this.grid.hasLineOfSight(u.gridPos, movingUnit.gridPos)
    ) ?? null;
  }

  async _runEnemyTurn(unit) {
    while (!unit.isDead() && unit.ap > 0 && this.state !== CombatState.BATTLE_END) {
      const action = this.enemyAI.chooseAction(unit, this.units, this.grid);
      await this.executeAction(unit, action);
    }
  }

  _checkBattleEnd() {
    const playersAlive = this.units.some((u) => u.data.faction === Faction.RADIANT && !u.isDead());
    const enemiesAlive = this.units.some((u) => u.data.faction === Faction.MAGITECH_AI && !u.isDead());
    if (!playersAlive || !enemiesAlive) {
      this.state = CombatState.BATTLE_END;
      this._notifyHud({ winner: playersAlive ? Faction.RADIANT : Faction.MAGITECH_AI });
      return true;
    }
    return false;
  }

  _notifyHud(extra = {}) {
    if (this.onHudUpdate) {
      this.onHudUpdate({
        state: this.state,
        activeUnit: this.activeUnit,
        turnOrder: this.getTurnOrderPreview(10),
        ...extra
      });
    }
  }
}
```

---

## 10. Deterministic Utility Enemy AI (`src/battle/enemyAI.js`)

Scores candidate actions per archetype so each Magitech-AI unit plays its intended tactical role without behavior-tree bloat.

```javascript
import { Faction } from '../data/units.js';
import { CoverType, CARDINAL_DIRS } from './gridManager.js';
import { StatusType } from '../data/statuses.js';

export class EnemyAI {
  chooseAction(unit, allUnits, grid) {
    const players = allUnits.filter((u) => u.data.faction === Faction.RADIANT && !u.isDead());
    const allies = allUnits.filter((u) => u.data.faction === Faction.MAGITECH_AI && !u.isDead());
    if (players.length === 0) return { type: 'wait' };

    switch (unit.data.archetype) {
      case 'striker_shell':
        return this._thinkStriker(unit, players, grid);
      case 'aether_fusilier':
        return this._thinkFusilier(unit, players, grid);
      case 'archon_vessel':
        return this._thinkArchon(unit, players, allies, grid);
      default:
        return { type: 'wait' };
    }
  }

  // 1. Striker-Shell: Punishes turtling via Phase Lunge, shreds Armor with Rending Slash
  _thinkStriker(unit, players, grid) {
    // Adjacent melee target? Prefer Rending Slash on armored targets, else Basic Attack
    const adjTarget = players.find((p) => this._manhattan(unit.gridPos, p.gridPos) === 1);
    if (adjTarget) {
      if (unit.canUseSkill('rending_slash') && adjTarget.getEffectiveArmor() > 0) {
        return { type: 'skill', skillId: 'rending_slash', targetCell: adjTarget.gridPos, targetUnit: adjTarget };
      }
      return { type: 'basic_attack', targetUnit: adjTarget };
    }

    // Phase Lunge (2 AP, ignores Overwatch) if a player is within 5 tiles
    if (unit.canUseSkill('phase_lunge')) {
      for (const p of players) {
        const stopCell = this._findAdjacentFreeCell(p.gridPos, grid);
        if (!stopCell) continue;
        const path = grid.getMovePath(unit.gridPos, stopCell, 5);
        if (path.length > 1) {
          return { type: 'skill', skillId: 'phase_lunge', targetCell: stopCell, targetUnit: p };
        }
      }
    }

    // Otherwise close distance toward nearest player
    const nearest = this._nearest(unit.gridPos, players);
    const goal = this._findAdjacentFreeCell(nearest.gridPos, grid);
    if (goal) {
      const fullPath = grid.getMovePath(unit.gridPos, goal);
      if (fullPath.length > 1) {
        const stepPath = fullPath.slice(0, unit.getEffectiveMoveRange() + 1);
        return { type: 'move', path: stepPath };
      }
    }
    return { type: 'wait' };
  }

  // 2. Aether-Fusilier: Takes cover, locks down high-threat targets with Suppressive Beam or Arcane Mark
  _thinkFusilier(unit, players, grid) {
    const visible = players.filter(
      (p) => this._manhattan(unit.gridPos, p.gridPos) <= unit.data.attackRange && grid.hasLineOfSight(unit.gridPos, p.gridPos)
    );

    // If exposed and has 2 AP, reposition to best cover tile first
    const inCover = visible.every((p) => grid.getCoverAgainst(p.gridPos, unit.gridPos) !== CoverType.NONE);
    if (!inCover && unit.ap === 2) {
      const bestCover = this._findBestCoverTile(unit, players, grid, 4, 7);
      if (bestCover) {
        const path = grid.getMovePath(unit.gridPos, bestCover, unit.getEffectiveMoveRange());
        if (path.length > 1) return { type: 'move', path };
      }
    }

    if (visible.length > 0) {
      // Prioritize Ranger or Stormcaller for Suppressive Beam
      const priority = visible.find((p) => p.data.archetype === 'ranger' || p.data.archetype === 'stormcaller') ?? visible[0];
      if (unit.canUseSkill('suppressive_beam') && !priority.hasStatus(StatusType.SUPPRESSED)) {
        return { type: 'skill', skillId: 'suppressive_beam', targetCell: priority.gridPos, targetUnit: priority };
      }
      if (unit.canUseSkill('arcane_mark') && !priority.hasStatus(StatusType.MARKED)) {
        return { type: 'skill', skillId: 'arcane_mark', targetCell: priority.gridPos, targetUnit: priority };
      }
      return { type: 'basic_attack', targetUnit: this._lowestHp(visible) };
    }

    // Advance toward cover within firing range
    const moveTile = this._findBestCoverTile(unit, players, grid, 4, 7);
    if (moveTile) {
      const path = grid.getMovePath(unit.gridPos, moveTile, unit.getEffectiveMoveRange());
      if (path.length > 1) return { type: 'move', path };
    }
    return { type: 'wait' };
  }

  // 3. Archon-Vessel: Drops Telegraphed Rift on clusters/cover, shields wounded allies
  _thinkArchon(unit, players, allies, grid) {
    // 1. Siphon Ward on any ally below 60% HP within 5 tiles
    if (unit.canUseSkill('siphon_ward')) {
      const wounded = allies.find(
        (a) => a.hp / a.maxHp < 0.6 && this._manhattan(unit.gridPos, a.gridPos) <= 5
      );
      if (wounded) {
        return { type: 'skill', skillId: 'siphon_ward', targetCell: wounded.gridPos, targetUnit: wounded };
      }
    }

    // 2. Telegraphed Rift targeting the player cell that catches the most Radiant units in 3x3
    if (unit.canUseSkill('telegraphed_rift')) {
      let bestCenter = null;
      let bestScore = 0;
      for (const p of players) {
        if (this._manhattan(unit.gridPos, p.gridPos) > 6) continue;
        if (!grid.hasLineOfSight(unit.gridPos, p.gridPos)) continue;
        const hits = players.filter(
          (o) => Math.abs(o.gridPos.x - p.gridPos.x) <= 1 && Math.abs(o.gridPos.y - p.gridPos.y) <= 1
        ).length;
        if (hits > bestScore) { bestScore = hits; bestCenter = p.gridPos; }
      }
      if (bestCenter) {
        return { type: 'skill', skillId: 'telegraphed_rift', targetCell: bestCenter, targetUnit: null };
      }
    }

    // 3. Basic Void Pulse if in range
    const inRange = players.filter(
      (p) => this._manhattan(unit.gridPos, p.gridPos) <= unit.data.attackRange && grid.hasLineOfSight(unit.gridPos, p.gridPos)
    );
    if (inRange.length > 0) {
      return { type: 'basic_attack', targetUnit: this._lowestHp(inRange) };
    }

    // 4. Advance slowly to mid-range cover
    const tile = this._findBestCoverTile(unit, players, grid, 3, 6);
    if (tile) {
      const path = grid.getMovePath(unit.gridPos, tile, unit.getEffectiveMoveRange());
      if (path.length > 1) return { type: 'move', path };
    }
    return { type: 'wait' };
  }

  // --- Utility Helpers ---
  _findBestCoverTile(unit, players, grid, minDist, maxDist) {
    const candidates = grid.getReachableCells(unit.gridPos, unit.getEffectiveMoveRange());
    let bestTile = null;
    let bestScore = -Infinity;

    for (const c of candidates) {
      let score = 0;
      const nearestDist = Math.min(...players.map((p) => this._manhattan(c, p.gridPos)));
      if (nearestDist >= minDist && nearestDist <= maxDist) score += 20;
      else score -= Math.abs(nearestDist - maxDist) * 3;

      for (const p of players) {
        const cov = grid.getCoverAgainst(p.gridPos, c);
        if (cov === CoverType.FULL) score += 15;
        else if (cov === CoverType.HALF) score += 8;
        if (grid.hasLineOfSight(c, p.gridPos) && this._manhattan(c, p.gridPos) <= unit.data.attackRange) {
          score += 10;
        }
      }

      if (score > bestScore) { bestScore = score; bestTile = c; }
    }
    return bestTile;
  }

  _findAdjacentFreeCell(targetPos, grid) {
    for (const d of CARDINAL_DIRS) {
      const nx = targetPos.x + d.x;
      const ny = targetPos.y + d.y;
      if (grid.inBounds(nx, ny) && !grid.isSolid(nx, ny)) return { x: nx, y: ny };
    }
    return null;
  }

  _manhattan(a, b) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }

  _nearest(pos, list) {
    return list.reduce((best, cur) => (this._manhattan(pos, cur.gridPos) < this._manhattan(pos, best.gridPos) ? cur : best));
  }

  _lowestHp(list) {
    return list.reduce((best, cur) => (cur.hp < best.hp ? cur : best));
  }
}
```

---

## 11. Build Order Checklist (GitHub Pages V1)

1. **Boot Scene (`src/main.js`):** Orthographic camera at isometric angle `(30, 30, 30)` looking at `(24, 0, 24)`, directional + ambient light, `Raycaster` against `TacticalFloor` to resolve hovered/clicked `(x, y)` grid cells.
2. **Grid + BSP Verify:** Call `BSPGenerator.generateArena(grid)` on load; confirm 4 Radiant capsules spawn South and 3 Magitech-AI capsules spawn North with clean cover lanes.
3. **AT-Bar HUD:** Render `combatManager.getTurnOrderPreview(10)` into `#hud-at-bar` on every `onHudUpdate`.
4. **Player Input:** Click reachable tile to call `combatManager.executeAction(activeUnit, { type: 'move', path })`; click Action Bar buttons for Basic Attack, Overwatch, and the 2 class skills.
5. **Deploy:** Push repo to GitHub and enable **Settings → Pages → Deploy from branch (`main`)**.