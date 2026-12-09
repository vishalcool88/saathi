// Turns microphone audio into ~100 ms chunks of 16-bit PCM for Amazon Transcribe.
class PcmWorklet extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Int16Array(Math.round(sampleRate / 10));
    this.length = 0;
  }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (const sample of channel) {
      const clamped = Math.max(-1, Math.min(1, sample));
      this.buffer[this.length++] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
      if (this.length === this.buffer.length) {
        const chunk = this.buffer.slice().buffer;
        this.port.postMessage(chunk, [chunk]);
        this.length = 0;
      }
    }
    return true;
  }
}
registerProcessor("pcm-worklet", PcmWorklet);
