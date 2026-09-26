import * as THREE from "three";

/**
 * Hand-rolled stand-in for drei's `<Stars radius depth count factor
 * saturation fade speed />` (TASK-031a) — no vanilla drop-in exists, so this
 * approximates it with a `THREE.Points` shell of randomly distributed
 * points between `radius` and `radius + depth`. Decorative only; not
 * covered by any coordinate-math fixture.
 */
export function createStarfield({ radius = 120, depth = 60, count = 3500 } = {}) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = radius + Math.random() * depth;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: "#ffffff",
    size: 0.7,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.8,
  });
  return new THREE.Points(geometry, material);
}
