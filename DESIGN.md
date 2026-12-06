---
name: AI Scam Shield
description: A midnight-purple evidence workspace for clarity before you act.
colors:
  bg: "#060318"
  surface: "#0D0C22"
  surface-neutral: "#1A1A1A"
  interactive: "#201C32"
  border: "#3D3D4E"
  border-secondary: "#3A3546"
  control-border: "#7B648E"
  control-border-hover: "#B48BD3"
  magenta: "#EA4C89"
  violet: "#9333EA"
  violet-light: "#A855F7"
  purple-muted: "#655C7A"
  highlight: "#F6D9FB"
  ink: "#FFF"
  secondary: "#DBDBDE"
  muted: "#9E9EA7"
  critical: "#EF4444"
  high: "#F97316"
  moderate: "#FACC15"
  low: "#4CEA95"
  unknown: "#B8B8C5"
  danger: "#FF8E9E"
  accent: "#D8ABFF"
  focus: "#E5B9FF"
typography:
  headline:
    fontFamily: "Geist, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 650
    lineHeight: 1.2
    letterSpacing: "-.035em"
  title:
    fontFamily: "Geist, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 620
    lineHeight: 1.35
    letterSpacing: "-.02em"
  subheading:
    fontFamily: "Geist, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 620
    lineHeight: 1.5
  body:
    fontFamily: "Geist, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.6
  panel-body:
    fontFamily: "Geist, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.7
  label:
    fontFamily: "Geist, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.6
  button:
    fontFamily: "Geist, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.6
  risk-index:
    fontFamily: "Geist, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "46px"
    fontWeight: 620
    lineHeight: 1.1
    letterSpacing: "-.04em"
rounded:
  sm: "6px"
  panel: "12px"
  lg: "16px"
  tag: "4px"
spacing:
  space-1: "4px"
  space-2: "8px"
  space-3: "12px"
  space-4: "16px"
  space-5: "24px"
  space-6: "32px"
  space-7: "48px"
components:
  button-primary:
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
    padding: "11px 16px"
  button-secondary:
    backgroundColor: "{colors.interactive}"
    textColor: "{colors.secondary}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
    padding: "11px 16px"
  input:
    backgroundColor: "#0A081C"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "12px 14px"
  navigation:
    textColor: "{colors.muted}"
    rounded: "{rounded.sm}"
    padding: "10px 14px"
  navigation-current:
    backgroundColor: "#241638"
    textColor: "{colors.highlight}"
    rounded: "{rounded.sm}"
  tactic-tag:
    backgroundColor: "#21142F"
    textColor: "{colors.highlight}"
    rounded: "{rounded.tag}"
    padding: "5px 9px"
  panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.panel}"
    padding: "24px"
  comparison-table:
    typography: "{typography.label}"
    width: "100%"
---

# Design System: AI Scam Shield

## Overview

**Creative North Star: "Midnight-purple evidence workspace"**

The owner-pinned identity is a precise application workspace: deep purple solids, violet and magenta accents, compact controls and a custom shield. The scanner and benchmark share this material language. Evidence and defensive actions carry the hierarchy; visual polish must preserve uncertainty, provenance and consent.

This system is extracted from the current code-led screens, principally `app/globals.css`, the application shell, scanner components and benchmark results. Surface-specific composition remains in `.impeccable/surfaces/scanner.md` and `.impeccable/surfaces/benchmark.md`. This replacement world has no catalog seed provenance.

**Key Characteristics:**

- Midnight-purple solid surfaces with restrained violet and magenta identity accents.
- Geist typography, compact rectangular controls and tabular measurement numerals.
- Semantic risk colors paired with explicit language and grounded evidence.
- Categorical fingerprint bands and coverage bars without invented confidence.
- Visible consent, keyboard focus and truthful unassessed or unavailable states.

## Colors

Purple defines the workspace; status colors identify actual risk or execution states.

### Primary

