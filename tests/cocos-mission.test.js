import assert from 'node:assert/strict';
import test from 'node:test';
import { chargeRelay, missionEnemySpeed, RELAY_CHARGE_SECONDS } from '../cocos/bugtide/assets/scripts/RelayMission.ts';

test('standing beside the active relay charges it, leaving pauses the charge', () => {
  const mission = { repaired: 0, charge: 1.5 };
  chargeRelay(mission, true, RELAY_CHARGE_SECONDS - mission.charge);
  assert.equal(mission.repaired, 1);
  chargeRelay(mission, true, 1.5);
  chargeRelay(mission, false, RELAY_CHARGE_SECONDS);
  assert.equal(mission.repaired, 1);
  assert.equal(mission.charge, 1.5);
});

test('each repaired relay makes the growing swarm more urgent', () => {
  assert.equal(missionEnemySpeed(0), 1);
  assert.ok(missionEnemySpeed(2) > missionEnemySpeed(0));
  assert.equal(missionEnemySpeed(3), missionEnemySpeed(2));
});
