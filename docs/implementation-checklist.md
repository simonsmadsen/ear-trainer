# Implementation Checklist

## Phase 0 — Planning

- [x] Define product idea and intended experience.
- [x] Define relative-pitch learning goal and accurate absolute-pitch positioning.
- [x] Define short-session, progression, encouraging feedback, and guilt-free streak principles.
- [x] Define ethical learning-map gamification, mastery unlocks, and spaced review.
- [x] Define Guided Journey, Focus Practice, and Daily Mix experiences.
- [x] Define expanding-set curriculum and configurable mastery hypotheses.
- [x] Separate musical content from synthesized timbre selection.
- [x] Define all-ages/early-reader and hearing-accessibility direction.
- [x] Select zero-build static HTML/CSS/vanilla-JavaScript architecture and GitHub Pages deployment.
- [x] Define note and chord MVP rules.
- [x] Document recommended architecture and technology rationale.
- [x] Specify local Web Audio approach.
- [x] Define accessibility and privacy requirements.
- [x] Define visual direction and responsive behavior.
- [x] Record data models, flows, acceptance criteria, and test plan.
- [x] Record open decisions and recommended defaults.
- [x] Create a portable implementation handoff.

## Phase 1 — Decision review

Resolved in [`decisions.md`](decisions.md); the brief's recommended defaults were taken except where
that document records a deviation.

- [x] Approve or revise the open decisions in `IMPLEMENTATION_BRIEF.md`.
- [x] Confirm whether release one includes a reference-tone relative-pitch exercise. (Yes.)
- [x] Validate curriculum chapter order and first-release lesson scope.
- [x] Choose provisional mastery thresholds, unlock evidence, and spaced-review rules. (`MASTERY_CONFIG`.)
- [x] Decide feedback, scoring, XP/stars, streak, and Focus Practice contribution rules.
- [ ] Listening-test neutral, piano-like, and guitar-like synthesized timbres. (Needs real devices.)
- [x] Decide whether any future samples are worth pursuing; review licenses/sources before use. (None in MVP.)
- [x] Approve family-friendly visual theme and early-reader presentation. (Now a full kids mode.)
- [ ] Validate hearing, motor, cognitive, keyboard, screen-reader, and color accessibility options. (Automated scan and screen-reader pass outstanding.)
- [x] Finalize versioned local progress format, migration/reset behavior, and storage fallback.
- [ ] Confirm GitHub Pages repository, branch/folder, and project-subpath configuration.
- [ ] Approve browser/device acceptance matrix and manual audio testing procedure.
- [x] Confirm implementation may begin.

## Phase 2 — Implementation

- [x] Scaffold static application files with no dependencies or build tooling.
- [x] Implement and test pure game logic.
- [x] Implement and test the Web Audio engine.
- [x] Build note mode.
- [x] Build chord mode.
- [x] Build the guided journey, focus practice, daily mix, and kids mode.
- [x] Complete responsive styling and accessibility pass.
- [x] Run browser-native tests and browser smoke tests; verify no build step exists.
- [ ] Run an automated accessibility scan (axe or similar) and a screen-reader pass.
- [ ] Perform manual cross-browser audio and keyboard QA on real devices.
- [x] Update run instructions and release notes.

## Phase 3 — Release

- [ ] Publish to GitHub Pages and verify the app under the project subpath over HTTPS.
- [ ] Observe real learners against the mastery hypotheses and tune `MASTERY_CONFIG`.
