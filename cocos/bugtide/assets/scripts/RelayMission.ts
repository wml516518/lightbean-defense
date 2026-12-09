export const RELAY_CHARGE_SECONDS = 4;

export interface RelayMissionState {
  repaired: number;
  charge: number;
}

export function chargeRelay(state: RelayMissionState, nearby: boolean, delta: number): void {
  if (!nearby || state.repaired >= 3) return;
  state.charge += delta;
  if (state.charge >= RELAY_CHARGE_SECONDS) {
    state.repaired += 1;
    state.charge = 0;
  }
}

export function missionEnemySpeed(repaired: number): number {
  return 1 + Math.min(2, repaired) * 0.08;
}
