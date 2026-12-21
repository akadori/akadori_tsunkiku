/// <reference lib="webworker" />
import { load } from 'chibi-runtime/tts';
let speaker: ReturnType<typeof load> | undefined;
self.onmessage = async ({ data }: MessageEvent<{ id: number; text: string; voice: string; speed: number }>) => {
  try {
    if (!speaker) {
      self.postMessage({ id: data.id, type: 'loading' });
      speaker = load('chibi-tts');
    }
    const model = await speaker;
    const result = model.speak(data.text, { voice: data.voice, speed: data.speed });
    self.postMessage({ id: data.id, type: 'audio', audio: result.audio, sampleRate: result.sampleRate }, { transfer: [result.audio.buffer] });
  } catch (error) {
    if (error instanceof Error && error.message === 'chibi-tts reads Japanese sentences only.') {
      self.postMessage({ id: data.id, type: 'skip' });
      return;
    }
    speaker = undefined;
    self.postMessage({ id: data.id, type: 'error', error: error instanceof Error ? error.message : String(error) });
  }
};
