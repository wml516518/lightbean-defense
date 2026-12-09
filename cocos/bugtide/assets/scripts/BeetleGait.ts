export interface GaitState {
  phase: number;
  drive: number;
  weights: number[];
}

export function advanceGait(state: GaitState, travel: number, delta: number, strideLength: number): void {
  const moving = travel > 0.0002 && delta > 0;
  state.drive = moving ? Math.min(1, travel / delta / 2.4) : state.drive * Math.exp(-Math.max(0, delta) * 12);
  state.phase = (state.phase + Math.min(2, travel) * Math.PI * 2 / strideLength) % (Math.PI * 2);
  if (!moving && state.drive < 0.01) {
    state.weights.fill(0);
    return;
  }
  const stride = Math.sin(state.phase);
  state.weights[0] = Math.max(0, stride) * 0.85 * state.drive;
  state.weights[1] = Math.max(0, -stride) * 0.85 * state.drive;
  state.weights[2] = Math.min(1, Math.max(0, stride * 2)) * state.drive;
  state.weights[3] = Math.min(1, Math.max(0, -stride * 2)) * state.drive;
}
