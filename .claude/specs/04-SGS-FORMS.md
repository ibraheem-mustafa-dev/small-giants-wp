---
doc_type: spec
spec_id: 4
spec_version: 1.7
project: small-giants-wp
title: SGS Forms
status: active
last_verified: 2027-01-02
---

# SGS Forms — Custom Form System

> **Parked, not started (none scheduled; full list in the "Not built" section):** payment collection (Stripe), address-lookup provider, `maxFiles` multi-file upload cap.

## Purpose

A form system built into the SGS Blocks plugin that replaces Fluent Forms Pro and SureForms for all Small Giants Studio client sites. Handles multi-step forms, conditional logic, file uploads and notifications (payment collection is specified but not built, see §Not built) — all rendering with the SGS design system and sending its emails through `wp_mail()` over the client's own SMTP mailbox.

**Note:** This is not a standalone plugin — it lives within SGS Blocks as a set of form-related blocks and a shared form processing engine.

---

## What It Replaces

| Feature | Fluent Forms / SureForms | SGS Forms |
|---|---|---|
| Drag-and-drop form builder | Admin UI builder | Gutenberg blocks (native editor) |
| Multi-step forms | Plugin-specific page breaks | `sgs/form` + `sgs/form-step` inner blocks |
| Conditional logic | Plugin-specific rules UI | Attributes on field blocks + `viewScriptModule` |
| File uploads | Built-in with limits | `sgs/form-field-file` block + REST endpoint |
| Payment integration | Plugin-specific Stripe addon | Shared Stripe handler (same as SGS Booking) — **not built** |
| Email notifications | Plugin-specific email builder | `wp_mail()` over the site's SMTP (FluentSMTP), one shared SGS template; optional N8N event for automations |
| Submissions storage | Plugin database tables | Custom table `{prefix}sgs_form_submissions` |
| GDPR compliance | Plugin checkbox + privacy settings | `sgs/form-field-consent` block + data export/erasure hooks |
| Styling | Plugin-specific CSS (often conflicts) | Design tokens from theme.json (always matches site) |

---

## Block Architecture

```
sgs/form                          # Form wrapper (handles submission, validation, steps)
├── sgs/form-step                 # Step container (for multi-step forms)
│   ├── sgs/form-field-text       # Text input (single line)
│   ├── sgs/form-field-email      # Email input (with validation)
│   ├── sgs/form-field-phone      # Phone input (with format hint)
│   ├── sgs/form-field-textarea   # Multi-line text
│   ├── sgs/form-field-select     # Dropdown select
│   ├── sgs/form-field-radio      # Radio button group
│   ├── sgs/form-field-checkbox   # Checkbox group
│   ├── sgs/form-field-tiles      # Visual tile selector (image/emoji + label)
│   ├── sgs/form-field-file       # File upload
│   ├── sgs/form-field-date       # Date picker
│   ├── sgs/form-field-number     # Number input
│   ├── sgs/form-field-hidden     # Hidden field
│   ├── sgs/form-field-consent    # GDPR/T&C consent checkbox
│   ├── sgs/form-field-address    # Address (line 1, line 2, city, county, postcode, country)
│   └── (any SGS block)           # Informational content between fields
├── sgs/form-step                 # Another step...
│   └── ...
└── sgs/form-review               # Review step (auto-generated summary)
```

---

## Form Block (`sgs/form`)

The wrapper block that handles the entire form lifecycle.

### Attributes

