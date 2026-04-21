export function floatToLinear16(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    let v = input[i]!;
    if (v > 1) v = 1;
    if (v < -1) v = -1;
    out[i] = v < 0 ? Math.round(v * 32768) : Math.floor(v * 32767);
  }
  return out;
}

export function interleaveStereo(left: Int16Array, right: Int16Array): Int16Array {
  const n = Math.min(left.length, right.length);
  const out = new Int16Array(n * 2);
  for (let i = 0; i < n; i++) {
    out[2 * i] = left[i]!;
    out[2 * i + 1] = right[i]!;
  }
  return out;
}

export function downsample48to16(input: Float32Array): Float32Array {
  const out = new Float32Array(Math.floor(input.length / 3));
  for (let i = 0, j = 0; j < out.length; i += 3, j++) out[j] = input[i]!;
  return out;
}
