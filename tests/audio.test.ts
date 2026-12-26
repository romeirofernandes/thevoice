// @vitest-environment jsdom
import { it, expect, vi } from "vitest";
import { MicrophoneCapture } from "../packages/react/src/audio";
it("stops a stream that resolves after the user cancels microphone permission", async () => {
  let grant!: (value: MediaStream) => void;
  const stop = vi.fn();
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: () =>
        new Promise<MediaStream>((resolve) => {
          grant = resolve;
        }),
    },
  });
  vi.stubGlobal("MediaRecorder", class {});
  const capture = new MicrophoneCapture();
  const onAudio = vi.fn(),
    onError = vi.fn();
  const starting = capture.start({ onAudio, onError });
  capture.stop(true);
  grant({ getTracks: () => [{ stop }] } as unknown as MediaStream);
  await starting;
  expect(stop).toHaveBeenCalled();
  expect(onAudio).not.toHaveBeenCalled();
  expect(onError).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});
it("local wake detection matches the phrase and releases worker and microphone resources", async () => {
  const { localWakeDetector } = await import("../packages/react/src/audio");
  const trackStop = vi.fn(),
    terminate = vi.fn(),
    close = vi.fn(async () => {});
  let worker: any, node: any;
  class MockWorker {
    onmessage: any;
    onerror: any;
    constructor() {
      worker = this;
    }
    postMessage(message: any) {
      if (message.type === "load")
        queueMicrotask(() => this.onmessage({ data: { type: "ready" } }));
    }
    terminate = terminate;
  }
  class MockNode {
    port = { onmessage: undefined as any };
    constructor() {
      node = this;
    }
    connect() {
      return this;
    }
    disconnect = vi.fn();
  }
  class MockContext {
    audioWorklet = { addModule: vi.fn(async () => {}) };
    resume = vi.fn(async () => {});
    close = close;
    destination = {};
    createMediaStreamSource() {
      return { connect: vi.fn() };
    }
    createGain() {
      return { gain: { value: 1 }, connect: vi.fn() };
    }
  }
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: async () => ({ getTracks: () => [{ stop: trackStop }] }),
    },
  });
  const originalCreate = URL.createObjectURL,
    originalRevoke = URL.revokeObjectURL;
  URL.createObjectURL = vi.fn(() => "blob:test");
  URL.revokeObjectURL = vi.fn();
  vi.stubGlobal("Worker", MockWorker);
  vi.stubGlobal("AudioContext", MockContext);
  vi.stubGlobal("AudioWorkletNode", MockNode);
  try {
    const detector = localWakeDetector("hey voice");
    const wake = vi.fn(),
      error = vi.fn();
    await detector.start(wake, error);
    worker.onmessage({
      data: { type: "text", text: "background conversation" },
    });
    expect(wake).not.toHaveBeenCalled();
    worker.onmessage({ data: { type: "text", text: "Hey voice!" } });
    expect(wake).toHaveBeenCalledOnce();
    detector.stop();
    expect(terminate).toHaveBeenCalled();
    expect(trackStop).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    expect(node.disconnect).toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
  }
});

it("strips finish phrases without matching part of a word", async () => {
  const { stripFinishPhrase } = await import("../packages/react/src/audio");
  expect(stripFinishPhrase("scroll down, over.", "over")).toBe("scroll down");
  expect(stripFinishPhrase("show turnover", "over")).toBe("show turnover");
  expect(stripFinishPhrase("over", "over")).toBe("");
});

it("reports a recording that ended before any audio was captured", async () => {
  const order: string[] = [];
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: async () => ({ getTracks: () => [{ stop: () => order.push("track") }] }) },
  });
  vi.stubGlobal("MediaRecorder", class {
    static isTypeSupported = () => true;
    state = "inactive"; mimeType = "audio/webm"; onstop?: () => void;
    start() { this.state = "recording"; }
    stop() { this.state = "inactive"; order.push("recorder"); queueMicrotask(() => this.onstop?.()); }
  });
  vi.stubGlobal("AudioContext", class { resume = async () => {}; close = async () => {}; });
  try {
    const capture = new MicrophoneCapture();
    const onAudio = vi.fn(), onError = vi.fn();
    await capture.start({ onAudio, onError, onStart: () => capture.stop() });
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(onError.mock.calls[0][0]).toContain("too short");
    expect(onAudio).not.toHaveBeenCalled();
    expect(order[0]).toBe("recorder");
  } finally {
    vi.unstubAllGlobals();
  }
});