| Attribute | Type | Description |
|---|---|---|
| `formId` | string | Unique form identifier (auto-generated, used for submission storage). Form identity, the `sgs_form` CPT and the login requirement are specified in Spec 42; this row is the submission-storage key only. |
| `formName` | string | Human-readable form name (for admin reference) |
| `submitLabel` | string | Submit button text (default: "Submit") |
| `sendingLabel` | string | Words the built-in Submit button shows while the form is sending (empty = the Submit words stay; no stored default) |
| `nextLabel` / `prevLabel` | string | A multi-step form's Next and Previous button text (defaults "Next" and "Previous"; an empty or blank value shows the default); edited beside `submitLabel` in the Submit Button panel, and written by the cloning route from the draft's own Next and Back buttons (Spec 48 FR-48-57) |
| `submitStyle` | string | Button style: primary, success, accent |
| `stepLayout` | string | A multi-step form's progress steps: `stacked` (default, number above label) or `inline` (number and label side by side in equal columns; the root carries `sgs-form--stepper-inline`) |
| `stepCounter` / `stepCounterLabel` / `stepCounterColour` (+ `stepCounter*` typography) | boolean / string / string | Shows "Step N of M" above the progress bar (`stepCounterLabel` is a `%1$d` / `%2$d` template, default "Step %1$d of %2$d"); kept in step by `view.js` `state.stepCounterText`. When on, it shares a `.sgs-form__status-row` with the saved notice, which has its own `savedNotice*` typography |
| `requiredMarkColour` / `labelColour` | string | Paint the required mark (`.sgs-form-field__required`) and the field labels and legends; unset keeps the stylesheet's text colour |
| `navIcon` / `navIconSvg` / `navIconSize` / `navIconGap` | string / string / number / string | A Lucide icon (`navIcon`) or a custom SVG drawing (`navIconSvg`, the IconPicker's Custom SVG source, re-sanitised with `sgs_svg_kses_allowed_tags()` on output and drawn instead of the slug; no stored default) after the Next and Submit labels and mirrored before Previous (default none, 18px, 10px); the buttons carry `sgs-form__button--has-icon` |
| `submitIconPosition` / `submitIconColour` / `submitIconBackground` / `submitIconShapeSize` | `before` or `after` / string / string / per-device object | The Submit button's own icon look, opt-in with no stored default (a default would rename the scope class `sgs-form-<hash>` that `render.php` derives from the attributes, so every saved form's class and cached styles would change). `submitIconColour` colours the glyph, `submitIconBackground` fills a circle behind it and `submitIconShapeSize` sets that circle's diameter in px per device (blank is 1.8 times `navIconSize`; a size alone draws the round box with no fill); `submitIconPosition` `before` puts the icon ahead of the label (blank is after). The circle is the one `sgs/button` draws, from the shared `sgs_button_icon_circle_css()` (`plugins/sgs-blocks/includes/helpers-button-icon-circle.php`, here with the `submit-icon` part's scope); the glyph keeps `navIconSize` inside it. They apply to the Submit button only, never to Next or Previous, and print only when an icon (`navIcon` or `navIconSvg`) is set. A hover twin is not built (parked until a draft or saved form uses one) |
| `actionsNote` / `actionsNoteFirstStepOnly` | string / boolean | A short note at the start of the actions row (help-text typography), hidden after step 1 by default; `submitAlign` takes `space-between` to put it opposite the buttons |
| `stepCounterNameSuffix` / `stepCounterNameHidden` | string / per-device boolean | A pattern after the step counter (`%3$s` is the current step's name, e.g. " · %3$s"), updated by view.js on step change; hidden per device (`sgs-form__step-counter-name`) |
| `stepNamesHidden` | per-device boolean | Hides the step names in the progress steps and keeps the numbers, per device (`display:none` on `sgs-form__progress-step-label`); unset shows them, and a form narrower than 480px still hides them |
| `progressTrackColour` / `progressTrackHeight` | string / per-device length | The progress track under the fill (pill-clipped once either is set) |
| `stepLabelColourActive` / `stepLabelColour` / `stepNumberInactiveBackground` | string | The current step's label, the other steps' labels, and the number background of steps not yet reached |
| `actionsNoteHidden` | per-device boolean | Hides the actions note per device |
| `actionsNoteColour` / `actionsNote*` typography (`actionsNoteFontSize`, `actionsNoteFontFamily`, `actionsNoteLineHeight`, and the rest of the family `savedNotice*` has) | string / the typography set | The note's own colour and type, opt-in with no stored default (a default would re-hash every saved form's scope class). Unset, the note follows the help text's type (`helpText*`, which also styles the fields' help) and the stylesheet's muted colour; set, the rules print after the help-text one and win on the note alone. The `actions-note` part in `block.json` `supports.sgs.elements` carries them for Fill |
| `actionsNoteMarginRight` / `actionsNoteMaxWidth` | per-device length | The space after the note (`0` keeps the buttons beside it; unset keeps the stylesheet's `auto`, which pushes them to the far end) and the widest the note grows (unset: no limit) |
| `statusRowWrap` / `statusRowGap` | string / per-device length | Lets the counter row wrap on narrow screens, with its row gap | `statusRowMarginBottom` sets the space under the counter row (empty keeps 1rem, a zero-specificity default).
| `legendColour`, `legend*` typography | colour / typography family | The question above a group of choices (the `<legend>` of checkbox, radio and tile groups); unset, it wears the field label's colour and type. The error colour still wins on a wrong group |
| Element typography: `label*`, `field*`, `tileIcon*`, `tileLabel*`, `consent*`, `reviewTerm*`, `reviewDetail*`, `reviewHeading*`, `helpText*`, `errorText*`, `fileStatus*`, `stepLabel*`, `submit*`, `navButton*` | the full 15-attr typography family per prefix (`FontSize` / `LineHeight` / `LetterSpacing` are `{desktop,tablet,mobile}` tier objects with a `*Unit` sibling) | One Typography panel (Styles tab) switches between All text and these elements. Each prefix paints its element through `sgs_typography_css_rule` on `.{uid} <element>`: `.sgs-form-field__label`, `.sgs-form-field__input`, `.sgs-form-tile__icon`, `.sgs-form-tile__label`, `.sgs-form-field__consent-text`, `.sgs-form-review__term` and `__detail` (built by `view.js`), `.sgs-form-review__heading`, `.sgs-form-field__help` with `__file-hint`, `.sgs-form-field__error` with `__error-message`, `.sgs-form-file__preview` with `__progress`, `.sgs-form__progress-step-label`, `.sgs-form__button--submit`, and `.sgs-form__button--prev` / `--next`. Unset keeps the stylesheet's `:where()` defaults (buttons 600 weight, small preset size, 1.5 line-height) |
| `submitPadding` / `submitMinHeight` | object (box) / number | Submit button padding and minimum height (px); unset keeps 0.75rem 2rem and 44px |
| `fieldMinHeight` / `fieldTextareaMinHeight` | object (per device) | Minimum height of single-line fields (input and select) and of a textarea, each a CSS length or bare px: the set value is the height, even below 44px (ruling 11, `plugins/sgs-blocks/src/blocks/form/render.php`); unset keeps 44px and 100px |
| `submitLiftHover` / `submitShadow` (+ colour, hover shape and colour) / `submitShadowLiftOnHover` / `submitSgsHoverShadow` | number / string | The submit button's hover lift and resting and hover shadows, through the shared hover-lift and shadow-hover helpers (`includes/helpers-form-submit-motion.php`) |
| `successMessage` | string | Message shown after successful submission |
| `successRedirect` | string | URL to redirect to after submission (optional, overrides message) |
| `validFieldLook` | `tick` or `none` (unset = `tick`) | A correctly filled field takes a green border and tick (`src/blocks/form/field-sheet/style.css`, `:user-valid`); `none` keeps the resting look (the root carries `sgs-form--valid-plain`) |
| `successDisplay` | unset or `replace` | Unset shows the success message under the form. `replace` hides the form after a successful send and puts a sent view in its place (`includes/forms/sent-view.php`, `src/blocks/form/sent-view.js`), which takes focus |
| `successHeading` / `successResetLabel` / `successIcon`, `successIconSvg` / `successIconSize` | string / string / string / per-device length | The sent view's heading, the button that brings the empty form back (it wears the Previous button's look), its icon and the icon circle's size; each draws only when set |
| `successHeadingColour`, `successTextColour`, `successIconColour`, `successIconBackground`, `successHeading*`, `successText*` typography | colour / typography family | The sent view's colours and type; unset prints nothing. `successTextColour` and `successText*` also style the message under the form |
| Typed-value tokens in `successMessage` and `successHeading` | `{field:name}`, `{field:name:lower}`, `{field:name\|fallback}` | Filled in the browser with what the visitor entered (choices by their labels, several joined with a comma); the fallback shows when the field was left empty |
| `notifyEmail` | string | Who receives each submission; blank uses the Site Info email, then `admin_email` |
| `confirmationEmail` | boolean | Also email the submitter a confirmation (only when the form has a valid email field; default false) |
| `confirmationSubject` | string | Confirmation subject; blank sends "Thanks for your submission" |
| `confirmationMessage` | string | Confirmation body, plain text wrapped in paragraphs; blank sends a short thank-you |
| `confirmationHeading` | string | Heading inside the confirmation; blank repeats the subject |
| `confirmationAnswers` | boolean | List the person's answers in the confirmation (default false) |
| `confirmationAnswersTitle` | string | Words above those answers; blank uses "What you sent us" |
| `confirmationButtonText`, `confirmationButtonUrl` | string | A button under the message; prints only with both |
| `notifySubject`, `notifyIntro` | string | The owner email's subject (blank: "New form submission: <form name>") and a line above the answers |
| Placeholders in the seven wordings above | `{first_name}`, `{form_name}`, `{site_name}` | `{first_name}` takes letters only, up to 30, else "there": the confirmation goes to whatever address was typed in, so a freer value would let a stranger send their own words or a link from the site's mailbox (`Form_Mailer::fill`) |
| `requireLogin` | boolean | Require WordPress login to submit |
| `honeypot` | boolean | Enable honeypot spam field (default: true) |
| `rateLimit` | integer | Max submissions per IP per hour (default: 5) |
| `storeSubmissions` | boolean | Save to database (default: true), read on the server from the form itself. Off, a submission whose files are too big for the owner email is still saved, since its page is the only way to reach them |
| `paymentEnabled` | boolean | **Not built.** Collect payment on submission |
| `paymentAmount` | string | **Not built.** Fixed amount or field reference (e.g., "{field:estimated_spend}") |
| `paymentDescription` | string | **Not built.** Stripe payment description |

### Submit button and layout

