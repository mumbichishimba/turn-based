# Project Aether-Fracture V1 — Enemy AI & Attack Patterns

**Faction:** Magitech-AI (3 Archetypes)  
**Architecture:** Deterministic Utility AI (`src/battle/enemyAI.js`) — zero behavior trees, zero opaque randomness.  
**Combat Hybrid:** XCOM 2-AP Grid Movement & Cover + *Trails* AT-Bar Turn Order.

---

## 1. Core AI Design Philosophy

* **Readable Intent:** Players should be able to predict what an enemy wants to do after seeing it act once. Every archetype enforces a single tactical pressure:
  * **Striker-Shell** punishes passive turtling and Overwatch camps.
  * **Aether-Fusilier** punishes exposed flanks and locks down high-damage glass cannons.
  * **Archon-Vessel** punishes static cover formations and rewards burst focus-fire.
* **Deterministic Scoring:** Given the same board state, the AI picks the highest-scoring legal action. No RNG coin flips on whether to use a skill.
* **AT-Bar & AP Awareness:** Because 2-AP skills incur heavier Trails AT-Bar delays (`+20` to `+22` AT), enemies only commit 2-AP openers when the tactical payoff beats a `Move (1 AP) + Attack/Skill (1 AP)` sequence.

---

## 2. Shared Positioning & Threat Evaluation

All three archetypes share a common tile-scoring pass when evaluating reachable cells (`grid.getReachableCells()`):

$$\text{TileScore}(c) = W_{\text{range}} + W_{\text{cover}} + W_{\text{los}} + W_{\text{flank}} - P_{\text{rift}} - P_{\text{overwatch}}$$

| Factor | Weight / Rule | Purpose |
| :--- | :--- | :--- |
| **Optimal Range ($W_{\text{range}}$)** | `+20` inside preferred band; `-3` per tile outside | Keeps Fusiliers/Archons at mid-long range and Strikers closing in. |
| **Cover Value ($W_{\text{cover}}$)** | `+15` Full Cover, `+8` Half Cover (per visible player) | Prevents ranged units from standing in the open. |
| **Line of Sight ($W_{\text{los}}$)** | `+10` per player unit in LoS and weapon range | Avoids hiding behind pillars with zero shots available. |
| **Flank Bonus ($W_{\text{flank}}$)** | `+18` if tile flanks at least one player unit | Encourages aggressive angle-taking. |
| **Rift Avoidance ($P_{\text{rift}}$)** | `-100` if tile is inside an active `Telegraphed Rift` | Stops enemies from walking into their own Archon's blast zone. |
| **Overwatch Caution ($P_{\text{overwatch}}$)** | `-25` if moving triggers player Overwatch (ignored by `Phase Lunge`) | Makes Fusiliers/Archons respect Overwatch lanes while Strikers break them. |

