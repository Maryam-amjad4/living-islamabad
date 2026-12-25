import type * as THREE from 'three';
/**
 * Point the shadow camera at a patch of ground R metres either way. `y` is the height of that ground: aimed at sea
 * level instead, a city on a plateau falls outside the shadow map whenever the sun is low, and nothing casts a shadow.
 */
export function aimSun(c: THREE.OrthographicCamera, sun: { x: number; y: number; z: number }, x: number, y: number, z: number, R: number) {
  const back = R * 3 + 1000; c.left = c.bottom = -R; c.right = c.top = R; c.near = 10; c.far = R * 6 + 4000;
  c.position.set(x + sun.x * back, y + sun.y * back, z + sun.z * back); c.up.set(0, 1, 0); c.lookAt(x, y, z); c.updateMatrixWorld(true); c.updateProjectionMatrix();
}
