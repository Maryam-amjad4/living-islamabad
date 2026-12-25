import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { aimSun } from '../web/src/engine/sun.ts';

describe('the shadow camera', () => {
  const low = new THREE.Vector3(0.7, 0.25, 0.67).normalize(), sees = (aim: number, ground: number) => {
    const c = new THREE.OrthographicCamera(); aimSun(c, low, 100, aim, -300, 420);
    return [[0, 0], [300, 0], [0, 300], [-200, -200]].every(([x, z]) => { const p = new THREE.Vector3(100 + x, ground, -300 + z).project(c); return Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 1; });
  };
  it('covers the ground in view, by the sea and on a plateau', () => { expect([sees(3, 3), sees(520, 520)]).toEqual([true, true]); });
  it('would miss a plateau if it were aimed at sea level', () => { expect(sees(0, 520)).toBe(false); });
});