### Shared Target Priority Modifiers
When choosing between multiple valid Radiant targets, add these weights:
* **Lethal Kill Available:** `+50` (always secure a downed player unit).
* **Target is `Marked`:** `+20` (creates natural focus-fire with Aether-Fusilier).
* **Target is Flanked:** `+15`.
* **Target is in `Aegis Stance`:** `-30` for melee attacks (prevents Striker-Shell from suiciding into Knight's auto-counter unless lethal).

---

## 3. Archetype Breakdown & Attack Patterns

### 1. Striker-Shell (*Melee Rusher / Anti-Turtle*)
* **Stats:** `HP 7 | Armor 0 | SPD 120 | Move 7 | Range 1 | DMG 4`
* **Tactical Job:** High-speed flanker that acts first on the AT-Bar, breaks Overwatch traps, and shreds Knight/Lithomancer armor.

#### Decision Priority
1. **Adjacent Melee Kill or Shred (1 AP):** If adjacent to a Radiant unit:
   * Use **Rending Slash** (`1 AP`, `CD 2`, `+12 AT`) if off cooldown and target has `Armor > 0` or `HP > 4` (applies `Bleeding` + shreds 2 Armor).
   * Otherwise use **Basic Attack** (`1 AP`, `+8 AT`).
2. **Anti-Overwatch Breach (`Phase Lunge`, 2 AP):** If not adjacent, `Phase Lunge` is off cooldown, `AP === 2`, and a straight/clear path ($\le 5$ tiles) reaches a Radiant unit:
   * Prioritize targets currently in **Overwatch**, then **Ranger/Stormcaller** (0 Armor).
   * Ignores Overwatch triggers on the way in.
3. **Aggressive Flank Advance (1 AP Move → 1 AP Strike):**
   * Move up to `7` tiles (or `5` if `Pinned`) to an adjacent free cell of the highest-priority target, then follow up with `Rending Slash` or `Basic Attack`.
4. **Double Move / Cover Hop (2 AP):** If no target is reachable in 1 Move, advance toward the nearest Radiant unit while ending adjacent to Half/Full cover if available.

#### Typical 2-AP Turn Patterns
* **Opener:** `Phase Lunge (2 AP)` → dives straight past Ranger's Overwatch into the backline.
* **Brawler:** `Rending Slash (1 AP)` → `Basic Attack (1 AP)` (if already engaged) OR `Move (1 AP)` → `Rending Slash (1 AP)`.
* **Counterplay:** Knight's `Aegis Stance` deters melee dives; Stormcaller's `Gale Surge` or Knight's `Shield Bash` knocks it back; Ranger's `Pinning Shot` cuts its 7-tile reach to 5.

---

### 2. Aether-Fusilier (*Ranged Suppressor / Force Multiplier*)
* **Stats:** `HP 8 | Armor 0 | SPD 100 | Move 5 | Range 7 | DMG 4`
* **Tactical Job:** Controls lanes from cover, neutralizes the highest-threat Radiant shooter, and paints targets with `Arcane Mark` for squad focus-fire.

#### Decision Priority
1. **Escape Danger / Take Cover (1 AP):** If currently inside a `Telegraphed Rift` or flanked by a visible Radiant unit (and `AP === 2`), move to the highest-scoring cover tile within `4–7` tiles of the squad first.
2. **Lockdown (`Suppressive Beam`, 2 AP):** If in cover, `AP === 2`, and `Suppressive Beam` is off cooldown:
   * Target priority: **Ranger** > **Stormcaller** > any Radiant unit not yet `Suppressed`.
   * Applies `-25% Aim` and arms a reaction shot if the target moves.
3. **Setup (`Arcane Mark`, 1 AP):** If `AP >= 1` and `Arcane Mark` is off cooldown:
   * Mark the highest-priority visible Radiant unit that is not already `Marked` (`+15%` hit chance for all enemies for 2 turns).
   * Follow up with **Basic Attack** (`1 AP`) or **Reposition to Cover** (`1 AP`).
4. **Suppressive Fire / Skirmish:** Fire **Basic Attack** (`1 AP`) at the lowest-HP visible target (preferring `Marked` or Flanked targets). If 1 AP remains and exposed, move to cover; if already in Full Cover, enter **Overwatch** (`1 AP`).

#### Typical 2-AP Turn Patterns
* **Lockdown Turn:** `Suppressive Beam (2 AP)` from Full Cover.
* **Setup & Shoot:** `Arcane Mark (1 AP)` → `Basic Attack (1 AP)`.
* **Skirmish:** `Move to Cover (1 AP)` → `Arcane Mark (1 AP)` or `Basic Attack (1 AP)`.
* **Counterplay:** Any damage or knockback (`Shield Bash`, `Gale Surge`, `Arc Bolt` chain) immediately breaks `Suppressive Beam`.

---

### 3. Archon-Vessel (*Heavy Caster / Area Denial*)
* **Stats:** `HP 14 | Armor 2 | SPD 85 | Move 4 | Range 6 | DMG 5`
* **Tactical Job:** Slow, armored anchor that blows up Radiant cover nests with `Telegraphed Rift` and sustains damaged allies with `Siphon Ward`.

#### Decision Priority
1. **Emergency Sustain (`Siphon Ward`, 1 AP):** If `Siphon Ward` is off cooldown and any Magitech-AI unit (including self) within 5 tiles is below **60% HP**:
   * Cast `Siphon Ward` (`+3 Shield HP`), prioritizing `Archon-Vessel` if under 50% HP, otherwise the lowest-HP ally.
2. **Area Denial (`Telegraphed Rift`, 1 AP):** If `Telegraphed Rift` is off cooldown and a 3×3 zone within 6 tiles can hit:
   * **2+ Radiant units**, OR
   * **1 Radiant unit + at least 1 piece of Half/Full Cover** (including Lithomancer's `Ferric Bulwark`).
   * Places a virtual `Rift Detonation` event on the AT-Bar at `AT + 40`.
3. **Void Pulse (`Basic Attack`, 1 AP):** Fire at the lowest-HP or `Marked` Radiant unit within 6 tiles with LoS.
4. **Slow Advance (1 AP):** Move toward mid-range (`3–6` tiles) cover without entering any active `Telegraphed Rift`.

#### Typical 2-AP Turn Patterns
* **Siege Turn:** `Telegraphed Rift (1 AP)` → `Siphon Ward (1 AP)` (or `Basic Attack (1 AP)`).
* **Reposition & Deny:** `Move (1 AP)` → `Telegraphed Rift (1 AP)`.
* **Anchor Turn:** `Siphon Ward (1 AP)` → `Basic Attack (1 AP)`.
* **Counterplay:** Check the Trails AT-Bar to see which Radiant units act before the `AT + 40` detonation and move them out of the magenta 3×3 zone; use Stormcaller's `Shocked` + Ranger's `Radiant Execution` to punch through its 2 Armor.

---

## 4. Emergent Squad Coordination (No AI Director Needed)

Because the three archetypes share status awareness and target weights, they naturally combo on the Trails AT-Bar without a central coordinator:

1. **Mark → Dive / Snipe:** Aether-Fusilier applies `Arcane Mark` (`+15%` Hit) → Striker-Shell and Archon-Vessel automatically gain `+20` target priority on that unit.
2. **Suppress → Rift Trap:** Aether-Fusilier locks a Radiant unit with `Suppressive Beam` → Archon-Vessel drops `Telegraphed Rift` on that unit's tile. The player must either eat the Fusilier's reaction shot to escape the Rift or break the Fusilier's suppression with another squad member before the Rift's AT-Bar tick hits `0`.
3. **Shielded Rusher:** Striker-Shell dives deep and takes chip damage → Archon-Vessel's `< 60% HP` check triggers `Siphon Ward` (`+3 Shield`), forcing the player to spend extra AP finishing it off.

---

## 5. Edge Cases & Anti-Softlock Guardrails

* **Pinned Enemies:** If an enemy has `StatusType.PINNED`, `unit.getEffectiveMoveRange()` automatically reduces its move range by 2, and the AI skips `Overwatch` checks.
* **No Valid Path / Blocked Choke:** If `getMovePath()` returns empty for all targets (e.g., `Ferric Bulwark` temporarily seals a 1-tile corridor), the AI falls back to `Basic Attack` if in range, `Overwatch` (1 AP), or `Wait` (`+12` AT delay) so the turn loop never hangs.
* **Rift Self-Preservation:** Before casting `Telegraphed Rift`, the Archon-Vessel deducts `-50` from any 3×3 candidate center that would overlap an allied Magitech-AI unit.
* **Action Loop Safety:** `CombatManager._runEnemyTurn()` must break out of its `while (unit.ap > 0)` loop if `enemyAI.chooseAction()` returns `{ type: 'wait' }`, guaranteeing an enemy can never infinite-loop on 1 remaining AP.