- **Violet / Light Violet:** brand mark, active affordances, fingerprint bands and completed benchmark coverage.
- **Magenta:** the second identity accent and alternating fingerprint bands. The shield mark uses the source's violet-to-magenta gradient.
- **Lavender Accent / Pale Highlight:** links, icons, selected text and important action guidance. The primary Analyze button uses a darker violet-to-berry gradient for white label legibility; its full gradient and border live in the sidecar.

### Neutral

- **Midnight Background / Purple Surface:** page and bordered working panels.
- **Interactive Purple:** secondary controls, hovered navigation and empty tracks.
- **Primary Ink / Secondary Text / Muted Text:** headings and values, explanation, then supporting metadata.
- **Borders / Secondary Borders:** structural separators and panel edges. **Control Border / Control Hover:** brighter purple edges identify fields, secondary buttons, upload zones, native file buttons and selected modes/navigation; hover strengthens field and secondary-button edges. Muted purple is reserved for low-emphasis structure and remaining coverage.
- **Unknown / Danger / Focus:** unknown risk, input errors and visible keyboard focus respectively. `surface-neutral` and the large radius are declared source primitives, without an established recurring component role.

### Named Rules

**The Semantic Risk Rule.** Critical, high, moderate, low and unknown colors follow the backend's risk state and visible wording. Brand purple and magenta do not encode severity or probability.

**The Evidence Before Color Rule.** Preserve text labels for severity, provider status and coverage categories. A colored bar or band cannot supply evidence missing from the response.

## Typography

**Display Font:** Geist; headings share the UI family.
**Body Font:** Geist, with Inter, UI sans-serif and system fallbacks in the normative stack.
**Label/Mono Font:** Geist labels and tabular numerals; no separate custom monospace family is established.

**Character:** Tight, moderately weighted headings organize a dense but readable evidence interface. Supporting copy uses sentence case and comfortable leading, without a marketing display scale.

### Hierarchy

- **Headline:** the page heading uses the headline token and reduces to 25px below 768px.
- **Title:** panel headings use the title token; the sticky scanner toolbar uses 17px, then 16px on mobile. Empty assessment heading is 22px; matrix headings are 16px.
- **Subheading:** evidence and action headings use the subheading token; scan-panel subheadings override weight to 600.
- **Body:** the global body token becomes the panel-body token inside panels, with paragraphs limited to 78ch. The empty introduction uses 15px and 36ch.
- **Label:** help copy and table text use the label size; provenance and tactic tags use 11px. Keep these supporting roles separate from primary explanation.
- **Risk index:** the numeric emphasis token reduces to 40px on mobile and uses tabular numerals. It is a heuristic index, never a probability. Benchmark facts use 26px, then 23px on mobile, also tabular.

**The Honest Numeral Rule.** Only actual response values and stored benchmark measurements receive numeric emphasis. Nullable risk, undefined denominators and unavailable timings remain explicitly worded.

The variable Latin font is served from `public/fonts/geist-latin.woff2`, declared with weights 100–900 and `font-display: swap`, and preloaded by `app/layout.tsx` with anonymous cross-origin font handling. It was copied unmodified from installed `next@16.5.0`, at `node_modules/next/dist/next-devtools/server/font/geist-latin.woff2`; both copies have SHA-256 `1b5ebfb3a01a97343ac96873e6d59a8cb285c66012b6a1ac509cb2765e995ba8`. The accompanying `public/fonts/LICENSE-Geist.txt` records Vercel in collaboration with basement.studio and the SIL Open Font License 1.1; the license source is `https://raw.githubusercontent.com/vercel/geist-font/main/LICENSE.txt`. Retain this license with the self-hosted font.

## Layout

The desktop shell uses a sticky full-height rail (208px) and a centered content body capped at 1700px, with horizontal padding of 36px. The header has a minimum height of 120px. The scanner uses two `minmax(0, …)` columns at .94fr / 1.06fr, a 24px gap and top alignment; panels use 24px padding, and result sections have 24px separation. Reuse the spacing scale for internal rhythm.

