export const RELAY_RADIUS = 4.5;
export const REPAIR_SECONDS = 4;

export function createMission(mode = 'endless') {
  return { repaired: 0, charge: 0, phase: mode === 'campaign' ? 'repair' : 'endless' };
}

export function advanceMission(state, position, deltaSeconds, bossDefeated = false) {
  if (state.phase === 'won') return state;
  if (state.phase === 'boss') return bossDefeated ? { ...state, phase: 'won' } : state;
  const target = state.relayTargets?.[state.repaired];
  const close = target && Math.hypot(target.x - position.x, target.y - position.y) <= RELAY_RADIUS;
  const charge = close ? state.charge + Math.max(0, deltaSeconds) : 0;
  if (charge < REPAIR_SECONDS) return { ...state, charge };
  const repaired = state.repaired + 1;
  return { repaired, charge: 0, phase: repaired === 3 ? 'boss' : 'repair' };
}
