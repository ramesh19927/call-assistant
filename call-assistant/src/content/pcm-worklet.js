class PcmContentProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this._dual = (options.processorOptions?.channels ?? 1) === 2;
  }
  process(inputs) {
    if (this._dual) {
      const tab = inputs[0]?.[0]; // channel 0 = tab = Them
      const mic = inputs[1]?.[0]; // channel 1 = mic = You
      const src = tab ?? mic;
      if (!src) return true;
      const n = Math.floor(src.length / 3);
      const out = new Int16Array(n * 2);
      for (let i = 0, j = 0; j < n; i += 3, j++) {
        const t = this._s(this._c(tab ? (tab[i] ?? 0) : 0));
        const m = this._s(this._c(mic ? (mic[i] ?? 0) : 0));
        out[j * 2]     = t;
        out[j * 2 + 1] = m;
      }
      this.port.postMessage(out.buffer, [out.buffer]);
    } else {
      const input = inputs[0]?.[0];
      if (!input) return true;
      const out = new Int16Array(Math.floor(input.length / 3));
      for (let i = 0, j = 0; j < out.length; i += 3, j++) {
        out[j] = this._s(this._c(input[i] ?? 0));
      }
      this.port.postMessage(out.buffer, [out.buffer]);
    }
    return true;
  }
  _c(v) { return Math.max(-1, Math.min(1, v)); }
  _s(v) { return v < 0 ? Math.round(v * 32768) : Math.round(v * 32767); }
}
registerProcessor("pcm-content-processor", PcmContentProcessor);