At 1600px and above, the rail becomes 228px, body padding becomes 48px, workspace gap 32px and standard panel padding 28px. Below 1200px, the rail is 180px, body padding is 24px, and scanner, benchmark overview and matrix grid each become one column. The secondary header note disappears.

Below 768px, the rail becomes a static top section with horizontal navigation. Body edges use at least 16px and safe-area insets, the header minimum is 104px, standard panels use 20px padding, and scanner gaps become 20px. The Analyze toolbar remains sticky at 8px from the viewport top (12px on larger screens); its button stays inline with the heading. Other action rows wrap. At 360px and below, input modes stack their icon and label, panels use 16px padding, and the decorative fingerprint hides while textual tactics remain.

Benchmark tables stay inside keyboard-focusable horizontal scroll regions. The comparison table has a 640px minimum width, fixed table layout, a 180px first metric column and nonwrapping values. Its visible scroll instruction sits outside the overflow region and is connected by `aria-describedby`. Matrix tables have a 440px minimum width. Preserve captions, row/column headers and labelled scroll regions.

## Elevation & Depth

Depth comes from tonal layering, restrained one-pixel borders and two localized translucent radial gradients in empty and risk panels. There are no component shadows. The rail, page, panel, field and inset evidence surfaces form the hierarchy. The brand gradient is concentrated on the shield, primary action and verification progress; it is an established material, not a general panel treatment.

**The Tonal Depth Rule.** Use solid surfaces and border separation for working content; preserve the existing localized gradients without expanding them into page-wide decoration.

State transitions last 160ms; links use an explicit ease and other control transitions use CSS default ease. Pressed buttons move down 1px. There are no required entrance animations. Under `prefers-reduced-motion: reduce`, source rules remove animations and transitions and use automatic scrolling.

## Shapes

Controls and compact insets use the small radius, major panels use the panel radius, and tactic tags, evidence quotes and scroll containers remain compact. Tables collapse borders and use horizontal dividers. Circular orbits and rounded shield framing belong to the empty-assessment illustration; fingerprint curves belong to Scam DNA. Do not turn these signature shapes into general card silhouettes.

## Components

### Buttons

Compact, labelled and decisive. Analyze is the scanner's sole primary action, in the sticky toolbar and associated with the form via `form="scanner-form"`. Its darker violet-to-berry fill, light border and white label are detailed in the sidecar. Primary and secondary controls have a 44px minimum height, a small radius, 13px semibold text and 9px icon gap. The toolbar overrides primary horizontal padding to 12px and minimum width to 124px (108px on mobile).

Secondary actions use interactive purple with secondary text and a control border; hover lightens the fill, control border and text. Disabled buttons have .58 opacity and a waiting cursor. Preserve clear, cancel and screenshot removal as actual actions.

### Chips

Scam DNA tactic tags are compact evidence labels: a muted purple border, dark purple fill, pale highlight text, 11px type and 5px / 9px padding. They are descriptive list items, without invented filter or selection behavior.

### Cards / Containers

Working panels are border-defined purple surfaces with the panel radius and responsive padding described above. Evidence items and immediate-action blocks use smaller insets. Native disclosure summaries have 44px minimum height and brighten on hover or when open. Input, privacy and evidence regions keep their real headings and explanations visible.

### Inputs / Fields

Fields use a dark inset background, the dedicated control border, small radius, 46px minimum height and 12px / 14px padding. Textareas resize vertically with a 172px minimum height. Hover changes the border to the brighter control-hover token; keyboard focus uses a light-violet border and the global focus outline with a tighter 2px offset. Invalid fields use danger pink plus explanatory alert text.

