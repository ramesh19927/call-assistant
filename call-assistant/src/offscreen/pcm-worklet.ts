// AudioWorklet — runs in a dedicated audio thread; no module imports allowed.
// Two mono 48kHz Float32 inputs -> interleaved 16kHz Int16 PCM posted via port.

class PcmEncoder extends AudioWorkletProcessor {
  process(inputs: Float32Array[][]): boolean {
    const tab = inputs[0]?.[0];
    const mic = inputs[1]?.[0];
    if (!tab || !mic) return true;
    const downTab = this._down(tab);
    const downMic = this._down(mic);
    const n = Math.min(downTab.length, downMic.length);
    const out = new Int16Array(n * 2);
    for (let i = 0; i < n; i++) {
      out[2 * i] = this._f2i(downTab[i]!);
      out[2 * i + 1] = this._f2i(downMic[i]!);
    }
    this.port.postMessage(out.buffer, [out.buffer]);
    return true;
  }
  _down(x: Float32Array): Float32Array {
    const out = new Float32Array(Math.floor(x.length / 3));
    for (let i = 0, j = 0; j < out.length; i += 3, j++) out[j] = x[i]!;
    return out;
  }
  _f2i(v: number): number {
    if (v > 1) v = 1;
    if (v < -1) v = -1;
    return v < 0 ? Math.round(v * 32768) : Math.round(v * 32767);
  }
}

registerProcessor("pcm-encoder", PcmEncoder);
