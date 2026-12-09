// Browser-side: streams the microphone to Amazon Transcribe.
import type { LangCode } from "./languages";
import { decodeMessage, encodeAudio } from "./transcribeEvents";

export type Listener = {
  /** Stops the microphone and resolves with everything that was heard. */
  stop: () => Promise<string>;
};

export async function listen(
  lang: LangCode,
  onText: (soFar: string) => void,
  onError: (message: string) => void,
): Promise<Listener> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
  });
  const context = new AudioContext({ sampleRate: 16000 });
  const release = () => {
    stream.getTracks().forEach((t) => t.stop());
    if (context.state !== "closed") void context.close();
  };

  try {
    await context.audioWorklet.addModule("/pcm-worklet.js");
    const response = await fetch("/api/transcribe-url", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lang, sampleRate: context.sampleRate }),
    });
    const { url, error } = await response.json();
    if (!response.ok) throw new Error(error);

    const socket = new WebSocket(url);
    socket.binaryType = "arraybuffer";
    await new Promise<void>((resolve, reject) => {
      socket.onopen = () => resolve();
      socket.onerror = () => reject(new Error("Could not connect to speech recognition."));
    });

    const segments = new Map<string, string>();
    const heard = () => [...segments.values()].join(" ").trim();
    let stopping = false;
    const closed = new Promise<void>((resolve) => {
      socket.onclose = () => {
        release();
        if (!stopping) onError("Speech recognition disconnected.");
        resolve();
      };
    });
    socket.onmessage = (event) => {
      try {
        for (const s of decodeMessage(new Uint8Array(event.data))) segments.set(s.id, s.text);
        onText(heard());
      } catch (e) {
        stopping = true;
        socket.close();
        onError((e as Error).message);
      }
    };

    const node = new AudioWorkletNode(context, "pcm-worklet");
    node.port.onmessage = (event) => {
      if (!stopping && socket.readyState === WebSocket.OPEN) {
        socket.send(encodeAudio(new Uint8Array(event.data)));
      }
    };
    context.createMediaStreamSource(stream).connect(node);

    return {
      async stop() {
        stopping = true;
        stream.getTracks().forEach((t) => t.stop());
        // An empty audio event tells Transcribe to send its final words and close.
        if (socket.readyState === WebSocket.OPEN) socket.send(encodeAudio(new Uint8Array()));
        await Promise.race([closed, new Promise((r) => setTimeout(r, 4000))]);
        socket.close();
        release();
        return heard();
      },
    };
  } catch (error) {
    release();
    throw error;
  }
}