Use native labelled radio inputs for the four input modes and native checkboxes for consent and verification. Mode controls have 44px targets, a selected purple surface with the dedicated control border, and a `:focus-within` ring. Text content, sender, URL and screenshot-context fields carry names and `autocomplete="off"`; suspicious URL and sender fields disable spellcheck. Keep labels, hints and errors programmatically associated. The file picker remains native, labelled and restricted by the current upload contract. Its button and the dashed upload zone use the dedicated control border rather than structural panel borders.

### Navigation

The two-route application navigation uses icons with sentence-case text, 46px minimum desktop rows and 44px mobile rows. Active links retain `aria-current="page"` and pale-purple text over a purple-tinted fill and the dedicated control border. The brand link and Safe Browsing advisory link have 44px minimum targets. Keep the skip link and named main landmark.

Global keyboard focus uses a 2px pale-lavender outline offset by 4px; programmatically focused headings and alerts use a 5px offset. Scroll regions use a 3px offset. Scanner controls have a 90px scroll margin so the sticky toolbar does not obscure them. Completion focuses the assessment heading; validation and request errors focus the alert; live status remains polite and atomic.

### Evidence and signature visuals

The icon set is authored inline SVG: 24-unit viewboxes, 20px default size, 1.6px round strokes, no fill, `currentColor`, hidden from assistive technology when decorative. Reuse these actual paths rather than glyph substitutes. The shield/check mark anchors product identity.

Scam DNA uses twelve curved fingerprint paths, alternating light violet and magenta for the first actual tactic-count bands and neutral borders for the rest. Its accessible description states categorical bands with no intensity or confidence implied; adjacent text lists real tactic names, categories, provenance and supporting evidence. It is not biometric identity verification.

Risk presentation pairs a textual severity and nullable heuristic index with immediate defensive guidance, evidence and limitations. An unassessed canvas has no score; insufficient evidence, no-indicator reviews, provider failures and expired reputation assessments keep their explicit states. Submitted text and suspect destinations stay inert; curated resources supply external action links.

The benchmark coverage strip is categorical: completed, failed and unexecuted segments reflect stored outcomes and have a textual legend. Same-case comparison, all-case matrices and methodology preserve missing values and partial-evaluation language. Opening the benchmark never invokes a provider; no decorative trends or fabricated metrics are part of this system.

### Privacy and provider invariants

Consent is part of the visible form hierarchy. Local-only means deterministic processing on the app server. No scan history or browser-storage persistence is presented. Optional Gemini processing requires explicit opt-in and sensitive-information review; the interface discloses imperfect redaction, metadata-stripped screenshots and Google processing. Optional Safe Browsing uses explicit consent with hash-prefix disclosure and an advisory link. Edits clear the sensitive-information review; clear resets all consent. Provider unavailability and missing reputation matches never imply safety. Preserve these existing distinctions in every layout.

## Do's and Don'ts

### Do:

- **Do** keep semantic risk labels and provider states beside their color cues.
- **Do** preserve the single Analyze action, visible consent and clear immediate defensive guidance.
- **Do** use Geist, tabular measurement numerals, tonal panels and the observed spacing rhythm.
- **Do** preserve visible keyboard focus, native form semantics, reduced motion and externally visible table-scroll instructions.
- **Do** keep fingerprint bands and coverage bars tied to actual categorical evidence.
- **Do** preserve explicit uncertainty, provenance, partial benchmark scope and unavailable measurements.

### Don't:

- **Don't** turn the scanner workspace into a marketing hero or add fabricated activity, results or trends.
- **Don't** present heuristic risk as fraud probability or trust-check completion as identity verification.
- **Don't** linkify suspect destinations or obscure existing consent and provider disclosures.
- **Don't** convert missing, failed or unexecuted benchmark cases into negative classifications.
- **Don't** remove the self-hosted Geist font's recorded provenance or accompanying SIL Open Font License.

Source gaps not canonized or repaired: the cancellation/storage helper still carries a Tailwind slate text utility whose contrast depends on cascade and requires rendered checking; tiny brand-caption/provenance text is a supporting exception, not a new body-type standard. This extraction does not certify full accessibility or silently repair implementation drift.
