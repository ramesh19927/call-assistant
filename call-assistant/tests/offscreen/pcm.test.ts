import { test, expect } from "vitest";
import { floatToLinear16, interleaveStereo, downsample48to16 } from "~/lib/audio/pcm";

test("floatToLinear16 clips and scales", () => {
  const i = new Float32Array([0, 0.5, 1, -1, 1.2, -1.2]);
  const out = floatToLinear16(i);
  expect(out[0]).toBe(0);
  expect(out[1]).toBe(16383);
  expect(out[2]).toBe(32767);
  expect(out[3]).toBe(-32768);
  expect(out[4]).toBe(32767);
  expect(out[5]).toBe(-32768);
});

test("interleaveStereo produces LRLRLR ordering", () => {
  const l = new Int16Array([1, 3, 5]);
  const r = new Int16Array([2, 4, 6]);
  expect(Array.from(interleaveStereo(l, r))).toEqual([1, 2, 3, 4, 5, 6]);
});

test("downsample48to16 picks every 3rd sample", () => {
  const i = new Float32Array([1, 0, 0, 2, 0, 0, 3, 0, 0, 4, 0, 0]);
  const out = downsample48to16(i);
  expect(Array.from(out)).toEqual([1, 2, 3, 4]);
});
