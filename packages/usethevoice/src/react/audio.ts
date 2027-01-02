export interface CaptureOptions {
  onAudio: (audio: Blob) => void;
  onError: (message: string) => void;
  onStart?: () => void;
  onLevel?: (level: number) => void;
  maxMs?: number;
  /** Finish on its own after this much quiet, once something was said. */
  silenceMs?: number;
  /** While this says true, quiet doesn't end the recording. */
  patient?: () => boolean;
}
export const problem = (error: unknown) => {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "The microphone is blocked. Allow it in your browser, or type instead.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No microphone found. Type instead.";
  if (name === "NotReadableError") return "Something else is using the microphone. Type instead.";
  return "Recording isn't available here. Type instead.";
};
export class Microphone {
  private finish?: (discard: boolean) => void;
  private generation = 0;
  async start(options: CaptureOptions) {
    this.stop(true);
    const generation = ++this.generation;
    let stopped = false,
      discard = false,
      bytes = 0,
      heard = false,
      measured = false;
    let stream: MediaStream | undefined, context: AudioContext | undefined, recorder: MediaRecorder | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined,
      frame = 0;
    const cleanup = () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach(track => track.stop());
      if (context?.state !== "closed") void context?.close().catch(() => {});
    };
    const finish = (this.finish = (drop: boolean) => {
      if (stopped) return;
      stopped = true;
      discard = drop;
      // Stop the recorder before its tracks so a short recording keeps its audio.
      if (recorder?.state === "recording") recorder.stop();
      cleanup();
    });
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("unsupported");
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (stopped || generation !== this.generation) return cleanup();
      const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find(type =>
        MediaRecorder.isTypeSupported(type),
      );
      recorder = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 48_000 } : undefined);
      const chunks: Blob[] = [];
      recorder.ondataavailable = event => {
        if (event.data.size) {
          chunks.push(event.data);
          bytes += event.data.size;
          if (bytes > 1_800_000) finish(false);
        }
      };
      recorder.onerror = () => {
        finish(true);
        options.onError("Recording stopped working. Try again or type.");
      };
      recorder.onstop = () => {
        cleanup();
        if (generation !== this.generation || discard) return;
        const audio = new Blob(chunks, { type: recorder!.mimeType.split(";")[0] || "audio/webm" });
        // Without a working meter nobody knows if it was quiet, so let the transcriber decide.
        if (audio.size && (heard || !measured)) options.onAudio(audio);
        else options.onError("I didn't hear anything. Try again, or type.");
      };
      recorder.start(250);
      options.onStart?.();
      timer = setTimeout(() => finish(false), options.maxMs ?? 60_000);
      context = new AudioContext();
      // Firefox never gets going here when Bluetooth earbuds change their sample rate. The recording still works.
      await context.resume();
      if (stopped) return cleanup();
      measured = true;
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(stream).connect(analyser);
      const buffer = new Float32Array(analyser.fftSize);
      const started = performance.now();
      let last = started;
      const tick = () => {
        if (stopped) return;
        analyser.getFloatTimeDomainData(buffer);
        const volume = Math.sqrt(buffer.reduce((sum, sample) => sum + sample * sample, 0) / buffer.length);
        options.onLevel?.(Math.min(1, volume * 9));
        const now = performance.now();
        // The first moment can be the page's own sounds, or the key being pressed.
        if (volume > 0.014 && now - started > 250) {
          heard = true;
          last = now;
        } else if (options.patient?.()) last = now;
        if (now - last > (heard ? (options.silenceMs ?? 2500) : 8000)) return finish(false);
        frame = requestAnimationFrame(tick);
      };
      tick();
    } catch (error) {
      finish(true);
      if (generation === this.generation) options.onError(problem(error));
    }
  }
  stop(discard = false) {
    this.finish?.(discard);
    if (discard) this.generation++;
  }
}
