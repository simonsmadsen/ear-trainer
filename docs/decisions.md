# Decisions

How the open decisions from [`IMPLEMENTATION_BRIEF.md`](../IMPLEMENTATION_BRIEF.md) §16 and
[`product-plan.md`](product-plan.md) were resolved for the first implementation. Where the brief
recommended a default, the default was taken; the exceptions are marked.

| Decision | Resolution | Why |
| --- | --- | --- |
| Chord beginner progression | **Both.** `chord-colour` teaches major/minor against a supplied root; `chord-naming` adds root identification as the later, harder lesson. | Keeps transferable quality recognition separate from note naming, as the brief suggested, without dropping the chord-naming mode from the acceptance criteria. |
| Immediate submit vs. Check | **Immediate** for single-choice answers; **two-step selection plus Check** for chord naming. | One tap is the fastest loop for a single choice; a chord answer has two parts and needs a confirm step. |
| Accidental spelling | **Sharps canonical, flats as a smaller alias** (C♯ with D♭ underneath). | Recommended default; one consistent spelling avoids teaching enharmonic theory before it is useful. |
| Score reset on mode/difficulty change | **Resets immediately, with the effect stated next to the control.** | Recommended MVP behaviour. A confirmation dialog for a ten-question practice round is more friction than the loss is worth. |
| Timbre and durations | Neutral, piano-like and guitar-like presets; 0.9 s notes, 1.2 s chords, 10 ms attack, 180 ms release. | Brief defaults. Cross-browser listening tests are still outstanding — see release notes. |
| Reference-tone relative-pitch exercise in release one | **Yes.** The guided path opens with same/different, direction, pitch matching and intervals; chord quality is heard against its root. | Otherwise the first release would promise relative pitch and deliver note naming. |
| Mastery thresholds and spacing | Named configuration in `MASTERY_CONFIG`: 8-attempt recent window, 4 attempts for a first star, 60/80/92 % accuracy for 1/2/3 stars, 8 attempts for the top star, expand the active set at 1 star on every current item, complete a lesson at 2 stars on every item, review spacing 10 min → 1 h → 8 h → 1 day → 3 days, two boxes back on an error. | Starting hypotheses, deliberately generous. They are values to tune from observation, not claims about learning. |
| Focus practice contribution to unlocks | **Full.** Focus practice updates the same mastery records as the guided path. | Practising deliberately should never count for less than practising in order. |
| Which timbres are comfortable | Piano-like is the default; all three ship. | Needs device listening tests before narrowing. |
| Register (added in 0.2.0) | Relative-pitch lessons draw their root from a per-lesson MIDI `register` range; label lessons (note names, chord naming, note check) keep a stable octave. | The brief's "one stable octave" keeps early note-*naming* focused, but applying it to intervals and chords lets a learner answer from absolute memory instead of the relationship. |
| Reverb and voicing (added in 0.2.0) | Synthesized impulse response through a `ConvolverNode`, ±3 cents partial detune, 7 ms chord spread; dry fallback when `ConvolverNode` is missing. | Biggest perceived-quality gain available without shipping audio files or touching the licensing question. |
| "Was it that note?" (added in 0.2.0) | Home note first, then a candidate; answers are Yes / Too high / Too low, missing by one or two semitones. | A three-way judgement against a supplied anchor is far easier than naming one note out of twelve, and giving the anchor keeps it relative-pitch training rather than absolute-pitch recall. |
| Kids mode (added after the first review) | A full presentation mode, not just larger text: one big Play action, picture tiles, emoji answers, short prompts, no settings or reset within reach. Emoji are `aria-hidden`; every control keeps a real text label. | Requested during implementation. Pictures must assist reading, never replace the accessible name. |

## Deliberate deviations from the brief

- **Two-step chord answers use native radio groups**, not `aria-pressed` toggle buttons. The brief
  warns against `aria-pressed` for mutually exclusive choices, and radios give arrow-key navigation
  and group semantics for free.
- **The progress bar's width comes from a `data-progress` attribute**, not an inline style, because
  the shipped Content-Security-Policy has no `unsafe-inline` for styles.
- **`note-names` and `chord-naming` are available from the start** rather than gated behind the
  guided path. They are the optional playful modes, and the acceptance criteria require both modes
  to be reachable with their difficulty control.
