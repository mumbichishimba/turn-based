import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { SKILLS } from '../src/data/skills.js';
import { BASIC_ATTACKS } from '../src/data/basicAttacks.js';
import { UNIT_BLUEPRINTS, DUMMY_BLUEPRINTS, Faction } from '../src/data/units.js';
import { getHudIcon, getSkillIcon, getUnitPortraitSvg, getLogIcon } from '../src/ui/hudIcons.js';
import { GridManager } from '../src/battle/gridManager.js';
import { CombatManager } from '../src/battle/combatManager.js';
import { EnemyAI } from '../src/battle/enemyAI.js';

test('HUD icons and unit portraits cover every weapon, skill, archetype, and log tone', () => {
  for (const atk of Object.values(BASIC_ATTACKS)) {
    const icon = getSkillIcon(atk);
    assert.ok(icon.svg.includes('<svg'), `Missing SVG for basic attack ${atk.id}`);
    assert.ok(icon.tone.startsWith('tone-'), `Missing tone for basic attack ${atk.id}`);
  }

  for (const sk of Object.values(SKILLS)) {
    const icon = getSkillIcon(sk);
    assert.ok(icon.svg.includes('<svg'), `Missing SVG for skill ${sk.id}`);
    assert.ok(icon.tone.startsWith('tone-'), `Missing tone for skill ${sk.id}`);
  }

  for (const bp of [...Object.values(UNIT_BLUEPRINTS), ...Object.values(DUMMY_BLUEPRINTS)]) {
    const svg = getUnitPortraitSvg(bp.archetype, bp.faction);
    assert.ok(svg.includes('<svg'), `Missing portrait SVG for archetype ${bp.archetype}`);
  }
  assert.ok(getUnitPortraitSvg('rift', Faction.MAGITECH_AI).includes('<svg'));

  for (const tone of ['player', 'enemy', 'crit', 'miss', 'kill', 'rift', 'system']) {
    assert.ok(getLogIcon(tone).includes('<svg'), `Missing log icon for tone ${tone}`);
  }
  assert.ok(getHudIcon('move').includes('<svg'));
});

test('CombatManager.getTurnOrderPreview and previewATOrderWithDelay include HP, shield, elevation, and isDummy metadata', () => {
  const scene = new THREE.Scene();
  const grid = new GridManager(scene, 2);
  const cm = new CombatManager(grid, new EnemyAI(), scene, () => {});
  cm.startDamageLab('knight');

  const preview = cm.getTurnOrderPreview(10);
  assert.ok(preview.length >= 2);
  const playerSlot = preview.find((e) => e.faction === Faction.RADIANT);
  assert.ok(playerSlot, 'Player slot should appear in turn order preview');
  assert.equal(typeof playerSlot.hp, 'number');
  assert.equal(typeof playerSlot.maxHp, 'number');
  assert.equal(typeof playerSlot.shield, 'number');
  assert.equal(typeof playerSlot.elevation, 'number');
  assert.equal(playerSlot.isDummy, false);

  const dummySlot = preview.find((e) => e.isDummy);
  assert.ok(dummySlot, 'Dummy slot should expose isDummy = true');

  const active = cm.activeUnit;
  const ghost = cm.previewATOrderWithDelay(active, 20, 10).find((e) => e.isGhost);
  assert.ok(ghost, 'Ghost preview entry should exist');
  assert.equal(typeof ghost.elevation, 'number');
  assert.equal(typeof ghost.hp, 'number');
});