- **The form's own submit button is the form's Submit part.** A form draws its own Submit button (`.sgs-form__button--submit`, in its own actions row) from its own settings: `submitLabel`, `sendingLabel`, the `submit*` look settings (the `submit-button` part), the row settings (`submitAlign`, `actions*`, the `submit-actions` part), `actionsNote` (the `actions-note` part) and the button icon `navIcon` (a Lucide slug) or `navIconSvg` (a custom drawing, drawn instead of the slug; the `nav-icon` and `nav-icon-gap` parts), whose position, colour, circle fill and circle size are `submitIconPosition`, `submitIconColour`, `submitIconBackground` and `submitIconShapeSize` (the `submit-icon` part; inspector: the colour panel's two icon rows and the Submit button icon panel under the button words). The clone never places an `sgs/button` for a form's submit (R242, 2026-12-13): the skeleton absorbs the draft's submit button, the note beside it and the row that held only those, in a single-step form as in a multi-step one, and records them as the form's parts; Fill writes the words and icon on the form and the look reaches the `submit*` settings by the normal part pairing (Spec 48 FR-48-57). A site that saved a submit `sgs/button` inside a form moves it onto these settings with `wp sgs form-submit-migrate` (`.claude/wp-sgs-cli.md`).
- **A hand-placed submit button still works.** A form whose blocks include an `sgs/button` with `isSubmit` (at any depth) leaves out its built-in submit button, and leaves out the actions row too when nothing else is in it; a multi-step form keeps its Previous and Next (`plugins/sgs-blocks/includes/helpers-form-own-submit.php::sgs_form_has_own_submit`, read by the form's `render.php`; editor mirror `plugins/sgs-blocks/src/blocks/form/form-own-submit.js::hasOwnSubmit`). Test: `scripts/computed-route/tests/form-own-submit.test.mjs` (drives the real `render.php` through `plugins/sgs-blocks/tests/php/run-form-own-submit-standalone.php`; 15 of 15 mutations killed).
- **The sending state.** The form's `view.js` sets `context.submitting` while the request runs. Both submit buttons follow it: the built-in one and an own `sgs/button` with `isSubmit` print `data-wp-bind--disabled="context.submitting"` (a second tap cannot send twice) and `data-wp-bind--aria-busy="context.submitting"`; an own submit button binds even when it renders outside a form, where the directives do nothing. The optional `sendingLabel` (a string on `sgs/form`, for the built-in button, and on `sgs/button`, for an own submit; empty = no swap, no stored default) prints a second label span that the `[aria-busy="true"]` rule in each block's `style.css` shows in place of the resting label (`sgs-button__label--sending` / `sgs-form__button-label--sending`); a button with no `sendingLabel` prints exactly the markup it printed before. Fill writes the form's `sendingLabel` from the draft's submit button when its label is a test on a state key a handler sets true and a callback inside that handler sets false (`scripts/computed-route/lib/fill-form-buttons.mjs::sendingWords`, written by `chromeWrites`). Tests: `plugins/sgs-blocks/tests/php/FixR119Test.php` (render), `scripts/computed-route/tests/fix-R119-sending-words.test.mjs` (reader and Fill).
- **Layout.** From a 560px-wide form (a container query, not the viewport) `.sgs-form__inner` and `.sgs-form-step` are a six-track grid. Every child spans the whole row by default (a zero-specificity `:where()` rule), so a heading, text, a container of fields or a button never shrinks to one track; a field's half or third width and a block's own column setting win (`plugins/sgs-blocks/src/blocks/form/style.css`).
- **Narrow forms and row gap.** Under a 400px-wide form (container query) the actions row stacks and its buttons stretch to full width unless the block's `stretchButtonsNarrow` is false (default true; the form root then carries `sgs-form--no-narrow-stretch`); `submitAlign` places the button. A form that sets `gap` carries `sgs-form--has-gap`, and `.sgs-form__inner` inherits that gap for its field rows (unset keeps the spacing-30 default).

### Multi-Step Behaviour

When the form contains `sgs/form-step` inner blocks:
- Progress bar renders at the top showing step labels and completion
- "Next" / "Previous" navigation buttons between steps
- Validation runs per-step before advancing (don't surprise users with errors on submit)
- Step state persisted in `sessionStorage` (survives page refresh)
- Review step (if present) shows all entered data with "Edit" buttons per section
- Progress fill: `progressFill` `current` (default) fills by the step being shown, `(currentStep + 1) / totalSteps`, so step 1 of 5 shows 20%; `completed` fills by finished steps, `currentStep / (totalSteps - 1)`, 0% on step 1 and 100% on the last (`src/blocks/form/view.js::progressFraction`; the same fraction feeds `aria-valuenow`).
- Completed step marker: completed steps take the active step's look by default. `stepNumberCompletedBackground` and `stepNumberCompletedColour` (empty = same as active) restyle the bubble of a passed step; `stepCompletedIcon` `number` (default) or `tick` swaps the numeral for a check mark (an `aria-hidden` inline SVG, shown by `src/blocks/form/style.css::.sgs-form__progress-steps--tick`), the step name staying in the button's `aria-label`.
- Space above the buttons row: `actionsTopPadding` (per device, empty = the stylesheet's 1rem) prints `padding-top` on `.sgs-form__actions` and the `--sgs-form-actions-space` property the sticky row's off-state reads; a sticky device uses `actionsStickyPadding` instead. `actionsTopMargin` (per device length, empty = 0) prints `margin-top` on the same row and adds to the fields grid's row gap; `actionsBorderTopWidth` (empty = no line), `actionsBorderTopStyle` (solid, dashed or dotted) and `actionsBorderTopColour` print a top divider, which a sticky device's `actionsStickyBorderColour` line replaces when set. Claimed by the `submit-actions` element's layout padding member. Status: BUILT (`fdbd429b7`, `3f7afca8d`, `a74a23d68`).
- Completed step label: `stepLabelColourCompleted` and `stepLabelFontWeightCompleted` (empty = the not-active label rule) print on `.sgs-form__progress-step.sgs-form__progress-step--completed .sgs-form__progress-step-label`, a class view.js toggles through `data-wp-class--sgs-form__progress-step--completed`; the `step-label-completed` element claims them. Status: BUILT.
- Step buttons: `nextButtonFill` (per device boolean, empty = content width) prints `flex:1 1 0%` on the Next and Submit buttons (`initial` when a device is false); `actionsGap` (per device length, empty = the stylesheet's gap) prints `gap` on `.sgs-form__actions`; `navIconStrokeWidth` (number, empty = 2) prints `stroke-width` on the button icon svg. Status: BUILT.
- Sticky buttons row: `actionsSticky` (per device, empty = off everywhere) makes `.sgs-form__actions` `position: sticky; bottom: 0; z-index: 5` on the devices where it is true; `actionsStickyBackground`, `actionsStickyBorderColour` (1px top line), `actionsStickyPadding` (per-device box), `actionsStickyShadow` / `actionsStickyShadowColour` and `actionsStickyBleed` (negative side margin so the row spans a padded card) style it. A device that turns it off resets to the stylesheet's look. While any device is sticky the form gets `scroll-padding-bottom: 6rem` so a focused field is not hidden under the row. All of it is a scoped rule from `src/blocks/form/render.php`, never an inline style.

---

## Field Blocks — Common Attributes

All field blocks share these attributes:

| Attribute | Type | Description |
|---|---|---|
| `fieldName` | string | Machine name: the key the field submits under, e.g. "business_name" (see Submission name) |
| `label` | string | Field label |
| `placeholder` | string | Placeholder text |
| `helpText` | string | Hint text below field |
| `required` | boolean | Is this field required? |
| `width` | string | full | half | third | auto (full below a 560px-wide form; a third-width number box stays three across from 300px; auto takes no span, so a grid of its own inside the form places the field) |
| `labelStyle` | string | visible | hidden: shown above the field or read by screen readers only (number and file fields; a hidden label leaves no floating-label room and shows the placeholder) |
| `conditionalField` | string | Field name to watch for conditional display |
| `conditionalOperator` | string | equals | not_equals | contains | greater_than | is_empty |
| `conditionalValue` | string | Value to compare against |

### Submission name

Every field submits under one name, from `plugins/sgs-blocks/includes/forms/field-render-helpers.php::field_submission_name`, which every `form-field-*` render.php calls: `fieldName` cleaned by `sanitize_key()` and used as written; else the label's slug ("Enquiry type" submits as `enquiry-type`, cut to 48 characters); else `field-` plus the field's unique id number. A derived name never repeats one already used in the same form (a second unnamed "Email" field is `email-2`), so two unnamed radio or tile groups never merge, and it never takes an explicit `fieldName` any field of that form holds: an unnamed "Email" field rendered before a field named `email` submits as `email-2`, and the named field keeps `email`. Uniqueness is per form render, not per request (`includes/forms/field-name-scope.php`: an `sgs/form` block opens a naming scope on `render_block_data`, reserving every explicit `fieldName` among its descendants at any depth, and closes it on `render_block_sgs/form`), so one form rendered twice on a page (a pattern preview, a query loop) gives both copies the same names; a field rendered outside any form claims from one base scope. Every name passes the key pattern `Form_Rest_Submission::validate_fields` accepts (`[A-Za-z0-9_-]`, up to 64 characters), suffixes included: a composite field passes the length of the longest suffix it appends (`field-name-scope.php::field_name_suffix_reserve`, 9 for an address field's `-postcode`), so its explicit name is cut to 55 characters and its derived base leaves the same room plus a `-NNN` counter. A list control (checkboxes, multi-select tiles) is named `<name>[]` and the form runtime (`src/blocks/form/view.js::submitForm`) sends it as a list under `<name>`; an address field's parts submit as `<name>-line1`, `<name>-postcode` and so on, and the postcode lookup box, when shown, submits the postcode. A file never travels in the fields: the file input is named for validation, the runtime skips its file object, and the attachment ID goes in `fileIds` from the upload carrier, which has no name. The stored row keeps each value under its name; the owner email and the submissions screen show the label the saved form holds for that name (`Form_Submission_Labels`), falling back to the name title-cased (`enquiry-type` reads "Enquiry Type"), which is also what the personal-data export (`Form_Privacy`) shows; the label's exact text is not stored with the submission. A conditional field's `conditionalField` is cleaned the same way, so it matches the watched field's name. Proof: `php plugins/sgs-blocks/tests/php/run-form-field-names-standalone.php` (every field block on disk, rendered with no `fieldName`; a 60-character address `fieldName` with and without the lookup box; an explicit name beating an earlier derived one inside a form step; the same form rendered twice and a form nested in another) and the "submitted field keys" cases of `tests/js/form-runtime-behaviours.test.js`.

### Conditional Logic

When `conditionalField` is set, the field is hidden by default and shown only when the condition is met. Handled client-side via `viewScriptModule` watching field values. Multiple conditions supported (all must be true = AND logic).

A heading, text or container inside the form takes the same condition from the conditional visibility extension's form-answer rule (FR-4-14), so a step's copy can follow an answer.

Example: Show "VAT Registration Number" field only when "Business Type" is not "Sole Trader".

---

## Specific Field Blocks

### Visual Tile Selector (`sgs/form-field-tiles`)

The visual tile selector inspired by the Indus Foods V2 trade application mockup — used for product categories, cuisines, services, etc.

**Additional attributes:**
- `tiles` — array of { value, label, description, icon, iconSource, source, alt, decorative, fit } objects: `source` is a Spec 49 Source object, printed through the `tile` item slot (`block.json::supports.sgs.mediaElements`)
- `multiSelect` — boolean (select multiple tiles)
- `columns` — 2 | 3 | 4 (desktop, always 2 on mobile)
- `selectedStyle` — border | background | checkmark

**Render:** Grid of clickable cards. Selected tiles show accent-colour border + checkmark. A single-select field submits one value; a multi-select field submits a list (see Submission name). Each tile is a `<label for>` its input, so the browser itself checks the input on a click of the tile, a click of the input or Space on the focused input; `src/blocks/form/view.js::syncTiles` runs on the bubbling `change` and mirrors `sgs-form-tile--selected` on every tile of the group. A required multi-select group needs at least one tick (FR-4-13); a required single-select group keeps native `required`.

### File Upload (`sgs/form-field-file`)

**Additional attributes:**
- `allowedTypes` — array of MIME types or extensions offered by the file chooser (default: images, PDF, `.doc`, `.docx`). The server accepts JPEG, PNG, GIF, WebP, PDF and Word, whatever a form offers (`Form_Upload::get_allowed_mime_types`, filter `sgs_form_allowed_mime_types`)
- `maxSize` — max file size in MB (default: 10)
- `maxFiles` — max number of files (default: 1) — **not built**
- `uploadText` — drag-and-drop area label
- `zoneStyle` — dashed (default) | panel: a 1px dashed panel holding the prompt, the help line and a Choose file cue, the size limit kept for screen readers | native: the browser's own file input, styled by the form's field settings, with `fileLabelBorderColour` / `fileLabelBackgroundColour` painting it
- `sgs/form-field-textarea` `counterPlacement` — below (default) | inside: the character counter sits at the box's bottom right, with room reserved under the text; `counterFontSize` (per device) and `counterColour` style it
- `sgs/form-field-textarea` `inputMinHeight` (per device, a length or bare px), `inputPadding` (per-device box) and `inputLineHeight` (a number, length or `normal`) style the text box itself as a scoped rule on the field's uid class; all empty by default, so the form-level field settings decide. With the counter inside the box the stylesheet keeps its own bottom padding for the counter, so a custom bottom padding does not apply there.
- The form's styles are four sheets, each a handle. `sgs-form-field-style` (`src/blocks/form/field-sheet/style.css` with `field-features/style.css`, about 17 KB built) holds what every field needs: the field wrapper, input, label, help text, required mark, radio and checkbox options, consent, the small boxes' table headings, validation and error states and floating labels. `sgs-form-tiles-style` (`tiles-sheet/`, about 4.4 KB) is the tile selector and `sgs-form-file-style` (`file-sheet/`, about 3.2 KB) the upload zone, each depending on the field sheet. `sgs-form-style` (`style.css` with `saved-progress/style.css`, about 12 KB) is the form's own layout, steps, progress bar, buttons, messages and review, and depends on the field sheet, so the field rules always print first. Every `sgs/form-field-*` block declares the field sheet (`sgs/form-field-tiles` and `sgs/form-field-file` their own sheet as well) and `sgs/form` declares its own and the field sheet, so a field placed outside an `sgs/form` loads only the field sheet (plus its own family's) and looks as it does inside one, and a page with a form loads the same rules as one 37 KB sheet did (`plugins/sgs-blocks/includes/class-sgs-blocks.php::register_form_sheets` registers the three handles); `textarea.sgs-form-field__input` is `display: block`, so a textarea's field wrapper is the input's height plus the label space (Spec 02 FR-2-31)
- `sgs/form-field-checkbox` `optionPresentation` — `plain` (default, the bare row) | `card`: each option row becomes a box with `rowBackground`, `rowBorderWidth` / `rowBorderStyle` / `rowBorderColour` / `rowBorderRadius`, `rowPadding` (per-device box) and `rowGap`, and the native checkbox is drawn as a custom box (`appearance: none`, visible focus ring) sized by `boxSize`, rounded by `boxRadius` and filled by `boxColourChecked` when ticked. The input stays the real, accessible control. Scoped rule from `src/blocks/form-field-checkbox/render.php`; box styles in `src/blocks/form/field-sheet/style.css::.sgs-form-field--option-card`. `optionRowMinHeight` (checkbox and consent) sets the option row's minimum height; empty keeps the 44px touch-target floor.
- `buttonLabel` — the panel look's button text (empty reads "Choose file")

**Processing:** Files uploaded via REST endpoint (`POST /sgs-forms/v1/upload`) to WordPress media library (or configurable private directory). Returns attachment IDs stored with the submission.

### Number (`sgs/form-field-number`)

**Additional attributes:** `min`, `max`, `step`, and for boxes laid out as a small table (a prescription's SPH / CYL / AXIS): `columnHeading` (a short heading above the box, set on the first row) and `rowHeading` (a short heading in a 32px gutter to the left, set on the first box of each row). Both are visual only; the label stays the accessible name. Row-headed boxes sit 8px apart with no spinner arrows (`plugins/sgs-blocks/includes/forms/field-render-helpers.php::field_headings`).

### Address (`sgs/form-field-address`)

**Additional attributes:**
- No postcode-lookup setting: customers type their address (Spec 27 FR-30-23).
- `fields` — which sub-fields to show (line1, line2, city, county, postcode, country)

### Consent (`sgs/form-field-consent`)

**Additional attributes:**
- `consentType` — terms | gdpr | marketing
- `consentText` — RichText (supports links to privacy policy, terms pages)
- `required` — always true for terms/gdpr, optional for marketing

---

## Form Processing Engine

### Submission Flow

```
1. Client-side validation (per-step and on submit)
2. Honeypot check (hidden field must be empty)
3. Nonce verification
4. Rate limit check (transient-based, per IP)
5. Server-side sanitisation and a 64 KB cap per value (all fields); per-field rules on the server are **not built** (see Not built)
6. File upload processing (if any)
7. Payment processing (if enabled) — Stripe Payment Intent (**not built**; this step is skipped)
8. Store submission in database
9. Email the owner notification and, when switched on, the submitter's confirmation (`Form_Mailer`), then fire the optional N8N event
10. Return success response (message or redirect URL)
```

### REST API

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/sgs-forms/v1/submit` | Public (nonce) | Submit form. `fileIds` needs the matching `fileTokens`; one that does not match refuses the form with `file_not_recognised` |
| POST | `/sgs-forms/v1/upload` | Public (nonce) | Upload file. Answers with its `id` and a `token`, the proof that this visitor uploaded it (`Form_Upload::token`): IDs count upwards, so an ID alone would let anyone send somebody else's file |
| GET | `/sgs-forms/v1/submissions` | Anyone FR-4-20 lets in | List submissions with filters |
| GET | `/sgs-forms/v1/submissions/{id}` | Anyone FR-4-20 lets in | Single submission detail |
| DELETE | `/sgs-forms/v1/submissions/{id}` | Admin | Delete submission (GDPR) |
| GET | `/sgs-forms/v1/export/{formId}` | Anyone FR-4-20 lets in | CSV export of submissions |

---

## Database Schema

### `{prefix}sgs_form_submissions`

| Column | Type | Description |
|---|---|---|
| `id` | BIGINT(20) AUTO_INCREMENT | Primary key |
| `form_id` | VARCHAR(100) | Form identifier (matches block attribute) |
| `data` | JSON | All field values as key-value pairs |
| `files` | JSON | Array of attachment IDs |
| `payment_status` | VARCHAR(20) | none, pending, paid, refunded (columns exist; every row stores `none` until payment collection is built) |
| `payment_amount` | DECIMAL(10,2) | Amount charged (not built) |
| `stripe_payment_id` | VARCHAR(255) | Stripe Payment Intent ID (not built) |
| `ip_address` | VARCHAR(45) | Submitter IP |
| `user_agent` | VARCHAR(500) | Browser user agent |
| `user_id` | BIGINT(20) | WordPress user ID (if logged in) |
| `status` | ENUM('new','read','replied','archived','spam') | Submission status |
| `notes` | TEXT | Admin notes on this submission |
| `created_at` | DATETIME | |

---

## Admin Interface

### Submissions View

**SGS > Form submissions** (`admin.php?page=sgs-form-submissions`, directly below Forms; who sees it is FR-4-20), with a count of unread submissions beside the menu item. Code: `plugins/sgs-blocks/includes/forms/class-form-submissions-admin.php` (screens and actions), `class-form-submissions-table.php` (the list), `class-form-submission-store.php` (every read, write and delete of a stored submission, shared with the REST routes and the privacy eraser), `class-form-submission-labels.php` (the saved form's own field and option labels, shared with the owner email).

- List: who it is from (name and email), form, number of files, status, date. Views by status; "All" leaves out archived and spam. Filters by form and date range, and a search of the answers.
- Bulk actions: mark as new, read, replied or spam, archive, delete permanently (administrators only). An action runs only from its Apply button: Enter in the search, date or page box never runs one. "Export this list (CSV)" downloads whatever the filters show; a value a spreadsheet would run as a formula is written as text.
- One submission: every answer under the label the visitor saw, file downloads (`Form_Download`, capability and nonce checked), status, private notes, "Reply by email", the IP address and browser. Opening a new submission marks it read.
- Deleting a submission, here or through the REST route or the privacy eraser, also deletes its uploaded files.

Settings > SGS Forms (`class-form-admin.php`) holds the webhook address, who can see submissions (FR-4-20) and how long they are kept (FR-4-21).

### GDPR Compliance

- **Data export:** Hooks into WordPress personal data exporter (`wp_privacy_personal_data_exporters`). Exports all submissions matching a given email address.
- **Data erasure:** Hooks into WordPress personal data eraser (`wp_privacy_personal_data_erasers`). Deletes or anonymises submissions matching a given email.
- **Retention:** automatic deletion after a period set per site and per form, off by default (FR-4-21).

---

## Notification Architecture

Every email goes through `wp_mail()`, which FluentSMTP sends over the client's own mailbox (`.claude/dev-setup.md` §Site email). After a submission is stored, `plugins/sgs-blocks/includes/forms/class-form-mailer.php::send_notifications` sends through `plugins/sgs-blocks/includes/mail/class-sgs-mailer.php::send` (HTML in the shared template plus a plain-text part):

- **Owner notification:** to the form's `notifyEmail`, else the Site Info email, else `admin_email` (`Sgs_Mailer::owner_recipient`). Subject "New form submission: <form name>" or the form's own, every submitted field, escaped, under the form's own labels (`Form_Submission_Labels`), a link to the submission in wp-admin, `Reply-To` the submitter's email field when it is valid. Uploaded files are attached under the visitor's own file names, up to 15 MB in total; a file past that is named in the email as not attached. When the mail service refuses a message with attachments it is sent again without them.
- **Confirmation:** only when `confirmationEmail` is on and the submission has a valid email field; `confirmationSubject`, `confirmationHeading` and `confirmationMessage`, or their defaults, with the answers and a button when the form adds them. `Reply-To` is the owner recipient.
- **Header injection:** `Form_Processor::sanitise_fields` blanks any email-named value holding a line break (core `sanitize_email()` would rebuild `a@b.com Bcc: x@y.com` as the valid-looking `a@b.comBccxy.com`), and `Sgs_Mailer` refuses CR/LF in a recipient or `Reply-To`.
- **Template:** `Sgs_Mail_Template::wrap` uses WooCommerce's email header, footer and CSS inliner when WooCommerce is active, else `plugins/sgs-blocks/includes/mail/templates/email.php` (FR-4-19: the site's own look, changed on SGS > Emails). With the site's styles switched on (FR-4-16) every email, WooCommerce's and SGS's, takes the site's fonts, button, colours and lines; each WooCommerce customer email can carry its own opening wording (FR-4-17).

The choice-flow email terminal (Spec 43 FR-43-4) goes through the same path. PECR: confirmations and owner notifications are service messages while they carry no promotional copy.

**Optional automation event.** When a site sets `sgs_n8n_webhook_url`, `Form_Processor::send_webhook` also POSTs the submission there for CRM rows, Slack or follow-ups. It is never the email path:

```json
{
  "form_id": "trade-application",
  "submission_id": 42,
  "submitted_at": "2026-02-12T14:30:00Z",
  "site_url": "https://example.co.uk",
  "fields": { "name": "Priya Sharma", "email": "priya@bombaykitchen.co.uk", "business_type": "Restaurant" },
  "files": [ { "name": "fhrs-certificate.pdf" } ]
}
```

Regression check: `php plugins/sgs-blocks/tests/php/run-form-mailer-standalone.php` (includes a check that the real sanitiser blanks a line-break email and goes red without the guard).

---

## Example: a multi-step trade application

```
sgs/form (formId: "trade-application")
├── sgs/form-step (title: "Your business")
│   └── field blocks: name, email, business type (sgs/form-field-tiles)
├── sgs/form-step (title: "Your needs")
│   └── field blocks: products, volumes, delivery address
├── sgs/form-step (title: "Review and consent")
│   └── sgs/form-review, sgs/form-field-consent
```

This gives a multi-step flow with a progress bar, a visual tile selector and a review step, using standard Gutenberg blocks.

---

## Not built

These items are specified above and have no implementation yet. Each stays in the spec as a future feature; none is scheduled.

| Item | Status |
|---|---|
| Payment collection (`paymentEnabled`, `paymentAmount`, `paymentDescription`, submission-flow step 7, Stripe Payment Intent) | Not built. The `payment_*` and `stripe_payment_id` columns exist and hold `none` / null. |
| Address-lookup provider | Not built; no lookup setting exists on `sgs/form-field-address` (Spec 27 FR-30-23). |
| Multi-file upload cap (`maxFiles` on `sgs/form-field-file`) | Not built. |
| Per-field rules on the server (submission-flow step 5: `required`, the field's pattern, FR-4-5's `maxLength`) | Not built. `plugins/sgs-blocks/includes/forms/class-form-rest-submission.php::handle_submit` receives only a name-to-value map, with no per-field settings, so it sanitises each value (`plugins/sgs-blocks/includes/forms/class-form-processor.php::sanitise_fields`) and caps it at 64 KB (`plugins/sgs-blocks/includes/forms/class-form-rest-api.php`). Every per-field rule is enforced in the browser only. Enforcing them needs the form's field settings on the server (found by Track F's closing council, 2026-10-22). |

## Control gap requirements

- **FR-4-1 — A long uploaded file name stays inside its box.** The file preview, its error, the field and the review step's values wrap long unbroken text (`overflow-wrap: anywhere`, `min-width: 0`). *Done when:* `npx wp-scripts test-unit-js tests/js/form-file-wrap.test.js` passes and live at 375 a 120-character file name causes no horizontal overflow.

  Status: built (498bac11c). Proof: `npx wp-scripts test-unit-js tests/js/form-file-wrap.test.js` passes. Live (2026-10-20, canary): a 120-character file name causes no overflow on the upload and review steps at 375, 768 and 1440.

- **FR-4-2 — Option tiles and choice-flow options show a description line with its own controls.** `sgs/form-field-tiles` gains a description per tile, copied from `sgs/choice-flow-question`'s option description (a plain-text field capped at 140 characters, shown under the label inside it, so it is part of the accessible name); both blocks gain typography and colour controls for the description, and tiles for the label too. *Done when:* `vendor/bin/phpunit --filter "FormFieldTilesDescriptionTest|ChoiceFlowQuestionDescriptionTest"` passes.

  Status: built (498bac11c, manifest and gate fixes 12a7ca3f8). Proof: `php vendor/phpunit/phpunit/phpunit --filter "FormFieldTilesDescriptionTest|ChoiceFlowQuestionDescriptionTest"` passes. Live (2026-10-20, canary): option and tile descriptions print at 14px in their colour at 375, 768 and 1440, an empty one prints nothing, and each option's accessible name includes it; the choice flows show it in the editor canvas; the form's canvas shows its storage card, so tile descriptions were not seen there. Override (2026-10-20, mamas-test): the showcase choice flow's unset option description computes 14px at 375, 768 and 1440, and `optionDescriptionFontSize` `{desktop: 22, tablet: 19, mobile: 17}` computes 22px, 19px and 17px (temporary pages 82 and 84, deleted).

- **FR-4-3 — A field can carry its own validation messages.** `msgRequired`, `msgInvalid`, `msgTooLong` on the field blocks print as `data-sgs-msg-required|invalid|toolong` (`includes/forms/field-render-helpers.php::field_message_attrs`); the browser shows them (`src/shared/field-errors.js`: a missing value uses `required`, too long uses `toolong`, every other validity failure uses `invalid`). The server checks payload shape only, so the messages are browser-side. *Done when:* `php plugins/sgs-blocks/tests/php/run-form-field-features-standalone.php` and `npx wp-scripts test-unit-js tests/js/form-custom-messages.test.js` (in `plugins/sgs-blocks/`) pass. A message clears as the visitor corrects the field: `input` and `change` re-check a marked control, removing its message and `aria-invalid` once it passes; a radio group, checkbox group or address sub-field shows its message in the field wrapper's error line, and a required tile group also rings its unpicked tiles (`src/shared/field-errors.js`, `tests/js/form-error-state.test.js`).

  Status: built (201390c26, b1e3e8cff), live-verified 2026-10-22 on indus-test (deploy 170797cec, draft page 231) at 375, 768 and 1440. Proof: `php plugins/sgs-blocks/tests/php/run-form-field-features-standalone.php` and `npx wp-scripts test-unit-js tests/js/form-custom-messages.test.js` passes.

- **FR-4-4 — A text-like field's label can float inside the box or stay above it.** `floatingLabel` (default on) and `floatingLabelPosition` (`above` default, `inside`); a static label keeps the form's label typography (its defaults sit at zero specificity and the floating rules skip it). *Done when:* the runner above and `npx wp-scripts test-unit-js tests/js/form-static-label-css.test.js` pass. A floating label rests where the typed text starts: when the form sets `fieldPadding` with a left side, the label's left is that padding plus the left border (`--sgs-form-label-rest-left`, per device, printed by `render.php`); else 1rem.

  Status: built (201390c26, b1e3e8cff, 114554977, ec0d3fa92), live-verified 2026-10-22 on indus-test (deploy 170797cec, draft page 231) at 375, 768 and 1440. Proof: `php plugins/sgs-blocks/tests/php/run-form-field-features-standalone.php` and `npx wp-scripts test-unit-js tests/js/form-static-label-css.test.js` passes.

- **FR-4-5 — A text or textarea field can cap its length and a textarea can show a live counter.** `maxLength`, `showCounter`; the counter "N / max" (`field_counter`, `src/blocks/form-field-textarea/view.js`) is not a live region. *Done when:* `npx wp-scripts test-unit-js tests/js/form-field-textarea-counter.test.js` passes.

  Status: built (201390c26, b1e3e8cff), live-verified 2026-10-22 on indus-test (deploy 170797cec, draft page 231) at 375, 768 and 1440. Proof: `npx wp-scripts test-unit-js tests/js/form-field-textarea-counter.test.js` passes.

- **FR-4-6 — A field can set its autofill token.** `autocomplete` (a standard token or a custom token list, validated by `field_autocomplete_value`). *Done when:* the field-features runner passes.

  Status: built (201390c26), live-verified 2026-10-22 on indus-test (deploy 170797cec, draft page 231) at 375, 768 and 1440. Proof: `php plugins/sgs-blocks/tests/php/run-form-field-features-standalone.php` passes.

- **FR-4-7 — A field can set its on-screen keyboard.** `inputmode`, checked against `field_inputmodes()`. *Done when:* the field-features runner passes.

  Status: built (201390c26), live-verified 2026-10-22 on indus-test (deploy 170797cec, draft page 231) at 375, 768 and 1440. Proof: `php plugins/sgs-blocks/tests/php/run-form-field-features-standalone.php` passes.

- **FR-4-8 — A field can start with a value or a tick, and take its value from a link.** `defaultValue` (text-like and select; a select default only when it is one of its options, `field_select_default`), `defaultChecked` and option `checked`; `valueFromParam` prints `data-sgs-value-param` (the server never reads the query string). The editor canvas previews the default value, tick, label style and counter (`src/components/form-field-preview.js`). *Done when:* the field-features runner passes.

  Status: built (201390c26, b1e3e8cff), live-verified 2026-10-22 on indus-test (deploy 170797cec, draft page 231) at 375, 768 and 1440. Proof: `php plugins/sgs-blocks/tests/php/run-form-field-features-standalone.php` passes.

- **FR-4-9 — A form can save progress in the browser and restore it.** `savedProgress`, `savedProgressLabel` ("Saves as you go"), `savedProgressSavedLabel` ("Progress saved"), `savedProgressDotColour` on `sgs/form`; every field except file, hidden and honeypot fields, and the step, go to `localStorage` under `sgs-form-progress:<path>:<form id>:<copy>` (`src/blocks/form/saved-progress.js`), restored with the notice, cleared on a successful submit and never written again on that page (Ruling 4). *Done when:* `npx wp-scripts test-unit-js tests/js/form-runtime-behaviours.test.js` and `php plugins/sgs-blocks/tests/php/run-form-runtime-render-standalone.php` pass.

  Status: built (7c71007e7; no write after submit 8d84c2949), live-verified 2026-10-22 on indus-test (deploy 170797cec, draft page 231) at 375, 768 and 1440. Proof: `npx wp-scripts test-unit-js tests/js/form-runtime-behaviours.test.js` and `php plugins/sgs-blocks/tests/php/run-form-runtime-render-standalone.php` passes.

- **FR-4-10 — A field can take its value from a link parameter.** `src/blocks/form/field-from-link.js` applies `?<param>=<value>` to a field carrying `data-sgs-value-param`: text as plain text held to the field's own `maxlength`, a select or radio only on a case-insensitive match with one of its own options; a link value wins over restored progress. *Done when:* the form-runtime Jest test passes.

  Status: built (7c71007e7; maxlength cap 8d84c2949), live-verified 2026-10-22 on indus-test (deploy 170797cec, draft page 231) at 375, 768 and 1440. Proof: `npx wp-scripts test-unit-js tests/js/form-runtime-behaviours.test.js` passes.

- **FR-4-11 — The review step shows one card per step with an Edit button and its own intro, styled from the inspector.** `sgs/form-review` gains `intro`, `showEditLinks`, `editLabel` and the card's background, border colour, style, width, radius, padding, title typography and row label and value colours, each colour flat or gradient (`src/blocks/form/review-cards.js`; Edit is a button naming its section that moves focus to the step heading). Each row's label is the question's own label (group legend, field label or `aria-labelledby`, never an option's label) with the required marker removed, and a field hidden or disabled by conditional logic is left out. The rows' columns, gaps and label-over-answer layout, the cards' gap and top space, and the Edit pill's colours, border, padding and type are settings too. *Done when:* `php plugins/sgs-blocks/tests/php/run-form-review-card-standalone.php` and the form-runtime Jest test pass.

  Status: built (7c71007e7, b1e3e8cff, 07022a448, 9761cc058), live-verified 2026-10-22 on indus-test (deploy 170797cec, draft page 231) at 375, 768 and 1440. Proof: `php plugins/sgs-blocks/tests/php/run-form-review-card-standalone.php` and `npx wp-scripts test-unit-js tests/js/form-runtime-behaviours.test.js` passes.

- **FR-4-12 — Choice tiles take a fill, a chosen look and a starting selection; the required mark can be hidden; a standalone text field carries its own look and a leading icon.** `sgs/form-field-tiles`: `tileBackgroundColour`, `tileSelectedBackgroundColour`, `tileSelectedBorderColour`, `tileSelectedBorderWidth` (a length; empty keeps the stylesheet's 3px of the checkmark and border styles), `tileSelectedOffset` (`{x,y}` lengths that may be negative, printed as the `translate` property, so a tile hover move sets the chosen tile's move rather than adding to it), `tileSelectedShadow` / `tileSelectedShadowColour` (scoped to the field's uid class, printed after the stylesheet's `selectedStyle` rules so a set value wins) and `defaultValue` (the value of the tile to start chosen, a comma list on a multi-select field; the label gets `sgs-form-tile--selected` and the input `checked`). `sgs/form`: `requiredMarkHidden` (per device, prints `display:none` on `.sgs-form-field__required`; the input keeps `required` and `aria-required`). `sgs/form-field-text`: the form's own `fieldBackground`, `fieldBorderWidth`, `fieldBorderStyle`, `fieldBorderColour`, `fieldBorderRadius`, `fieldShadow` / `fieldShadowColour`, plus `leadingIcon` (Lucide slug), `leadingIconColour` (or `leadingIconColourGradient`, a CSS gradient painting the icon's stroke) and `leadingIconSize`, printed by `includes/forms/field-own-style.php` for a field outside an `sgs/form` such as a search box. The tile font settings (`tileLabelFont*` on the field and on the form) print at two classes above the stylesheet's zero-specificity defaults and apply; the one rule that outranks them is the chosen-tile bold of the `background` style. All defaults are empty and print nothing. *Done when:* `vendor/bin/phpunit --filter FormShopLookTest` passes.

  Status: built on branch `feature/a-form-shop` and `m-chips` (chosen tile width and offset), not yet live-verified.

- **FR-4-13 — Label marks, the upload zone, the review Edit pill and tick-several groups follow the draft.** `sgs/form`: `optionalText` (the tag's text, empty meaning "Optional"; the tag shows only on a field that switches it on with its own `optionalTag` boolean, "Show the Optional tag", off by default and ignored when the field is required; it is added to every field block that prints a label by declaring `optionalTag` in its block.json, and `src/blocks/extensions/form-optional-tag.js` finds those blocks by that attribute for the inspector toggle and the canvas preview; the tag is printed as `.sgs-form-field__optional` by `includes/forms/field-render-helpers.php::field_optional_tag`, which reads the text from the open form's render scope in `field-name-scope.php`; the checkbox and tiles legends print it too), `requiredMarkGap` (per device; `margin-inline-start` on the required mark and the optional tag, whose stylesheet default is a zero-specificity `0.25em` and the markup carries no literal space), `optionalColour` and the `optional*` typography family. Upload zone: `sgs/form-field-file` gains `hintText` (plain text; empty keeps the generated "Max N MB"), `zoneIcon` (a Lucide slug, drawn in `.sgs-form-field__file-icon`) and `zoneLayout` (`column` default, `row` puts the icon beside the prompt and hint, the dashed look only); `sgs/form` gains `fileLabelPadding`, `fileLabelBorderWidth`, `fileLabelBorderStyle`, `fileLabelBorderRadius`, `fileLabelGap`, `fileIconBoxSize`, `fileIconSize`, `fileIconBackground`, `fileIconColour` and `fileIconRadius`, whose stylesheet defaults sit in `:where()`. `sgs/form-review`: `editButtonMinHeight` (per device; the Edit pill's 44px minimum is a zero-specificity default, so a set height wins). A required checkbox group and a required multi-select tiles group carry `data-sgs-group-required` on the fieldset and `aria-required` on each box, with no `required` on any input: `src/shared/field-errors.js::syncGroupRequired` marks the first box invalid until one is ticked (its own `data-sgs-msg-required` copy, else the default) and re-runs on every change, so step validation and submit agree on "at least one"; a radio group keeps native `required`. The submit endpoint does not validate required fields, so there is no server-side rule to change. `src/blocks/form/review-cards.js` falls back to `aria-label`, `data-label`, a lone checkbox's own words (shortened to 40 characters, answered Yes or No ticked or not, as the draft's review does), then the humanised input name when a field prints no label, drops the optional tag from the question, and skips a step that is `hidden` or whose inputs are all disabled. All defaults print nothing. *Done when:* `php plugins/sgs-blocks/tests/php/run-form-round3-standalone.php` and `run-form-review-card-standalone.php` pass and a live trade-application form shows the tag, the zone and a one-box group at 375 and 1440.

  Status: built in the working tree (Round 7 group g3), not yet deployed or live-verified.

- **FR-4-14 — The consent text takes its own colour; the form's button look and conditional heading have open gaps.** `sgs/form` `consentColour` (a colour, empty inherits the form's text colour) paints the consent text (`.sgs-form-field__consent-text`) through `plugins/sgs-blocks/src/blocks/form/render.php` (`sgs_text_decls( $attributes, array( 'base' => 'consentColour' ) )`, beside the `consent*` typography family). The applier reads it from the draft's consent text (Spec 48 FR-48-94); the setting record of `sgs/form` now holds it; the applier dry run that would confirm no `no-setting` row is left has not been re-run. *Done when:* `node --test scripts/computed-route/tests/apply-form-tiles.test.mjs` passes and a form with `consentColour` set prints that colour on the consent text at 375, 768 and 1440.

  Status: built (`7f992a00d`, `4d5a62316` and `c53b995e1`, on main, reseeded and published), not yet live-verified on a client form. The Next, Previous and Submit buttons each declare their own look (`next*`, `prev*`, `submit*`: text, background and gradient, border colour, style, width and radius, padding, shadow, lift, each with a hover state) read by `includes/helpers-button-style.php`, with controls in `src/blocks/form/FormButtonShapeControls.js`; a Next button with no look set gets the primary colour pair and the site's button text size. Any block inside a form (a heading, text or container) can show or hide on a form answer through the form-answer condition of the conditional visibility extension (`sgsConditionFormField`, `sgsConditionFormOperator`, `sgsConditionFormValue`, Spec 02 extensions; `includes/conditional-field.php::conditional_data_attributes` is the one source of the `data-conditional-*` output, shared with the field blocks) and the form's `plugins/sgs-blocks/src/blocks/form/view.js::applyConditionalLogic` drives it.

- **FR-4-15 — Floated label colour and offset, and a tile hover shadow, are settings.** `sgs/form` `labelFloatedColour` (resolved with `sgs_text_decls` in `plugins/sgs-blocks/src/blocks/form/render.php`) paints a floated label, and `labelFloatedOffset` prints `--sgs-form-label-floated-top`, read by `src/blocks/form/field-sheet/style.css` and `src/blocks/form/field-features/style.css` for every floating variant. `sgs/form-field-tiles` `tileHoverShadow` and `tileHoverShadowColour` paint a tile's hover shadow. All are empty by default and print nothing.

  Status: built and live-verified 2026-11-08 on indus-test (framework `08c04900a`). *Done when:* an empty setting prints nothing and a set one computes the chosen value at 375, 768 and 1440.

- **FR-4-16 — A site can switch on its own styles for every email.** Option `sgs_email_site_styles` (`yes` or `no`, default `no`; checkbox "Use the site's styles in emails" on WooCommerce > Settings > Emails beside the template colours). Off, the email CSS is WooCommerce's own and each email's HTML is unchanged (the one exception is FR-4-18's code rule). On, `plugins/sgs-blocks/includes/mail/class-sgs-email-site-styles.php::filter_styles` appends the site's rules to `woocommerce_email_styles`, after `Sgs_Woocommerce_Email_Contrast`, from `plugins/sgs-blocks/includes/mail/class-sgs-email-site-tokens.php::from_sources`. The reader resolves every `var(--wp--...)`, `var:preset|x|y`, colour role, `rem` and `clamp()` to a literal, validates each value (colour, length, weight, font name, font file, shadow) and leaves out one that fails, so WooCommerce's value stays. Sources, each falling back to the next: the primary button preset (`settings.custom.buttonPresets.primary`), then `styles.elements.button`, then WooCommerce's; text, heading and link colours, fonts, heading weight and line height from `styles`; card colour from the `surface-alt` role else the site background; muted text from `text-muted`, line from `border-light` else the text colour at 20% on the card; link, heading and muted colours under 4.5:1 on the card fall back to the text colour. Optional per-site overrides sit under `settings.custom.email`: `outerBackground`, `cardBackground`, `cardRadius`, `cardBorderWidth`, `cardBorderColour` and `cardBorderStyle` (the card's own edge, when it differs from the rules inside it), `lineColour`, `lineStyle` (`solid` or `dashed`), `imageRadius`, `headingAlign` (`left` or `center`), `panelBackground`, `buttonBackground` (the button's fill alone: its shape, border and shadow stay the preset's, and its text colour stays when it reads at 4.5:1 on the new fill, else dark or white). The rules cover body and heading fonts (with `@font-face` for theme font files, which survive WooCommerce's CSS inliner in the head `<style>`; clients that block web fonts show the fallback stack), heading weight, line height and alignment, the card, one line colour and style for every rule (WooCommerce's own section dividers, which doubled those rules, are switched off through `woocommerce_email_body_display_section_divider`; a divider anyone else writes into an email stays), thumbnail radius, footer text at 13px in a readable colour, and the button (WooCommerce's `emails/email-button.php` is swapped for `plugins/sgs-blocks/includes/mail/templates/email-button.php` while the switch is on, because the inliner cannot match a style attribute; a theme override stays, and the two paths are compared as real paths so a linked plugin folder still swaps). The filter callbacks hand back a value of the wrong type as it came. *Done when:* `php plugins/sgs-blocks/tests/php/run-email-site-styles-standalone.php` passes (token resolution, fallbacks, rejected values, the contrast fallback, the button fill, the off switch) and the 17 shop emails render with the site's tokens at 600px and 375px.

  Status: built and deployed 2026-11-18 (`3c4afac36`); switched on for one live site, where all 17 of its emails were rendered with the deployed code and sent through the site's own mail route. Proof: the standalone runner; the renders in `E:/sgs-tmp/mamas-register/emails/final`. The checkbox was saved by script and not clicked through in wp-admin.

- **FR-4-17 — Each WooCommerce customer email can carry its own opening wording.** `plugins/sgs-blocks/includes/mail/class-sgs-email-introduction.php` adds an "Introduction" textarea (`sgs_introduction`, empty by default) to the settings screen of every customer email whose template opens with `<div class="email-introduction">`. Filled, it replaces the paragraphs in that wrapper on `woocommerce_mail_content` (so WooCommerce's preview shows it too), reusing the paragraph style the inliner printed, splitting paragraphs on blank lines, passing `wp_kses_post` and filling `{customer_first_name}`, `{order_number}` and `{site_title}` (escaped). A button inside the wrapper (the verify-email link) stays after the new words. Empty means WooCommerce's sentences. Independent of FR-4-16's switch. *Done when:* the same runner passes (filled, empty, no wrapper, placeholders, button kept).

  Status: built and deployed 2026-11-18 (`3c4afac36`); three introductions are saved on one live site and show in its sent emails. The field was saved by script and not clicked through in wp-admin.

- **FR-4-18 — A gift card email prints its code once.** `plugins/sgs-blocks/includes/gift-card/class-gift-card-emails.php::send` puts the code only in the bold `.sgs-gift-card-email__code` block (the line before it is its label), and in the plain-text alternative once. `Sgs_Email_Site_Styles::gift_code_rule` styles the block (centred, 28px, letter-spaced, a 2px dashed border in the site's line colour, neutral grey when the switch is off) and is appended whether or not the switch is on. *Done when:* the same runner passes.

  Status: built and deployed 2026-11-18 (`3c4afac36`); rendered on a mirror with the deployed code at 375 and 600.

- **FR-4-19 — Emails carry the site's branding in light and dark, and an admin can change the look with a live preview.** On a site without WooCommerce every SGS email uses `plugins/sgs-blocks/includes/mail/templates/email.php`: tables and inline styles, 600px at most, full width on a phone. `plugins/sgs-blocks/includes/mail/class-sgs-email-design.php::resolve` starts from the site's own colours, fonts and button (`Sgs_Email_Site_Tokens`) and the logo from Site Info, then applies the choices saved in option `sgs_email_design`; any text colour under 4.5:1 on its background becomes dark or white. Dark rules are printed for apps that read `prefers-color-scheme` (Apple Mail, Outlook on Mac, iOS and Android) and for Outlook.com (`data-ogsc`, `data-ogsb`); Gmail and Outlook on Windows recolour an email themselves, so the logo sits on a plate they leave alone. A WebP or AVIF logo gets a PNG copy, because Outlook shows neither; an SVG cannot be used. SGS > Emails (`class-sgs-email-design-admin.php`, `manage_options`) changes logo, colours, font, corners, alignment and footer, previews a real email of any published form on a computer or a phone in light or dark before saving, sends it as a test to the person looking, and lists what each form sends with a link to its wording. A WooCommerce site keeps WooCommerce's frame, and the screen says so. *Done when:* `php plugins/sgs-blocks/tests/php/run-mailer-standalone.php` and `run-form-mailer-standalone.php` pass, the screen works at 375, 800 and 1440, and a sent email arrives branded.

- **FR-4-20 — A site chooses who can see its form submissions.** Administrators always can. Settings > SGS Forms ticks roles and named people, stored on that site alone (option `sgs_form_access`; `plugins/sgs-blocks/includes/forms/class-form-access.php`). The capability `view_sgs_form_submissions` is worked out on each request through `user_has_cap` and never written into a role, so unticking takes it away at once. It opens the screen, file downloads, the export, statuses, notes and the REST reads; deleting for good stays with `manage_options`. Customers and subscribers are not offered. *Done when:* `php plugins/sgs-blocks/tests/php/run-form-access-retention-standalone.php` passes and a named non-administrator can open the screen and cannot delete.

- **FR-4-21 — Old submissions can delete themselves.** Settings > SGS Forms sets a period for every form and, where wanted, another for one form (option `sgs_form_retention`, off by default; `plugins/sgs-blocks/includes/forms/class-form-retention.php`). A daily event deletes submissions past it with their files, 200 at most per run. A separate tick clears uploads that no submission or shop order holds after 30 days. *Done when:* the same runner passes and a run on a site with an old entry deletes that entry only.
