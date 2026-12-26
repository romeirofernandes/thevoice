import { errorMessage } from "@thevoice/core";
export interface CaptureOptions {
  onAudio: (audio: Blob) => void;
  onError: (message: string) => void;
  handsFree?: boolean;
  maxMs?: number;
  silenceMs?: number;
  onLevel?: (level: number) => void;
  onStart?: () => void;
}
export class MicrophoneCapture {
  private finish?: (discard: boolean) => void;
  private generation = 0;
  async start(options: CaptureOptions) {
    this.stop(true);
    const generation = ++this.generation;
    let stopped = false,
      discard = false;
    let stream: MediaStream | undefined,
      context: AudioContext | undefined,
      recorder: MediaRecorder | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined,
      frame: number | undefined;
    const cleanup = () => {
      if (timer) clearTimeout(timer);
      if (frame) cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
      void context?.close().catch(() => {});
    };
    const finish = (drop: boolean) => {
      if (stopped) return;
      stopped = true;
      discard = drop;
      // Stop the recorder before its tracks so a short recording keeps its audio.
      if (recorder?.state === "recording") recorder.stop();
      cleanup();
    };
    this.finish = finish;
    try {
      if (
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      )
        throw new Error(
          "Audio recording is not available in this browser. Type your request instead.",
        );
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      if (stopped || generation !== this.generation) {
        cleanup();
        return;
      }
      const mime = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((t) => MediaRecorder.isTypeSupported(t));
      recorder = new MediaRecorder(
        stream,
        mime ? { mimeType: mime } : undefined,
      );
      let chunks: Blob[] = [];
      let bytes = 0;
      recorder.ondataavailable = (e) => {
        if (e.data.size) {
          chunks.push(e.data);
          bytes += e.data.size;
          if (bytes > 11_000_000) {
            finish(true);
            options.onError("Recording is too large. Try a shorter request.");
          }
        }
      };
      recorder.onerror = () => {
        finish(true);
        options.onError(
          "Microphone recording failed. Try again or type your request.",
        );
      };
      recorder.onstop = () => {
        const audio = new Blob(chunks, { type: recorder!.mimeType });
        chunks = [];
        cleanup();
        if (generation !== this.generation || discard) return;
        if (audio.size) options.onAudio(audio);
        else options.onError("That was too short to hear. Try again, and hold while you speak.");
      };
      recorder.start(250);
      options.onStart?.();
      timer = setTimeout(() => finish(false), options.maxMs ?? 30000);
      context = new AudioContext();
      await context.resume();
      if (stopped || generation !== this.generation) {
        finish(true);
        cleanup();
        return;
      }
      const source = context.createMediaStreamSource(stream),
        analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const buffer = new Float32Array(analyser.fftSize);
      let speaking = false,
        lastSpeech = performance.now();
      const started = performance.now();
      const tick = () => {
        if (stopped) return;
        analyser.getFloatTimeDomainData(buffer);
        let sum = 0;
        for (const x of buffer) sum += x * x;
        const rms = Math.sqrt(sum / buffer.length);
        options.onLevel?.(Math.min(1, rms * 10));
        if (rms > 0.018) {
          speaking = true;
          lastSpeech = performance.now();
        }
        if (
          options.handsFree &&
          speaking &&
          performance.now() - lastSpeech > (options.silenceMs ?? 1100) &&
          performance.now() - started > 1200
        ) {
          finish(false);
          return;
        }
        frame = requestAnimationFrame(tick);
      };
      tick();
    } catch (error) {
      finish(true);
      if (generation === this.generation) options.onError(errorMessage(error));
    }
  }
  stop(discard = false) {
    this.finish?.(discard);
    if (discard) this.generation++;
  }
}
export async function transcribeAudio(
  endpoint: string,
  audio: Blob,
  signal: AbortSignal,
): Promise<string> {
  const form = new FormData();
  form.append("audio", audio, "speech");
  const response = await fetch(endpoint, {
    method: "POST",
    body: form,
    credentials: "same-origin",
    signal,
  });
  const body = await response.json();
  if (!response.ok)
    throw new Error(body.error || "Could not transcribe audio.");
  if (typeof body.text !== "string" || !body.text.trim())
    throw new Error("No speech detected. Try again.");
  return body.text;
}
export interface WakeDetector {
  start(onWake: () => void, onError: (message: string) => void): Promise<void>;
  stop(): void;
}
/** Opt-in local English recognizer. Downloads a model; never sends microphone audio to a server. */
export function localWakeDetector(
  phrase = "hey voice",
  model = "onnx-community/whisper-tiny.en",
): WakeDetector {
  if (!phrase.trim() || phrase.trim().length < 2)
    throw new Error("Configure a non-empty wake phrase.");
  let activeStop: (() => void) | undefined;
  return {
    async start(onWake, onError) {
      this.stop();
      let stopped = false,
        stream: MediaStream | undefined,
        context: AudioContext | undefined,
        node: AudioWorkletNode | undefined,
        worker: Worker | undefined;
      let cancelLoading: (() => void) | undefined;
      const stop = () => {
        stopped = true;
        cancelLoading?.();
        node?.disconnect();
        stream?.getTracks().forEach((t) => t.stop());
        void context?.close().catch(() => {});
        worker?.terminate();
      };
      activeStop = stop;
      try {
        const source = `let recognizer;let busy=false;self.onmessage=async(e)=>{try{if(e.data.type==='load'){const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.web.min.js');env.allowLocalModels=false;recognizer=await pipeline('automatic-speech-recognition',e.data.model,{dtype:'q8',device:'wasm'});postMessage({type:'ready'});}else if(e.data.type==='audio'&&recognizer&&!busy){busy=true;const result=await recognizer(e.data.audio);postMessage({type:'text',text:result.text});busy=false;}}catch(error){postMessage({type:'error',message:error.message});busy=false;}};`;
        const url = URL.createObjectURL(
          new Blob([source], { type: "text/javascript" }),
        );
        worker = new Worker(url, { type: "module" });
        URL.revokeObjectURL(url);
        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(
            () =>
              reject(
                new Error("Wake model loading timed out. Try hands-free mode."),
              ),
            120000,
          );
          cancelLoading = () => {
            clearTimeout(timeout);
            resolve();
          };
          worker!.onmessage = (e) => {
            if (e.data.type === "ready") {
              clearTimeout(timeout);
              resolve();
            } else if (e.data.type === "error") {
              clearTimeout(timeout);
              reject(new Error(e.data.message));
            }
          };
          worker!.onerror = () => {
            clearTimeout(timeout);
            reject(
              new Error(
                "Local wake recognition could not load. Check model downloads and your Content Security Policy.",
              ),
            );
          };
          worker!.postMessage({ type: "load", model });
        });
        cancelLoading = undefined;
        if (stopped) return;
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        context = new AudioContext({ sampleRate: 16000 });
        await context.resume();
        if (stopped) {
          stop();
          return;
        }
        const processor = `class Capture extends AudioWorkletProcessor{constructor(){super();this.buffer=new Float32Array(48000);this.offset=0;}process(inputs){const samples=inputs[0]?.[0];if(samples)for(const sample of samples){this.buffer[this.offset++]=sample;if(this.offset===this.buffer.length){this.port.postMessage(this.buffer);this.offset=0;}}return true;}}registerProcessor('voice-wake',Capture);`;
        const workletUrl = URL.createObjectURL(
          new Blob([processor], { type: "text/javascript" }),
        );
        await context.audioWorklet.addModule(workletUrl);
        URL.revokeObjectURL(workletUrl);
        if (stopped) {
          stop();
          return;
        }
        node = new AudioWorkletNode(context, "voice-wake");
        context.createMediaStreamSource(stream).connect(node);
        const mute = context.createGain();
        mute.gain.value = 0;
        node.connect(mute).connect(context.destination);
        let pending = false;
        node.port.onmessage = (e) => {
          if (!stopped && !pending) {
            pending = true;
            worker?.postMessage({ type: "audio", audio: e.data });
          }
        };
        worker.onmessage = (e) => {
          pending = false;
          if (stopped) return;
          if (e.data.type === "error") {
            stop();
            onError(
              "Local wake recognition failed. Switch to hands-free mode.",
            );
          }
          if (
            e.data.type === "text" &&
            String(e.data.text)
              .toLowerCase()
              .replace(/[^a-z ]/g, "")
              .includes(phrase.toLowerCase().replace(/[^a-z ]/g, ""))
          )
            onWake();
        };
      } catch (error) {
        if (!stopped) {
          stop();
          onError(errorMessage(error));
        }
      }
    },
    stop() {
      activeStop?.();
      activeStop = undefined;
    },
  };
}

/** Remove a finish phrase only at a word boundary at the end of a turn. */
export function stripFinishPhrase(text: string, phrase?: string): string {
  const clean = text.replace(/[.!?,]+$/g, "").trim();
  const suffix = phrase?.trim().toLowerCase();
  if (!suffix || !clean.toLowerCase().endsWith(suffix)) return text;
  const prefix = clean.slice(0, -suffix.length);
  return !prefix || /[\s,.!?]$/.test(prefix) ? prefix.trim().replace(/[,.!?]+$/g, "").trim() : text;
}
