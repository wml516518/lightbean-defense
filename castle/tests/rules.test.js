import assert from 'node:assert/strict';
import test from 'node:test';
import { LEVELS, ENEMIES, formationFor, totalLevelEnemies } from '../src/rules.js';

test('six independent levels are defined with briefings', () => {
  assert.equal(LEVELS.length, 6);
  for (const level of LEVELS) {
    assert.match(level.name, /.+/);
    assert.match(level.intro, /.+/);
    assert.equal(level.rounds.length, 2);
  }
});

test('every spawnable enemy has combat stats', () => {
  for (const level of LEVELS) for (const round of level.rounds) for (const [kind, count] of Object.entries(round)) {
    assert.equal(typeof count, 'number');
    assert.ok(ENEMIES[kind], `${kind} is missing`);
    assert.equal(typeof ENEMIES[kind].hp, 'number');
  }
});

test('formations preserve requested enemy count', () => {
  const formation = formationFor(3, 1);
  const expected = Object.values(LEVELS[3].rounds[1]).reduce((sum, count) => sum + count, 0);
  assert.equal(formation.list.length, expected);
  assert.equal(formation.level.name, LEVELS[3].name);
  assert.equal(totalLevelEnemies(5), Object.values(LEVELS[5].rounds[0]).reduce((a, b) => a + b, 0) + Object.values(LEVELS[5].rounds[1]).reduce((a, b) => a + b, 0));
});
