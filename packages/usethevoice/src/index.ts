export * from "./core/index.js";
export { browserHost, type BrowserHostOptions } from "./react/host.js";
export { voiceClient, type VoiceClient } from "./react/client.js";
export {
  VoiceProvider,
  useVoice,
  useVoiceAgent,
  useTalkKey,
  type VoiceConfig,
  type VoiceControls,
} from "./react/hook.js";
export { Voice, Wave, type VoiceProps } from "./react/widget.js";
export { mountVoice, defineVoice } from "./react/mount.js";
