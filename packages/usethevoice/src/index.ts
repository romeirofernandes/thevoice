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
  type HandsFreeControls,
} from "./react/hook.js";
export type { HandsFreeOptions, HandsFreeState } from "./react/handsfree.js";
export { Voice, Wave, type VoiceProps } from "./react/widget.js";
export { mountVoice, defineVoice } from "./react/mount.js";
