---
name: Stagecue
description: A rehearsal and presentation player for recorded product walkthroughs.
colors:
  paper: "#f1edf5"
  panel: "#fffcff"
  ink: "#231e2a"
  muted: "#655e6c"
  line: "#ded7df"
  stage: "#201829"
  audience-black: "#000000"
  iris: "#bca9ff"
  iris-hover: "#ad95fe"
  focus: "#6c47d2"
  jump: "#6748bd"
  jump-tint: "#ede6fb"
  pause: "#b33f36"
  pause-tint: "#f8e4df"
  speed: "#2c6e59"
  speed-tint: "#dff0e9"
  skip: "#865313"
  skip-tint: "#f4ead5"
typography:
  display:
    fontFamily: "Iowan Old Style, Palatino Linotype, Palatino, Georgia, serif"
    fontSize: "clamp(2.5rem, 4.7vw, 4.15rem)"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.055em"
  headline:
    fontFamily: "Avenir Next, Trebuchet MS, system-ui, sans-serif"
    fontSize: "clamp(1.1rem, 2.1vw, 1.6rem)"
    lineHeight: 1.16
    letterSpacing: "-0.035em"
  title:
    fontSize: "15px"
    letterSpacing: "-0.012em"
  body:
    fontFamily: "Avenir Next, Trebuchet MS, system-ui, sans-serif"
    fontSize: "15px"
  label:
    fontSize: "13px"
    fontWeight: 690
  timecode:
    fontSize: "12px"
    fontFeature: "tnum"
  keycap:
    fontFamily: "ui-monospace, monospace"
    fontSize: "11px"
rounded:
  badge: "4px"
  field: "5px"
  icon-button: "6px"
  cue-pictogram: "7px"
  button: "8px"
  panel: "13px"
  circle: "50%"
spacing:
  control-gap: "8px"
  stage-inset: "10px"
  panel-inset: "15px"
  workspace-gap: "19px"
components:
  button-primary:
    backgroundColor: "{colors.iris}"
    textColor: "#24183d"
    typography: "{typography.label}"
    rounded: "{rounded.button}"
    padding: "0 13px"
  button-primary-hover:
    backgroundColor: "{colors.iris-hover}"
  button-outline:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.button}"
    padding: "0 13px"
  button-subtle:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.button}"
    padding: "0 13px"
  button-ink:
    backgroundColor: "{colors.ink}"
    textColor: "#fff8ff"
    rounded: "{rounded.button}"
    padding: "0 10px"
  button-stage:
    backgroundColor: "#ebdfff"
    textColor: "#261a39"
    rounded: "{rounded.button}"
    padding: "0 13px"
  button-play:
    backgroundColor: "{colors.iris}"
    textColor: "#322145"
    rounded: "{rounded.button}"
    width: "43px"
    height: "37px"
  input-cue:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "4px 7px"
  count:
    backgroundColor: "#ede6f2"
    textColor: "#514360"
    rounded: "{rounded.badge}"
    padding: "0 5px"
  panel:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.panel}"
  stage:
    backgroundColor: "{colors.stage}"
    textColor: "#fff9ff"
    rounded: "{rounded.button}"
  cue-pictogram:
    backgroundColor: "{colors.jump-tint}"
    textColor: "{colors.jump}"
    rounded: "{rounded.cue-pictogram}"
    size: "33px"
---

# Design System for Stagecue

## Overview

**Creative North Star: "The Theatre Program"**

Stagecue feels like a theatre program printed on pale lavender paper. The serif title establishes the masthead, while small sans-serif labels, fine rules, and aligned timings give the presenter a working cue sheet they can scan during a live demo.

The dark plum preview is the visual anchor of the presenter workspace. The separate audience window goes to full black and fits the video to the viewport, leaving the cue sheet, timeline, and rehearsal controls in the presenter window.

**Key Characteristics:**

- Pale lavender paper with fine rules and quiet panel surfaces.
- A serif page title paired with compact sans-serif controls and tabular timings.
- Lilac actions and four cue colors repeated in the cue sheet and timeline.
- A plum rehearsal preview and a black, video-first audience surface.

## Colors

### Primary

- **Lilac** fills the audience-window action, play control, and cue-save button. Its deeper hover shade marks an available action under the pointer.
- **Violet Focus** supplies the visible keyboard outline and native range accent.

### Secondary

- **Cue Violet** identifies jump points paired with its pale tint in cue rows.
- **Cue Brick** identifies automatic pauses and marks invalid field borders.
- **Cue Pine** identifies speed ranges.
- **Cue Ochre** identifies skip ranges.

