type Status = 'idle' | 'loading' | 'generating' | 'playing';
type AudioResult = { audio: Float32Array; sampleRate: number } | { error: Error } | 'skip' | null;

export class ReaderAudio {
  private worker?: Worker;
  private context?: AudioContext;
  private source?: AudioBufferSourceNode;
  private generation = 0;
  private request = 0;
  private cancellations = new Set<() => void>();
  constructor(private status: (status: Status) => void) {}

  stop() {
    this.generation++;
    for (const cancel of this.cancellations) cancel();
    this.cancellations.clear();
    if (this.source) {
      this.source.onended = null;
      try { this.source.stop(); } catch { /* already ended */ }
    }
    this.source = undefined;
    // Also interrupt downloads or synchronous synthesis running inside WASM.
    this.worker?.terminate();
    this.worker = undefined;
    this.status('idle');
  }

  private synthesize(text: string, voice: string, speed: number, generation: number): Promise<AudioResult> {
    const id = ++this.request;
    return new Promise(resolve => {
      const cancel = () => finish(null);
      const finish = (result: AudioResult) => { this.cancellations.delete(cancel); resolve(result); };
      this.cancellations.add(cancel);
      this.worker!.onerror = () => finish({ error: new Error('音声エンジンを起動できません。WebAssembly SIMD対応ブラウザでお試しください。') });
      this.worker!.onmessage = ({ data }) => {
        if (data.id !== id || generation !== this.generation) return;
        if (data.type === 'loading' && !this.source) this.status('loading');
        if (data.type === 'error') finish({ error: new Error(data.error) });
        if (data.type === 'skip') finish('skip');
        if (data.type === 'audio') finish(data);
      };
      this.worker!.postMessage({ id, text, voice, speed });
    });
  }

  async play(texts: string[], voice: string, speed: number, onItem?: (index: number) => void) {
    this.stop();
    const generation = this.generation;
    // A whole article stays one list item. Split only the bounded synthesis jobs.
    const jobs = texts.flatMap((text, item) =>
      (text.match(/[^。！？!?\n]{1,160}[。！？!?]*/gu) || [])
        .filter(chunk => chunk.trim())
        .map(text => ({ text, item })),
    );
    if (!jobs.length) return;
    try {
      this.context ??= new AudioContext();
      await this.context.resume();
      if (generation !== this.generation) return;
      this.worker = new Worker(new URL('./tts.worker.ts', import.meta.url), { type: 'module' });
      this.status('generating');
      let pending = this.synthesize(jobs[0].text, voice, speed, generation);
      for (let i = 0; i < jobs.length; i++) {
        if (generation !== this.generation) return;
        const result = await pending;
        if (!result || generation !== this.generation) return;
        if (typeof result === 'object' && 'error' in result) throw result.error;
        if (result === 'skip') {
          if (i + 1 < jobs.length) pending = this.synthesize(jobs[i + 1].text, voice, speed, generation);
          continue;
        }
        onItem?.(jobs[i].item);
        const buffer = this.context.createBuffer(1, result.audio.length, result.sampleRate);
        buffer.copyToChannel(new Float32Array(result.audio), 0);
        const source = this.context.createBufferSource();
        this.source = source;
        source.buffer = buffer;
        source.connect(this.context.destination);
        this.status('playing');
        const ended = new Promise<void>(resolve => {
          const cancel = () => resolve();
          this.cancellations.add(cancel);
          source.onended = () => {
            this.cancellations.delete(cancel);
            if (this.source === source) this.source = undefined;
            resolve();
          };
          source.start();
        });
        // Synthesize only one job ahead while the current audio plays.
        if (i + 1 < jobs.length) pending = this.synthesize(jobs[i + 1].text, voice, speed, generation);
        await ended;
        if (generation === this.generation && i + 1 < jobs.length) this.status('generating');
      }
    } finally {
      if (generation === this.generation) {
        this.cancellations.clear();
        this.source = undefined;
        this.worker?.terminate();
        this.worker = undefined;
        this.status('idle');
      }
    }
  }
}
