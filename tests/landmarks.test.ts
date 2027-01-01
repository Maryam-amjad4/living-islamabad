import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { U } from '../web/src/engine/env.ts';
import { finishes } from '../web/src/live/islamabad-models.ts';
import { landmarkMaterial } from '../web/src/live/landmark-material.ts';

describe('landmark surfaces', () => {
  it('share the sun, shadow and weather of the city rather than lights of their own', () => {
    const m = landmarkMaterial('#ffffff', { shine: 0.04, rough: 0.5 }, new THREE.Vector3());
    for (const k of ['uSunCol', 'uShadowMap', 'uCloud', 'uLamps', 'uWet', 'uSnow', 'uFogCol'] as const) expect(m.uniforms[k]).toBe(U[k]);
  });
  it('has a finish for every colour the sculptures are drawn in', () => {
    const src = readFileSync(new URL('../web/src/live/islamabad-models.ts', import.meta.url), 'utf8'), drawn = src.slice(src.indexOf('function mosque()'));
    const used = [...new Set(drawn.match(/#[0-9a-f]{6}/g))]; expect(used.length).toBeGreaterThan(10); expect(used.filter((c) => !finishes[c])).toEqual([]);
  });
});
