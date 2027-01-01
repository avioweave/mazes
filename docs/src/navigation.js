// Walls and mirror panels share the same oriented footprint in world XZ space.
export function canStandAt(point, obstacles, radius = 0.15) {
  return !obstacles.some(({ x, z, tangent, normal, halfWidth, halfThickness }) => {
    const dx = point.x - x, dz = point.z - z;
    const over = (axis, extent) => Math.max(0, Math.abs(dx * axis.x + dz * axis.z) - extent);
    return Math.hypot(over(tangent, halfWidth), over(normal, halfThickness)) < radius;
  });
}

// Sweep in short increments, sliding along a blocked edge. Wheel and keyboard
// movement must both see thin mirrors, even on a slow frame.
export function moveWalker(position, delta, obstacles) {
  const steps = Math.ceil(Math.hypot(delta.x, delta.z) / 0.06);
  const point = { x: position.x, z: position.z };
  for (let i = 0; i < steps; i++) {
    const x = point.x + delta.x / steps, z = point.z + delta.z / steps;
    if (canStandAt({ x, z }, obstacles)) {
      point.x = x;
      point.z = z;
    } else if (canStandAt({ x, z: point.z }, obstacles)) {
      point.x = x;
    } else if (canStandAt({ x: point.x, z }, obstacles)) {
      point.z = z;
    }
  }
  return point;
}
