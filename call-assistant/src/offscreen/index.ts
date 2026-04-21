let ctx: AudioContext | null = null;
let tabStream: MediaStream | null = null;
let micStream: MediaStream | null = null;
let sinkAudio: HTMLAudioElement | null = null;

chrome.runtime.onMessage.addListener((msg, _s, reply) => {
  (async () => {
    if (msg?.type !== "offscreen-cmd") return;
    try {
      if (msg.cmd === "start") { await start(msg.streamId); reply({ ok: true }); }
      else if (msg.cmd === "stop") { stop(); reply({ ok: true }); }
    } catch (e) { reply({ ok: false, error: (e as Error).message }); }
  })();
  return true;
});

async function start(streamId: string) {
  tabStream = await (navigator.mediaDevices as any).getUserMedia({
    audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } },
  });
  micStream = await navigator.mediaDevices.getUserMedia({ audio: true });

  // Re-route tab audio to speakers so the user still hears the call.
  sinkAudio = new Audio();
  sinkAudio.srcObject = tabStream;
  void sinkAudio.play();

  ctx = new AudioContext({ sampleRate: 48000 });
  await ctx.audioWorklet.addModule(chrome.runtime.getURL("src/offscreen/pcm-worklet.ts"));

  const tabSrc = ctx.createMediaStreamSource(tabStream);
  const micSrc = ctx.createMediaStreamSource(micStream);
  const node = new AudioWorkletNode(ctx, "pcm-encoder", { numberOfInputs: 2 });
  tabSrc.connect(node, 0, 0);
  micSrc.connect(node, 0, 1);

  node.port.onmessage = (ev) => {
    chrome.runtime.sendMessage({ type: "offscreen-pcm", buffer: ev.data });
  };
}

function stop() {
  tabStream?.getTracks().forEach((t) => t.stop());
  micStream?.getTracks().forEach((t) => t.stop());
  if (sinkAudio) { sinkAudio.pause(); sinkAudio.srcObject = null; sinkAudio = null; }
  ctx?.close();
  tabStream = micStream = ctx = null;
}
