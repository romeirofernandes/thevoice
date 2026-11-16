# generated artwork

Both assets were generated with the built-in image_gen tool for this project. Original PNGs remain in the project. The art is inspired by public-domain Renaissance work, not a claim that these are photographs of an original fresco.

## creation.png

Prompt: wide 16:9 fine-art digital print for The Voice. Two enormous anatomically convincing Renaissance sculptural hands reaching toward each other, fingertips almost touching at center, left hand entering from lower left and right hand entering from upper right. Classical engraving with extremely fine stippling, ordered black-and-white dither pixels, and occasional ASCII-like tiny marks in shadows. Ivory chalk marble flesh against near-black charcoal paper. A restrained burnt orange point in the fingertip gap. Hands in the middle 55%, clean upper and lower negative space for typography. No text, UI, border, or watermark.

## speech.png

Prompt: wide 16:9 experimental software-site background. Monumental fine-stippled classical marble head in right-facing profile, mouth slightly open, right half of frame, dissolving horizontally into ordered dithering pixels and ASCII-like specks toward the left. Warm ivory and black engraving with defined anatomy. Charcoal background, burnt orange light at the mouth and thin organic waveform extending across the empty left half. Museum lithography meets early computer graphics. No text, logos, border, or watermark.

## replacement connection illustration

Generated with the built-in image tool: a crisp ivory ceramic soundwave becomes an upright cursor, with restrained orange signal rings on charcoal. No portrait, grain, stippling, or ASCII texture. Runtime JPEG preserves the high-resolution original PNG in assets/generated/connection.png.

## transparent feature illustrations

Generated separately with transparent_background=true using the built-in image tool. Three matching, sharp ivory/graphite/orange ceramic objects: server stack and cloud (infrastructure.png), magnifying glass and connected interface tiles (discovery.png), shield and approval cards (approval.png). All retain real PNG alpha. No grain, dither, text, or background plane was requested. Displayed below their native 1280×1280 resolution.

## warm light hero and intent transition

Generated with the built-in image-generation tool, then encoded as high-quality JPEG derivatives without changing dimensions.

- `apps/web/public/art/creation-light.jpg`: wide 16:9 Creation of Adam inspired engraved hands, warm ivory #eeece4 paper, charcoal/graphite stipple and refined dithering, tiny burnt-orange spark, generous upper negative space, no lettering and explicitly no blue/cyan/cool gray.
- `apps/web/public/art/intent-signal.jpg`: wide Renaissance engraved hand releasing an orange point into charcoal particles, dither squares and fine soundwave lines, warm ivory paper, clean sparse editorial composition, no lettering or blue. Used as the second texture of the new scroll-dissolve chapter.

The dark hero retains the original artwork. Light mode now uses its own illustration rather than a CSS-inverted dark image.

## composition-preserving hero and speaking portrait

Generated with the built-in image tool for this revision and saved as high-quality JPEG derivatives:

- `apps/web/public/art/creation-light-aligned.jpg`: edit target was the original `creation.jpg`, with instructions to retain hand geometry, fingertip coordinates, scale, engraving and framing exactly, changing only the black/ivory palette to warm paper/graphite and retaining the orange glow. The original dark hero is unchanged.
- `apps/web/public/art/speech-clean-dark.jpg`: new 16:9 classical marble speaking face in right profile on the right half, crisp ordered dithering dissolving the left edge, one restrained orange soundwave, calm charcoal negative space on the left, no text or logos. This returns to the original speaking-portrait concept with cleaner detail.
- `apps/web/public/art/speech-clean-light.jpg`: palette edit of the new dark portrait, retaining its composition and soundwave positions while changing to warm ivory paper and graphite ink, with no blue/cyan.

One sticky canvas now holds the hero and portrait backgrounds. The dissolve is driven by page scroll from y=0, without restarting at the section boundary. The next section explains the speech-accessibility motivation. Reduced-motion mode shows the two matched still images instead of pinning or dissolving them.


## readable, centred hero pair

Generated with the built-in image tool and encoded as JPEG at quality 94, retaining the generated 1672 × 941 dimensions.

- `apps/web/public/art/hero-readable-dark.jpg`: referenced the original dark hero. Prompt: redesign the engraved Creation of Adam hands for readable website typography, leave the upper 38% quiet near-black, place the fingertip glow at the exact centre, keep hands below the headline, preserve sharp Renaissance engraving and restrained dithering, warm charcoal and ivory with one orange glow, no text or blue.
- `apps/web/public/art/hero-readable-light.jpg`: edit of that new dark image. Prompt: preserve the exact hands, gap, framing and empty upper area, change only the palette to warm ivory paper and graphite ink, retain the orange glow, no blue or lettering.

The shader aligns each image's measured glow to viewport centre, which is also the dissolve origin. Its sparkle rim is orange and remains completely absent at scroll zero. Both themes use warm charcoal tokens derived from the original dark artwork. The speaking portrait assets remain unchanged.

Validation: typecheck, all 32 unit tests, production build, and 56 browser checks passed across Chromium, Firefox and WebKit (four unsupported microphone fixtures skipped). Inspected desktop light/dark hero, scrolled glass navigation, the separate browser-preview section, and a 390px mobile hero. The headline stays above the hands and the portrait CTA sits directly below its copy.
