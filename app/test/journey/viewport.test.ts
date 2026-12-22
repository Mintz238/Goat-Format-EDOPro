import test from 'node:test';
import assert from 'node:assert/strict';
import { closestPreset } from '../../src/utils/viewportScale.ts';

test('any screen gets the canvas with the smallest black bars', () => {
  const id = (w: number, h: number) => closestPreset(w, h).id;
  assert.equal(id(1024, 768), '4:3');
  assert.equal(id(1200, 1000), '4:3');
  assert.equal(id(1920, 1080), '16:9');
  assert.equal(id(1280, 800), '16:9');
  assert.equal(id(2340, 1080), '19.5:9');
  assert.equal(id(2400, 1080), '20:9');
  assert.equal(id(2560, 1080), '21:9');
  assert.equal(id(3840, 1080), '21:9');
});