### Neutral

- **Lavender Paper**, **Panel Paper**, and **Paper Rule** give the workspace its sheet, its two panel surfaces, and its dividers.
- **Plum Ink** carries headings and values. Use **Muted Ink** for timestamps, supporting text, and secondary controls.
- **Stage Plum** supports the empty video preview. **Audience Black** fills the separate audience viewport.

**The Cue Notation Rule.** Match every timeline marker to its cue pictogram color and pair the color with the cue type and time in the sheet.

## Typography

Iowan Old Style gives the main page title its compact editorial silhouette, with Palatino and Georgia as fallbacks. Avenir Next leads the sans-serif stack for the interface, with Trebuchet MS and system fonts as fallbacks.

- **Display** sets the presenter page title in a tight serif line (`1` line height, `-0.055em` tracking).
- **Headline** anchors the empty preview with a fluid sans-serif heading.
- **Title and body** carry panel headings and the main introduction (`15px`). Supporting text and control labels step down within panels.
- **Timecodes** use tabular numerals across the transport, cue details, and timestamp fields. The playhead value has a stronger weight than the total duration.
- **Keycaps** use monospace for the shortcut reference.

**The Display Type Rule.** Keep operational text in the sans-serif stack and reserve the serif for the page title.

## Layout

Center the presenter shell within a maximum width of 1,360px. The video preview and cue sheet share a 19px gutter on wide screens, with the preview taking about two-thirds of the workspace. Panel headers and footers share a 15px horizontal inset. The preview uses a 16:9 stage with a height cap tied to viewport height on wider screens.

At 900px, reduce the outer margins and column gap. At 700px, stack the cue sheet below the preview, remove the cue list and stage height caps, and place the audience-window action below the introductory copy. At 340px, shrink the wordmark and page title and retain text labels in the utility buttons with their icons hidden. On short, wider viewports, tighten the introductory spacing.

The audience window uses the full viewport and contains the video at its native aspect ratio. The black surface fills any letterboxing.

## Elevation & Depth

The system uses tonal layering with fine borders and no box shadows. Panels rest on lavender paper. The attached cue editor uses a slight tint and a horizontal rule, while the preview provides the strongest tonal step. A sparse dot grid and concentric linework give the empty stage depth.

## Shapes

The panels use softly rounded corners (13px). Use smaller rounds for the media well and buttons (8px), icon buttons (6px), fields (5px), and counts or keycaps (4px). Circular forms mark the preview play emblem, status dot, and seek thumb. Icons use a consistent thin stroke with rounded caps and joins.

## Components

### Buttons

Lilac carries the audience-window action and the play control. Ink marks the Add cue action. Outlined buttons handle opening a video or exporting the cue sheet, with a transparent Import cues button beside export. A light lilac button sits inside the dark empty stage. Buttons change fill on hover. Keyboard focus uses a 2px outline with a 3px offset, and unavailable controls step down in opacity. The unavailable audience-window action has a visible outline and muted text.

### Cue editor

The form opens inside the cue sheet beneath its header. Compact labels sit above pale fields. Point cues show one timestamp, and range cues show start and end fields. A clock button inside a timestamp field captures the playhead. Invalid fields use a brick border and inline error text.

### Cue sheet and count

The count sits next to the sheet title in a small tinted rectangle. Rows align a distinct pictogram and a strong cue label above a muted line of type and timing. An available row seeks to its timestamp and gains a pale hover background. Edit and delete stay at the right edge as separate icon buttons.

### Preview and timeline

The empty stage centers a round play glyph, concise copy, and the video picker over a dotted plum field. After loading, the video fills the media well with containment and a near-black matte. The timeline uses short markers for jump and pause cues and horizontal bars for speed and skip ranges. The play control sits between two jump buttons, with volume and playback speed grouped separately.

### Audience window

The audience sees contained video against a black surface. The status message and playback-unlock button cover waiting and autoplay needs. The fullscreen control appears on pointer hover or keyboard focus.

## Do's and Don'ts

### Do

- Do pair the cue color with its pictogram, type, and timecode.
- Do use the lilac fill and the violet focus outline for their separate interaction roles.
- Do keep the preview and cue sheet visually grounded with paper surfaces and thin rules.

### Don't

- Don't carry the rehearsal timeline or cue controls into the audience window.
- Don't use a cue hue by itself to identify a cue type.
- Don't use display serif type for playback and cue controls.
