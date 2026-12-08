export function updateBeetleGait(userData, x, z, delta) {
  const last = userData.gaitPosition;
  const travel = last ? Math.hypot(x - last.x, z - last.z) : 0;
  userData.gaitPosition = { x, z };
  const active = travel > 0.0002 && delta > 0;
  const drive = Math.min(1, Math.max(0, (travel - 0.0002) / Math.max(delta, 0.0001) / 3));
  userData.gaitDrive = active ? drive : (userData.gaitDrive ?? 0) * Math.exp(-Math.max(0, delta) * 10);
  userData.gaitPhase = (userData.gaitPhase ?? 0) + Math.min(2, travel) * Math.PI * 2 / (userData.gaitStrideLength ?? 1.35);
  if (!active && userData.gaitDrive < 0.01) {
    for (const morph of userData.armorMorphs ?? []) {
      morph.weights.fill(0);
    }
    return;
  }

  const root = userData.gaitPhase % (Math.PI * 2);
  const stride = Math.sin(root) * 0.85 * userData.gaitDrive;
  const alternate = [0, 1].map(first => {
    const angle = root + first * Math.PI;
    return Math.sin(angle) > 0 ? Math.min(1, Math.sin(angle) * 2) : 0;
  });
  for (const morph of userData.armorMorphs ?? []) {
    const [forward, back, liftA, liftB] = morph.indices;
    morph.weights[forward] = Math.max(0, stride);
    morph.weights[back] = Math.max(0, -stride);
    morph.weights[liftA] = alternate[0] * userData.gaitDrive;
    morph.weights[liftB] = alternate[1] * userData.gaitDrive;
  }
}
