# third-party notices

## beUI

Magnetic button and supporting motion components are copied from the free beUI registry, MIT licensed, copyright (c) 2026 Saurabh Chauhan. The full notice is retained at docs/references/beui/LICENSE. Source: https://beui.dev/r/button-magnetic.json.

## VengeanceUI

The scroll dissolve component was installed using the requested shadcn registry command from https://raw.githubusercontent.com/Ashutoshx7/VengeanceUI/main/public/r/scroll-dissolve-reveal.json. Upstream project: https://github.com/Ashutoshx7/VengeanceUI. Retain its license alongside substantial copied source.

## Unified

Theme-transition behavior is adapted from the user's Unified project: https://github.com/romeirofernandes/unified. The textarea, inset microphone control, and live audio/ui waveform are also adapted from Unified’s VoiceFormBuilder and SpeakingWaveform components. The waveform uses the installed MIT-licensed @audio-ui/react package and the existing microphone meter. Reference source is retained under docs/references. The Voice adds a stepped wipe and keeps reduced-motion and capability fallbacks.

## fonts and icons

Bricolage Grotesque, Instrument Serif, and DM Mono are distributed through Google Fonts under the SIL Open Font License. Font license files are retained alongside the local font assets. Hugeicons uses its free Stroke Rounded package; see the installed package's license for its applicable terms.

## generated artwork

The creation and speech artwork was generated using the built-in image-generation tool for this project, inspired by Renaissance engraving, ordered dithering, ASCII textures, and Michelangelo's public-domain Creation of Adam. Prompts and generation provenance are recorded in docs/references/artwork.md. Optimized derivatives retain the original composition.

## local wake recognition

The opt-in wake integration loads Transformers.js from jsDelivr and Whisper Tiny English weights from Hugging Face. Review the licenses and deployment terms for those separately hosted dependencies when distributing or mirroring them. Microphone audio is processed in the browser worker in this mode.


## React Bits Glide Select

The Glide Select source comes from https://github.com/DavidHDev/react-bits/tree/main/src/ts-default/Micro/GlideSelect and is used in the website only. Its MIT + Commons Clause license is retained at docs/references/react-bits/LICENSE.

## Lenis and Prism

Lenis supplies smooth scrolling, and Prism supplies documentation syntax highlighting. Their licenses remain with their installed packages.

The animated checkbox and collapsible controls also come from beUI's checkbox and collapsible registries (https://beui.dev/r/checkbox.json and https://beui.dev/r/collapsible.json). They retain the beUI MIT notice above; the icon and localization hooks are adapted to this application's existing dependencies.
