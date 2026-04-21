import { openDeepgram, type Transcript, type DeepgramClient } from "./deepgramClient";
import { isQuestionForUser } from "./classifier";
import { answerForActiveProfile } from "./answerOrchestrator";
import type { AnswerEvent } from "./answerPipeline";

type Listener<T> = (payload: T) => void;

export class Orchestrator {
  private dg: DeepgramClient | null = null;
  private lastAutoAnswerAt = 0;
  private readonly transcriptLog: Array<{ speaker: "other" | "me"; text: string }> = [];
  private readonly answerListeners: Listener<AnswerEvent>[] = [];
  private readonly transcriptListeners: Listener<Transcript>[] = [];
  private readonly pending: Promise<unknown>[] = [];
  private readonly RATE_LIMIT_MS = 8_000;

  async startCall(_platform: string): Promise<void> {
    this.transcriptLog.length = 0;
    this.lastAutoAnswerAt = 0;
    this.dg = await openDeepgram({ onTranscript: (t) => this.handleTranscript(t) });
  }

  endCall(): void {
    this.dg?.close();
    this.dg = null;
  }

  handleTranscript(t: Transcript): void {
    this.transcriptListeners.forEach((l) => l(t));
    if (t.isFinal) this.transcriptLog.push({ speaker: t.speaker, text: t.text });
    if (!t.isFinal || t.speaker !== "other") return;

    const words = t.text.trim().split(/\s+/).filter(Boolean);
    if (words.length < 5) return;
    if (Date.now() - this.lastAutoAnswerAt < this.RATE_LIMIT_MS) return;

    const job = (async () => {
      const yes = await isQuestionForUser(t.text);
      if (!yes) return;
      if (Date.now() - this.lastAutoAnswerAt < this.RATE_LIMIT_MS) return;
      this.lastAutoAnswerAt = Date.now();
      await this.runAnswer(t.text);
    })();
    this.pending.push(job);
  }

  handleHotkey(): void {
    const lastOther = [...this.transcriptLog].reverse().find((l) => l.speaker === "other");
    const question = lastOther?.text ?? "(no recent audio)";
    this.lastAutoAnswerAt = Date.now();
    this.pending.push(this.runAnswer(question));
  }

  on(event: "answer", cb: Listener<AnswerEvent>): void;
  on(event: "transcript", cb: Listener<Transcript>): void;
  on(event: "answer" | "transcript", cb: any): void {
    if (event === "answer") this.answerListeners.push(cb);
    else this.transcriptListeners.push(cb);
  }

  async flush(): Promise<void> {
    const copy = [...this.pending];
    this.pending.length = 0;
    await Promise.allSettled(copy);
  }

  private async runAnswer(question: string): Promise<void> {
    const recent = this.transcriptLog.slice(-20).map((l) => `[${l.speaker}] ${l.text}`).join("\n");
    try {
      for await (const ev of answerForActiveProfile({ recentTranscript: recent, question })) {
        this.answerListeners.forEach((l) => l(ev));
      }
    } catch (e) {
      this.answerListeners.forEach((l) => l({ type: "error", message: (e as Error).message }));
    }
  }

  pushPcm(buf: ArrayBuffer): void { this.dg?.sendPcm(buf); }
}
