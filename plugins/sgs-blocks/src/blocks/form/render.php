<?php
/**
 * Server-side render for the SGS Form block.
 *
 * WS-4 (composite wrapper, 2026-06-04): outer wrapper now emitted by
 * SGS_Container_Wrapper::render( ..., 'layout', ... ) so the block inherits
 * sgs/container's full LAYOUT-scope capabilities (align/maxWidth/contentWidth,
 * customWidth, gap, grid/flex, responsive gridTemplateColumns, etc.).
 *
 * The Interactivity API data-* attributes, form ID and
 * store-submissions flags are carried through via the `extra_attrs` opt.
 * The block's own class (sgs-form) rides in `extra_classes`.
 * The interior (progress bar + <form> + success/error messages) is $inner_html.
 *
 * FP-14: explicit discriminators only — never branch on empty($content).
 *
 * NO-INLINE: this block emits zero inline style property declarations. Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check.
 * The wrapper handles base+tier padding/margin scoped internally
 * (paddingTablet/paddingMobile/marginTablet/marginMobile object attrs —
 * box-group contract §B). color/typography/border are block-private
 * (mirrors sgs/container's render.php pattern): extracted from
 * $attributes['style'], emitted into a scoped `<style>` keyed to a
 * content-hash uid CLASS, fed to the wrapper via `extra_classes`. The submit
 * button's colour is a scoped rule on `.uid .sgs-form__button--submit`; the
 * honeypot's off-screen positioning relies solely on the pre-existing
 * `.sgs-form__honeypot` rule in style.css — the div carries only its class.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner block content.
 * @var \WP_Block $block      Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/class-sgs-container-wrapper.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-form-submit-motion.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-button-preset.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-form-own-submit.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-button-icon-circle.php';
require_once dirname( __DIR__, 3 ) . '/includes/forms/field-edge-colour.php';
require_once dirname( __DIR__, 3 ) . '/includes/forms/file-zone-native-border.php';
require_once dirname( __DIR__, 3 ) . '/includes/forms/sent-view.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-border-style.php';
require_once dirname( __DIR__, 3 ) . '/includes/lucide-icons.php';

// CSS-keyword sanitiser — letters + hyphen only (border-style — the only
// free-text keyword sgs/form's declared supports concatenate into scoped CSS;
// fontSize/lineHeight are string values passed straight to
// wp_style_engine_get_styles(), which sanitises them internally).
$form_id   = $attributes['formId'] ?? '';
$form_name = $attributes['formName'] ?? '';

// CPT-linked forms (Phase 1, Spec 42 §2) — when linked, this embed's own
// wrapper/attributes below are NOT used at all; the referenced `sgs_form`
// CPT post's own `sgs/form` block (with its own attrs + InnerBlocks) is
// rendered wholesale via do_blocks(), recursing back into this same
// render.php using the CPT's own authoritative config — the same source
// class-form-rest-submission.php reads for requireLogin/rateLimit (FR-42-8).
// Mirrors modalRef's fail-closed resolution shape
// (Sgs_Block_CPTs::resolve_modal()) but resolves by SLUG, not post ID
// (Spec 42 §2) — do not copy resolve_modal()'s body.
// Resolution is gated on `$form_is_linked` — NEVER on `$form_id` matching a
// real slug alone. Without this gate, the CPT post's OWN internal `sgs/form`
// definition block (which legitimately carries the SAME formId as the slug
// it is published under) would resolve itself and recurse into do_blocks()
// forever — a real "Maximum call stack size" fatal, caught live during
// Phase 1 QA, not a hypothetical. The picker's onChange (edit.js) sets
// formIsLinked on the EMBEDDING block. A definition can hold such a link too;
// the walk below switches off any link back to a form being rendered.
$form_is_linked  = ! empty( $attributes['formIsLinked'] );
$referenced_form = null;
if ( $form_is_linked && '' !== $form_id && class_exists( '\SGS\Blocks\Sgs_Block_CPTs' ) ) {
	$referenced_form = \SGS\Blocks\Sgs_Block_CPTs::resolve_form( $form_id );
}

if ( $form_is_linked && null === $referenced_form ) {
	// Broken reference: formId WAS linked (the picker set formIsLinked=true)
	// but resolve_form() now returns null — the referenced post is
	// trashed/unpublished/deleted. Two-audience degrade (Spec 42 §2,
	// decided): every visitor sees a plain fallback; an edit_sgs_forms
	// holder ALSO sees an actionable editor notice above it. A legacy/
	// never-linked form (formIsLinked false/absent) NEVER reaches this
	// branch — it falls through to the unchanged legacy path below.
	?>
	<div class="sgs-form sgs-form--broken-reference">
		<?php if ( current_user_can( 'edit_sgs_forms' ) ) : ?>
			<p class="sgs-form__admin-notice" role="alert">
				<?php esc_html_e( "This form's reference is broken — go to Forms, find the linked form, and republish it or unlink this block.", 'sgs-blocks' ); ?>
			</p>
		<?php endif; ?>
		<p class="sgs-form__fallback-message">
			<?php esc_html_e( "This form isn't available right now — please contact us instead.", 'sgs-blocks' ); ?>
		</p>
	</div>
	<?php
	return;
}

if ( null !== $referenced_form ) {
	// The saved forms being rendered, outermost first: a link back to one of them would never end.
	global $sgs_forms_rendering;
	$sgs_outer_forms = is_array( $sgs_forms_rendering ) ? $sgs_forms_rendering : array();
	// A link the walk below cannot see or match (typed in another letter case, or inside a saved modal) renders nothing.
	if ( isset( $sgs_outer_forms[ $referenced_form->post_name ] ) ) {
		return;
	}
	$sgs_forms_rendering = $sgs_outer_forms + array( $referenced_form->post_name => true );

	// The saved form's slug IS its identity (Spec 42 §2): the definition's own first sgs/form block, however deeply a
	// box holds it, renders with formId set to the post's slug, whatever its stored Form ID says, so submissions, rate
	// limits and the submit handler's resolve_form() lookup always key on the slug (Form_REST_Submission::find_own_form
	// picks the same block). A link to a different saved form is not the definition's own and renders that form; a link
	// back to a saved form being rendered is switched off. The walk edits the parsed blocks in place, so whatever holds
	// a form renders round it.
	$sgs_named      = false;
	$sgs_open_forms = $sgs_forms_rendering;
	$sgs_name_form  = static function ( array &$blocks ) use ( &$sgs_name_form, &$sgs_named, $sgs_open_forms, $referenced_form ): void {
		foreach ( $blocks as &$definition_block ) {
			if ( 'sgs/form' === $definition_block['blockName'] ) {
				$linked    = ! empty( $definition_block['attrs']['formIsLinked'] );
				$target    = (string) ( $definition_block['attrs']['formId'] ?? '' );
				$elsewhere = $linked && '' !== $target && $referenced_form->post_name !== $target;
				if ( ! $elsewhere && ! $sgs_named ) {
					$definition_block['attrs']['formId']       = $referenced_form->post_name;
					$definition_block['attrs']['formIsLinked'] = false;
					$sgs_named                                 = true;
				} elseif ( $linked && ( ! $elsewhere || isset( $sgs_open_forms[ $target ] ) ) ) {
					$definition_block['attrs']['formIsLinked'] = false;
				}
			}
			if ( ! empty( $definition_block['innerBlocks'] ) ) {
				$sgs_name_form( $definition_block['innerBlocks'] );
			}
		}
	};

	$definition_blocks = parse_blocks( $referenced_form->post_content );
	$sgs_name_form( $definition_blocks );
	if ( $sgs_named ) {
		// A link can land on this form: its `arrived` state (view.js) is published through this module, for the Custom CSS
		// of the box holding the form to paint.
		wp_enqueue_script_module( '@sgs/motion-state-loader' );
	}

	$form_markup = '';
	foreach ( $definition_blocks as $definition_block ) {
		$form_markup .= render_block( $definition_block );
	}
	$sgs_forms_rendering = $sgs_outer_forms;
	echo $form_markup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- render_block() output is core-trusted block HTML, same provenance as modalRef's do_blocks() pattern (modal/render.php).
	return;
}

// ── legacy / unlinked path — everything below this point is UNCHANGED ──────

$submit_label      = $attributes['submitLabel'] ?? __( 'Submit', 'sgs-blocks' );
$submit_style      = $attributes['submitStyle'] ?? 'primary';
// The words the built-in Submit button shows while the form is sending (empty = the Submit words stay).
$sgs_sending_label = is_string( $attributes['sendingLabel'] ?? null ) ? trim( $attributes['sendingLabel'] ) : '';
$success_message   = $attributes['successMessage'] ?? __( 'Thank you! Your submission has been received.', 'sgs-blocks' );
$success_redirect  = $attributes['successRedirect'] ?? '';
// successRedirectSource post:<id> follows a page on this site (includes/helpers-link-source.php).
if ( is_string( $attributes['successRedirectSource'] ?? null ) && '' !== $attributes['successRedirectSource'] ) {
	$success_redirect = sgs_link_source_href( $attributes['successRedirectSource'], (string) $success_redirect );
}
$success_redirect  = $success_redirect ? wp_validate_redirect( $success_redirect, '' ) : '';
$honeypot          = $attributes['honeypot'] ?? true;
$store_submissions = $attributes['storeSubmissions'] ?? true;
$submit_colour     = $attributes['submitColour'] ?? '';
// text-colour gradient sibling (778879732 rollout finish, 2026-09-04) —
// non-empty wins over submitColour at render time.
$submit_colour_gradient = $attributes['submitColourGradient'] ?? '';
// submitBackground/submitBackgroundGradient/submitBackgroundHover/
// submitBackgroundHoverGradient are read further down via sgs_fill_decls()
// (Case C fill-helper adoption, 2026-09-06) — no standalone vars needed here,
// that helper reads the raw attribute names straight off $attributes.
$progress_colour          = $attributes['progressBarColour'] ?? 'primary';
$progress_colour_gradient = $attributes['progressBarColourGradient'] ?? '';

// Count form steps from inner blocks (not rendered content).
$steps       = array();
$total_steps = 0;

foreach ( $block->inner_blocks as $inner_block ) {
	if ( 'sgs/form-step' === $inner_block->name ) {
		++$total_steps;
		$steps[] = array(
			/* translators: %d: step number */
			'label' => $inner_block->attributes['label'] ?? sprintf( __( 'Step %d', 'sgs-blocks' ), $total_steps ),
		);
	}
}

$is_multi_step = $total_steps > 1;
// A form holding its own submit button (an sgs/button set as a submit button, at any depth) submits through it, so
// the built-in submit button is left out.
$has_own_submit = sgs_form_has_own_submit( (array) ( $block->parsed_block['innerBlocks'] ?? array() ) );
$require_login = $attributes['requireLogin'] ?? false;
$rate_limit    = absint( $attributes['rateLimit'] ?? 5 );

// Cache form configuration server-side so the submit handler can enforce
// requireLogin and per-form rateLimit, and Form_Mailer can read the email
// settings, without trusting client data. Transient lasts 24 hours;
// re-cached on every page render.
if ( ! empty( $form_id ) ) {
	set_transient(
		'sgs_form_config_' . sanitize_key( $form_id ),
		array(
			'requireLogin'        => $require_login,
			'rateLimit'           => $rate_limit,
			'formName'            => $form_name,
			'notifyEmail'         => (string) ( $attributes['notifyEmail'] ?? '' ),
			'confirmationEmail'   => (bool) ( $attributes['confirmationEmail'] ?? false ),
			'confirmationSubject' => (string) ( $attributes['confirmationSubject'] ?? '' ),
			'confirmationMessage' => (string) ( $attributes['confirmationMessage'] ?? '' ),
		),
		DAY_IN_SECONDS
	);
}

// Initialise Interactivity API global state.
wp_interactivity_state(
	'sgs/form',
	array(
		'restUrl' => rest_url( 'sgs-forms/v1/' ),
		'nonce'   => wp_create_nonce( 'wp_rest' ),
	)
);

// Form-level context.
$context = array(
	'formId'          => $form_id,
	'currentStep'     => 0,
	'totalSteps'      => $total_steps,
	'isMultiStep'     => $is_multi_step,
	'submitting'      => false,
	'submitted'       => false,
	'errorMessage'    => '',
	'successRedirect' => $success_redirect,
);

// "completed" progress fill: only finished steps count. The default ("current") adds nothing to the context.
if ( 'completed' === (string) ( $attributes['progressFill'] ?? '' ) ) {
	$context['progressFill'] = 'completed';
}

// The step counter's wording travels in the context only when the counter is on, so view.js can
// keep the text in step with currentStep; an untouched form's context is unchanged.
$sgs_form_counter_on    = ! empty( $attributes['stepCounter'] ) && $is_multi_step;
$sgs_form_counter_label = trim( (string) ( $attributes['stepCounterLabel'] ?? '' ) );
if ( '' === $sgs_form_counter_label || 'Step %1$d of %2$d' === $sgs_form_counter_label ) {
	$sgs_form_counter_label = __( 'Step %1$d of %2$d', 'sgs-blocks' );
}
// The step name beside the counter: the suffix carries %3$s for the name. view.js reads the wording and the names from the context.
$sgs_form_counter_suffix = (string) ( $attributes['stepCounterNameSuffix'] ?? '' );
$sgs_form_counter_names  = false !== strpos( $sgs_form_counter_suffix, '%3$s' ) && $sgs_form_counter_on;
if ( $sgs_form_counter_on ) {
	$context['stepCounterLabel'] = $sgs_form_counter_label;
}
if ( $sgs_form_counter_names ) {
	$context['stepCounterNameLabel'] = $sgs_form_counter_suffix;
	$context['stepNames']            = array_map(
		static fn( array $sgs_step ): string => sgs_authored_text_plain( $sgs_step['label'] ),
		$steps
	);
}

// ---------------------------------------------------------------------------
// Block-private scoped color/typography/border supports (no-inline contract
// §A) — mirrors sgs/container's render.php pattern. Base padding/margin +
// their Tablet/Mobile tiers are handled separately, scoped, inside
// SGS_Container_Wrapper::render() (reads $attributes['paddingTablet'] etc.
// directly — no change needed here beyond the new block.json attrs).
// ---------------------------------------------------------------------------
$sgs_form_style_group      = is_array( $attributes['style'] ?? null ) ? $attributes['style'] : array();
$sgs_form_supports_css     = '';
$sgs_form_supports_classes = array( 'sgs-form' );

// The container-width breakpoint at which half/third fields sit side by side
// (style.css's @container sgs-form rules). '560' is the unmodified default —
// no modifier class, so an untouched form's output is byte-for-byte unchanged.
// Only 480/400/320 add a class; style.css supplies the matching @container
// rules for each.
$sgs_field_columns_from = (string) ( $attributes['fieldColumnsFrom'] ?? '560' );
if ( in_array( $sgs_field_columns_from, array( '480', '400', '320' ), true ) ) {
	$sgs_form_supports_classes[] = 'sgs-form--field-cols-' . $sgs_field_columns_from;
}

// stretchButtonsNarrow defaults to true (style.css stacks the buttons full width
// in a narrow container); only an explicit false adds the opt-out class.
if ( false === ( $attributes['stretchButtonsNarrow'] ?? true ) ) {
	$sgs_form_supports_classes[] = 'sgs-form--no-narrow-stretch';
}

// stepLayout "inline" puts each step's number and label on one row, the steps sharing the width
// equally (style.css). The default "stacked" adds nothing, so an untouched form is unchanged.
if ( 'inline' === (string) ( $attributes['stepLayout'] ?? 'stacked' ) ) {
	$sgs_form_supports_classes[] = 'sgs-form--stepper-inline';
}

// validationDisplay "inline" keeps only the form's own inline errors: view.js skips the browser's popup, moves focus to the first
// wrong field, and style.css / the field sheet leave the browser's :user-invalid look off (aria-invalid paints). "browser" keeps only
// the browser's popup: it takes the same :user-invalid-off look through the inline class, and its own class tells view.js to ask for
// the popup and to mark nothing (no aria-invalid, no error line text). "both" (the default) adds nothing, so an untouched form is
// unchanged. errorColour and errorFieldBackground add a class each so the label and the field tint wear them; their values travel as
// --sgs-error-border / --sgs-error-bg below.
$sgs_validation_display = (string) ( $attributes['validationDisplay'] ?? 'both' );
if ( 'inline' === $sgs_validation_display ) {
	$sgs_form_supports_classes[] = 'sgs-form--validation-inline';
} elseif ( 'browser' === $sgs_validation_display ) {
	$sgs_form_supports_classes[] = 'sgs-form--validation-inline';
	$sgs_form_supports_classes[] = 'sgs-form--validation-browser';
}
// errorRing off leaves a wrong field its error border alone.
if ( isset( $attributes['errorRing'] ) && ! $attributes['errorRing'] ) {
	$sgs_form_supports_classes[] = 'sgs-form--no-error-ring';
}

// validFieldLook "none" keeps a correctly filled field's resting look; the field sheet's green border and tick is the default.
if ( 'none' === (string) ( $attributes['validFieldLook'] ?? 'tick' ) ) {
	$sgs_form_supports_classes[] = 'sgs-form--valid-plain';
}

// successDisplay `replace`: a successful send hides the form and shows the sent view in its place.
$sgs_form_sent_replaces = 'replace' === ( $attributes['successDisplay'] ?? '' );

// The blocks shown only once the form is sent (sgs/form-sent) come out of the fields and print with the sent message.
$sgs_sent_blocks = '';
if ( preg_match_all( '#<!--sgs-form-sent-->(.*?)<!--/sgs-form-sent-->#s', (string) $content, $sgs_sent_found ) ) {
	$sgs_sent_blocks = implode( '', $sgs_sent_found[1] );
	$content         = str_replace( $sgs_sent_found[0], '', (string) $content );
}

$sgs_error_colour = sgs_colour_value( (string) ( $attributes['errorColour'] ?? '' ) );
$sgs_error_tint   = sgs_colour_value( (string) ( $attributes['errorFieldBackground'] ?? '' ) );
if ( '' !== $sgs_error_colour ) {
	$sgs_form_supports_classes[] = 'sgs-form--error-colour';
}
if ( '' !== $sgs_error_tint ) {
	$sgs_form_supports_classes[] = 'sgs-form--error-tint';
}

// The form's own Gap setting reaches the field rows only when one is set: the
// class lets style.css make .sgs-form__inner inherit the wrapper's gap, and an
// unset gap keeps the stylesheet's spacing-30 (output unchanged).
$sgs_form_gap_attr = $attributes['gap'] ?? array();
if ( is_array( $sgs_form_gap_attr ) && array() !== array_filter( $sgs_form_gap_attr, static fn( $v ): bool => '' !== trim( (string) $v ) ) ) {
	$sgs_form_supports_classes[] = 'sgs-form--has-gap';
}

$sgs_form_style_engine_input = array();

if ( ! empty( $sgs_form_style_group['color'] ) && is_array( $sgs_form_style_group['color'] ) ) {
	$sgs_form_style_engine_input['color'] = $sgs_form_style_group['color'];
}

// The border and typography emitters below scope to $sgs_form_sel.
$sgs_form_uid = 'sgs-form-' . substr( md5( wp_json_encode( $attributes ) ), 0, 8 );
$sgs_form_sel = '.' . $sgs_form_uid . '.sgs-form';

if ( ! empty( $sgs_form_style_engine_input ) ) {

	$sgs_form_engine_styles = wp_style_engine_get_styles(
		$sgs_form_style_engine_input,
		array( 'selector' => $sgs_form_sel )
	);
	if ( ! empty( $sgs_form_engine_styles['css'] ) ) {
		$sgs_form_supports_css      .= $sgs_form_engine_styles['css'];
		$sgs_form_supports_classes[] = $sgs_form_uid;
	}
}

// Typography — migrated off WP-native supports.typography onto the shared
// TypographyControls/sgs_typography_css_rule() mechanism (full-
// replacement track), root prefix '' (fontSize/fontWeight/fontStyle/
// lineHeight). Registers the uid class unconditionally the same way the
// legacy block did (it can't know in advance whether the helper will emit
// any CSS), matching sgs/accordion's migrated shape.
if ( ! in_array( $sgs_form_uid, $sgs_form_supports_classes, true ) ) {
	$sgs_form_supports_classes[] = $sgs_form_uid;
}
// Text indent follows core's convention: every paragraph that follows another
// paragraph inside the element.
$sgs_form_supports_css .= sgs_typography_css_rule( $attributes, '', $sgs_form_sel, $sgs_form_sel . ' :is(p, .wp-block-sgs-text) + :is(p, .wp-block-sgs-text)', false, false, sgs_object_attr_keys( $block ) );

$sgs_form_preset_text = isset( $attributes['textColor'] ) ? sanitize_html_class( $attributes['textColor'] ) : '';
$sgs_form_preset_bg   = isset( $attributes['backgroundColor'] ) ? sanitize_html_class( $attributes['backgroundColor'] ) : '';
if ( '' !== $sgs_form_preset_text ) {
	$sgs_form_supports_classes[] = 'has-text-color';
	$sgs_form_supports_classes[] = 'has-' . $sgs_form_preset_text . '-color';
}
if ( '' !== $sgs_form_preset_bg ) {
	$sgs_form_supports_classes[] = 'has-background';
	$sgs_form_supports_classes[] = 'has-' . $sgs_form_preset_bg . '-background-color';
}

// A button preset name beyond the starters (resolved only on a site that opted in to named presets, helpers-button-preset-names.php) paints
// the submit button's whole preset: resting look, hover colours, lift, timing and shadow. It prints before the button's own
// colour, border and size rules below, which share its selector and so still win.
$sgs_form_submit_preset = in_array( $submit_style, SGS_BUTTON_STARTER_PRESETS, true ) ? '' : sgs_button_preset_resolve( (string) $submit_style );
if ( '' !== $sgs_form_submit_preset ) {
	if ( ! in_array( $sgs_form_uid, $sgs_form_supports_classes, true ) ) {
		$sgs_form_supports_classes[] = $sgs_form_uid;
	}
	$sgs_form_supports_css .= sgs_button_preset_css( '.' . $sgs_form_uid . ' .sgs-form__button--submit', $sgs_form_submit_preset );
}

// Submit button colour — moved from inline style="" (contract §A) into a
// scoped rule on `.uid .sgs-form__button--submit`. Uses the SAME uid as the
// color/border/typography supports above (generated eagerly here when none
// of those already needed one) so everything lands in ONE scoped <style>.
// text-colour gradient sibling — resolved once, used for both the decl
// below and the mandatory @supports fallback further down. A gradient wins
// over the flat submitColour when set+valid.
$submit_colour_effective = sgs_resolve_text_colour_or_gradient( $submit_colour, $submit_colour_gradient );
// Case C fill-helper adoption (2026-09-06): the background paint used to be
// hand-built inline (a single sgs_background_paint_decl() call folded into
// $sgs_form_submit_decls). This selector SHARES its rule with the text decl
// above, so per the colour EMISSION helper decision table this is
// sgs_fill_decls() (declarations, not finished CSS) composed into one rule —
// never sgs_fill_states_css(), which would own its own separate rule and
// risk a cascade-order fight with the transparent-cancellation decl
// below. sgs_fill_decls() reads the raw attribute names directly off
// $attributes, so no standalone $submit_background* vars are needed here.
$submit_fill_decls = sgs_fill_decls(
	$attributes,
	array(
		'base'           => 'submitBackground',
		'hover'          => 'submitBackgroundHover',
		'gradient'       => 'submitBackgroundGradient',
		'hover_gradient' => 'submitBackgroundHoverGradient',
	)
);
if ( '' !== $submit_colour_effective || $submit_fill_decls['normal'] || $submit_fill_decls['hover'] ) {
	if ( ! in_array( $sgs_form_uid, $sgs_form_supports_classes, true ) ) {
		// The uid is hoisted above; this now registers the CLASS exactly once. It
		// used to key on empty($sgs_form_uid), which the hoist made permanently
		// false -- so the class stopped being added and .{uid}.sgs-form matched nothing.
		$sgs_form_supports_classes[] = $sgs_form_uid;
	}
	$sgs_form_submit_decls = array();
	if ( '' !== $submit_colour_effective ) {
		// sgs_text_colour_decl() returns either 'color:X' (flat) or the full
		// 'background-image:...;-webkit-background-clip:text;background-clip:text;
		// color:transparent' form (gradient) — same helper + shape as
		// sgs/counter's numberColour/labelColour.
		$submit_colour_decl = sgs_text_colour_decl( $submit_colour_effective );
		if ( '' !== $submit_colour_decl ) {
			$sgs_form_submit_decls[] = $submit_colour_decl;
		}
		if ( ! $submit_fill_decls['normal'] ) {
			// recipe item 2: the style-variant class default
			// (`:where(.sgs-form__button--primary)`, form/style.css) paints a
			// `background-color` on this same selector. This scoped rule
			// already out-specifies that class default today, so cancel it
			// here via pure cascade rather than duplicating the class's
			// actual colour value — frees `submitColour` for its
			// `submitColourGradient` sibling (`background-clip:text` would
			// otherwise be clipped by the class's inherited fill, and would
			// otherwise collide with a genuine operator-set submitBackground).
			// Only when the operator hasn't set an explicit `submitBackground`
			// (normal-state fill decls empty) — that already wins this same
			// rule below and must not be cancelled. NOTE: if an operator sets
			// BOTH submitColourGradient AND submitBackground/
			// submitBackgroundGradient, both write to `background-image` on
			// this one rule below — the later decl in $sgs_form_submit_decls
			// wins (submitColour is pushed first, so the background paint
			// wins that combination; the gradient text clip is then visually
			// inert). Documented trade-off, not a bug: no CSS mechanism lets
			// one element's background paint two different gradients on the
			// same property.
			$sgs_form_submit_decls[] = 'background-color:transparent';
		}
	}
	// Both gates must include the gradient var, not just the flat colour —
	// a gradient-only instance previously emitted zero CSS at all (same
	// defect class as modal's triggerBackgroundGradient, found live 2026-09-03).
	// sgs_fill_decls() already applies that same rule internally.
	$sgs_form_submit_decls  = array_merge( $sgs_form_submit_decls, $submit_fill_decls['normal'] );
	$sgs_form_supports_css .= sgs_emit_state_colour_css(
		'.' . $sgs_form_uid . ' .sgs-form__button--submit',
		$sgs_form_submit_decls,
		$submit_fill_decls['hover']
	);
	// Mandatory companion (self-no-ops on a flat colour): a browser lacking
	// background-clip:text support would otherwise get a bare `color:` value
	// holding a gradient string, dropped silently.
	$sgs_form_supports_css .= sgs_text_colour_gradient_fallback_rule(
		'.' . $sgs_form_uid . ' .sgs-form__button--submit',
		$submit_colour_effective
	);
}

// Submit button padding and minimum height — independent overrides on the
// SAME scoped rule shape as the colour block above. The submit button's
// typography is emitted by sgs_typography_css_rule() further down, beside the
// field and label surfaces. Each override is its own gate: unset emits
// nothing, so an untouched form keeps the stylesheet's own values.
$submit_box_decls   = array();
$submit_padding_box = is_array( $attributes['submitPadding'] ?? null ) ? $attributes['submitPadding'] : array();
$submit_padding     = function_exists( 'sgs_box_object_longhands' ) ? sgs_box_object_longhands( $submit_padding_box, 'padding' ) : null;
if ( null !== $submit_padding ) {
	$submit_box_decls[] = $submit_padding;
}
$submit_min_height = absint( $attributes['submitMinHeight'] ?? 0 );
if ( 0 !== $submit_min_height ) {
	$submit_box_decls[] = 'min-height:' . $submit_min_height . 'px';
}
if ( ! empty( $submit_box_decls ) ) {
	if ( ! in_array( $sgs_form_uid, $sgs_form_supports_classes, true ) ) {
		$sgs_form_supports_classes[] = $sgs_form_uid;
	}
	$sgs_form_supports_css .= '.' . $sgs_form_uid . ' .sgs-form__button--submit{' . implode( ';', $submit_box_decls ) . '}';
}

// Submit button border and radius: the shared sgs_button_element_style_css() reads only the
// border keys handed to it, so the submit colour, fill and padding keep their own emitters above.
$sgs_form_submit_border_attrs = array_intersect_key(
	$attributes,
	array_flip( array( 'submitColourBorder', 'submitColourBorderHover', 'submitBorderStyle', 'submitBorderWidth', 'submitBorderRadius' ) )
);
$sgs_form_submit_border_css   = sgs_button_element_style_css(
	$sgs_form_submit_border_attrs,
	'submit',
	'.' . $sgs_form_uid . ' .sgs-form__button--submit'
);
if ( '' !== $sgs_form_submit_border_css ) {
	if ( ! in_array( $sgs_form_uid, $sgs_form_supports_classes, true ) ) {
		$sgs_form_supports_classes[] = $sgs_form_uid;
	}
	$sgs_form_supports_css .= $sgs_form_submit_border_css;
}

// Submit button resting shadow, hover shadow and hover lift (sgs_form_submit_motion_css): unset
// prints nothing.
$sgs_form_submit_motion = sgs_form_submit_motion_css( '.' . $sgs_form_uid . ' .sgs-form__button--submit', $attributes, $block->name ?? '' );
if ( '' !== $sgs_form_submit_motion ) {
	if ( ! in_array( $sgs_form_uid, $sgs_form_supports_classes, true ) ) {
		$sgs_form_supports_classes[] = $sgs_form_uid;
	}
	$sgs_form_supports_css .= $sgs_form_submit_motion;
}

// ---------------------------------------------------------------------------
// Field style group (field*) — one set of settings for every text-like field
// control (input, select, textarea), the way form builders put input styling on
// the form so every field shares it. Scoped rules on `.uid .sgs-form-field__input`;
// no inline style. Resting border colour and placeholder colour travel as custom
// properties that style.css's base rules read, so the focus ring and the error
// border (their own state rules) still win. An unset attribute emits nothing, so
// an untouched form keeps the stylesheet's own look.
// ---------------------------------------------------------------------------
$sgs_field_sel   = '.' . $sgs_form_uid . ' .sgs-form-field__input';
$sgs_field_decls = array();
$sgs_field_css   = '';
$sgs_field_fill  = sgs_fill_decls( $attributes, array( 'base' => 'fieldBackground' ) );
$sgs_field_text  = sgs_text_decls( $attributes, array( 'base' => 'fieldTextColour' ) );
$sgs_field_decls = array_merge( $sgs_field_fill['normal'], $sgs_field_text['normal'] );
// Width, style, corner radius and the hover colour go through the shared assembler. The resting
// colour is NOT a border-color declaration: it travels as --sgs-field-edge-colour
// (below) so the focus ring and error border keep winning, which the assembler's
// flat border-color cannot express; the assembler is handed the attributes without it.
$sgs_field_border = sgs_border_element_decls(
	\SGS\Blocks\Forms\without_field_edge_colour( $attributes ),
	'field',
	$sgs_field_sel,
	array(
		'colour'      => array(
			'base'  => 'fieldBorderColour',
			'hover' => 'fieldBorderColourHover',
		),
		// The floating label's offset below is sized from each device's left border.
		'width_tiers' => true,
	)
);
$sgs_field_decls = array_merge( $sgs_field_decls, $sgs_field_border['base'] );
if ( ! empty( $sgs_field_decls ) ) {
	$sgs_field_css .= $sgs_field_sel . '{' . implode( ';', $sgs_field_decls ) . ';}';
}
if ( $sgs_field_border['tablet'] ) {
	$sgs_field_css .= sgs_emit_tier_decls( $sgs_field_sel, array( 'tablet' => $sgs_field_border['tablet'] ) );
}
if ( $sgs_field_border['mobile'] ) {
	$sgs_field_css .= sgs_emit_tier_decls( $sgs_field_sel, array( 'mobile' => $sgs_field_border['mobile'] ) );
}
// The explicit `none` override, so a chosen "no border" also clears the stylesheet's field border.
$sgs_field_css .= implode( '', $sgs_field_border['rules'] );
$sgs_field_css .= sgs_hover_state_rules( $sgs_field_sel, implode( ';', $sgs_field_border['hover'] ), ':focus-visible' );

$sgs_field_edge   = \SGS\Blocks\Forms\field_edge_colour( $attributes );
$sgs_field_vars   = $sgs_field_edge['desktop'];
$sgs_field_holder = sgs_colour_value( (string) ( $attributes['fieldPlaceholderColour'] ?? '' ) );
if ( '' !== $sgs_field_holder ) {
	$sgs_field_vars[] = '--sgs-field-placeholder-colour:' . $sgs_field_holder;
}
if ( '' !== $sgs_error_colour ) {
	$sgs_field_vars[] = '--sgs-error-border:' . $sgs_error_colour;
}
if ( '' !== $sgs_error_tint ) {
	$sgs_field_vars[] = '--sgs-error-bg:' . $sgs_error_tint;
}
if ( ! empty( $sgs_field_vars ) ) {
	$sgs_field_css .= '.' . $sgs_form_uid . '{' . implode( ';', $sgs_field_vars ) . ';}';
}
$sgs_field_css .= sgs_emit_tier_decls( '.' . $sgs_form_uid, array_diff_key( $sgs_field_edge, array( 'desktop' => 1 ) ) );

// A field height the client set is the height, even under 44px (ruling 11). A stored
// value is a bare number (px) or one CSS length ('52px', '3.25rem').
$sgs_field_height     = static function ( $raw ): string {
	return is_numeric( $raw ) ? (string) (float) $raw . 'px' : sgs_css_single_length_value( $raw );
};
$sgs_field_tier_specs = array(
	array(
		$sgs_field_sel,
		array(
			array(
				'value'        => $attributes['fieldPadding'] ?? null,
				'css'          => 'padding',
				'box'          => true,
				'unit_default' => 'px',
			),
		),
	),
	array(
		'.' . $sgs_form_uid . ' input.sgs-form-field__input,.' . $sgs_form_uid . ' select.sgs-form-field__input',
		array(
			array(
				'value'     => $attributes['fieldMinHeight'] ?? null,
				'css'       => 'min-height',
				'transform' => $sgs_field_height,
			),
		),
	),
	array(
		'.' . $sgs_form_uid . ' textarea.sgs-form-field__input',
		array(
			array(
				'value'     => $attributes['fieldTextareaMinHeight'] ?? null,
				'css'       => 'min-height',
				// A keyword the draft's reading saved (auto, none) states no minimum: 0, so the stylesheet's own minimum goes.
				'transform' => static fn( $raw ): string => in_array( $raw, array( 'auto', 'none' ), true ) ? '0' : $sgs_field_height( $raw ),
			),
		),
	),
);
foreach ( $sgs_field_tier_specs as $sgs_field_spec ) {
	$sgs_field_props = array_values(
		array_filter(
			$sgs_field_spec[1],
			static fn( array $prop ): bool => is_array( $prop['value'] ) && array() !== $prop['value']
		)
	);
	if ( array() !== $sgs_field_props ) {
		$sgs_field_css .= sgs_emit_responsive_css( $sgs_field_spec[0], $sgs_field_props );
	}
}

// A floating label starts where the typed text starts: the field's left padding plus its left border, on each device
// that sets a left padding. With none set the stylesheet's 1rem stands.
$sgs_field_pads  = sgs_responsive_normalise_object( $attributes['fieldPadding'] ?? null, true );
$sgs_label_tiers = array();
$sgs_pad_left    = '';
$sgs_edge_left   = '1px';
$sgs_label_left  = '';
foreach ( array( 'desktop', 'tablet', 'mobile' ) as $sgs_tier ) {
	$sgs_side      = $sgs_field_height( $sgs_field_pads[ $sgs_tier ]['left'] ?? '' );
	$sgs_pad_left  = '' !== $sgs_side ? $sgs_side : $sgs_pad_left;
	$sgs_width_box = $sgs_field_border['width_tiers'][ $sgs_tier ];
	if ( null !== $sgs_width_box ) {
		$sgs_side      = $sgs_field_height( $sgs_width_box['left'] ?? '' );
		$sgs_edge_left = in_array( $sgs_side, array( '', '0' ), true ) ? '0px' : $sgs_side;
	}
	$sgs_next_left = '' !== $sgs_pad_left ? 'calc(' . ( '0' === $sgs_pad_left ? '0px' : $sgs_pad_left ) . ' + ' . $sgs_edge_left . ')' : '';
	if ( $sgs_next_left !== $sgs_label_left ) {
		$sgs_label_left               = $sgs_next_left;
		$sgs_label_tiers[ $sgs_tier ] = array( '--sgs-form-label-rest-left:' . $sgs_label_left );
	}
}
$sgs_field_css .= sgs_emit_tier_decls( '.' . $sgs_form_uid, $sgs_label_tiers );

// Field-control and field-label typography (fieldFontSize and the rest of the
// field* set, labelFontSize and the rest of the label* set) through the shared
// helper, so font-size for the control is emitted here and nowhere else. Both
// classes are rendered by the child field blocks; the label class is a <label>
// on most fields and a <legend> on checkbox, radio and tiles, so the selector
// names the class only.
// Each selector is built INLINE rather than from a pre-assigned variable:
// check-hardcoded-render-defaults.js::collectHelperGovernance reads the string
// literals inside the call's own argument region to learn which element a
// prefix governs, and a call carrying only the prefix literal registers no
// governance at all — the gate then falls back to an attr-name heuristic that
// flags every selector sharing a BEM token. Matches product-card's call shape.
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'field', '.' . $sgs_form_uid . ' .sgs-form-field__input', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'label', '.' . $sgs_form_uid . ' .sgs-form-field__label', '', false, false, sgs_object_attr_keys( $block ) );
// The focused-field look (ground, border, ring) and the size of a floated label, from includes/forms/field-focus-css.php.
// The floated label's focus colour resolves through the same text helper as the resting label colour.
$sgs_label_floated = sgs_text_decls( $attributes, array( 'base' => 'labelFloatedColour' ) );
$sgs_field_css    .= \SGS\Blocks\Forms\field_focus_css( $attributes, $sgs_form_uid, $sgs_label_floated['normal'] );
// The remaining surfaces sit on elements emitted by child blocks (tile icon and
// label, consent text), by view.js (review term) or by this file (the submit
// button). The uid class is an ancestor of every one, and the stylesheet's own
// typography for each is a :where() default, so an unset control leaves the look
// unchanged. Selectors are built inline for the same governance reason as above.
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'tileIcon', '.' . $sgs_form_uid . ' .sgs-form-tile__icon', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'tileLabel', '.' . $sgs_form_uid . ' .sgs-form-tile__label', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'reviewTerm', '.' . $sgs_form_uid . ' .sgs-form-review__term', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_consent_text = sgs_text_decls( $attributes, array( 'base' => 'consentColour' ) );
if ( ! empty( $sgs_consent_text['normal'] ) ) {
	$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form-field__consent-text{' . implode( ';', $sgs_consent_text['normal'] ) . ';}';
}
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'consent', '.' . $sgs_form_uid . ' .sgs-form-field__consent-text', '', false, false, sgs_object_attr_keys( $block ) );
// A blank family needs no fifth argument: .sgs-form__button declares
// font-family:inherit in style.css, so the button follows the form's own font.
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'submit', '.' . $sgs_form_uid . ' .sgs-form__button--submit', '', false, false, sgs_object_attr_keys( $block ) );
// The multi-step Previous and Next buttons share one surface, separate from the
// submit button's, so step navigation can be styled without restyling the submit.
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'navButton', '.' . $sgs_form_uid . ' .sgs-form__button--prev, .' . $sgs_form_uid . ' .sgs-form__button--next', '', false, false, sgs_object_attr_keys( $block ) );
// Help, error, file status, review heading and answer, and step label text. Each
// element is emitted by a child block, by field-render-helpers.php or by view.js
// inside the uid root, and the stylesheet's own size for each is a :where()
// default (the review heading keeps its (0,1,0) literal so the theme's heading
// styles cannot beat it), so an unset control leaves the look unchanged.
$sgs_actions_note = trim( (string) ( $attributes['actionsNote'] ?? '' ) );
// The actions note reuses the help-text typography; its selector joins the rule only when a note exists.
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'helpText', '.' . $sgs_form_uid . ' .sgs-form-field__help, .' . $sgs_form_uid . ' .sgs-form-field__file-hint' . ( '' !== $sgs_actions_note ? ', .' . $sgs_form_uid . ' .sgs-form__actions-note' : '' ), '', false, false, sgs_object_attr_keys( $block ) );
// Help lines and the upload hint share one colour with a hover, beside their shared typography; unset prints nothing.
foreach ( array( '.sgs-form-field__help', '.sgs-form-field__file-hint' ) as $sgs_help_target ) {
	$sgs_field_css .= sgs_text_states_css(
		'.' . $sgs_form_uid . ' ' . $sgs_help_target,
		$attributes,
		array(
			'base'  => 'helpTextColour',
			'hover' => 'helpTextColourHover',
		)
	);
}
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'errorText', '.' . $sgs_form_uid . ' .sgs-form-field__error, .' . $sgs_form_uid . ' .sgs-form-field__error-message', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'fileStatus', '.' . $sgs_form_uid . ' .sgs-form-file__preview, .' . $sgs_form_uid . ' .sgs-form-file__progress', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'fileButton', '.' . $sgs_form_uid . ' .sgs-form-field__file-button', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'filePrompt', '.' . $sgs_form_uid . ' .sgs-form-field__file-label', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'gridColHeading', '.' . $sgs_form_uid . ' .sgs-form-field__column-heading', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'gridRowHeading', '.' . $sgs_form_uid . ' .sgs-form-field__row-heading', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'stepNumber', '.' . $sgs_form_uid . ' .sgs-form__progress-step-number', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'reviewHeading', '.' . $sgs_form_uid . ' .sgs-form-review__heading', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'reviewDetail', '.' . $sgs_form_uid . ' .sgs-form-review__detail', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'stepLabel', '.' . $sgs_form_uid . ' .sgs-form__progress-step-label', '', false, false, sgs_object_attr_keys( $block ) );

// Required-mark colour, field-label colour (every label and the checkbox, radio and tiles
// legends), the step counter and the saved-progress notice. Each is opt-in: unset prints nothing.
// The label rule is (0,2,0), above the stylesheet's zero-specificity static-label default; the
// required mark keeps its own rule, which beats the label colour it would otherwise inherit.
$sgs_required_text = sgs_text_decls( $attributes, array( 'base' => 'requiredMarkColour' ) );
if ( ! empty( $sgs_required_text['normal'] ) ) {
	$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form-field__required{' . implode( ';', $sgs_required_text['normal'] ) . ';}';
}
// The space before the required mark and the optional tag is one margin on both (the markup carries no literal
// space), and the optional tag has its own colour and typography. Each is opt-in: unset prints nothing.
$sgs_mark_gap = sgs_responsive_normalise_object( $attributes['requiredMarkGap'] ?? null );
$sgs_field_css .= sgs_emit_responsive_css(
	'.' . $sgs_form_uid . ' .sgs-form-field__required, .' . $sgs_form_uid . ' .sgs-form-field__optional',
	array(
		array(
			'value'        => $sgs_mark_gap,
			'css'          => 'margin-inline-start',
			'unit_default' => 'px',
		),
	)
);
$sgs_optional_text = sgs_text_decls( $attributes, array( 'base' => 'optionalColour' ) );
if ( ! empty( $sgs_optional_text['normal'] ) ) {
	$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form-field__optional{' . implode( ';', $sgs_optional_text['normal'] ) . ';}';
}
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'optional', '.' . $sgs_form_uid . ' .sgs-form-field__optional', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_label_text = sgs_text_decls( $attributes, array( 'base' => 'labelColour' ) );
if ( ! empty( $sgs_label_text['normal'] ) ) {
	$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form-field__label{' . implode( ';', $sgs_label_text['normal'] ) . ';}';
}
// A choice group's question is a <legend> with the label class: its own colour and type outrank the label's.
$sgs_legend_text = sgs_text_decls( $attributes, array( 'base' => 'legendColour' ) );
if ( ! empty( $sgs_legend_text['normal'] ) ) {
	$sgs_field_css .= '.' . $sgs_form_uid . ' legend.sgs-form-field__label{' . implode( ';', $sgs_legend_text['normal'] ) . ';}';
}
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'legend', '.' . $sgs_form_uid . ' legend.sgs-form-field__label', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_counter_text = sgs_text_decls( $attributes, array( 'base' => 'stepCounterColour' ) );
if ( ! empty( $sgs_counter_text['normal'] ) ) {
	$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form__step-counter{' . implode( ';', $sgs_counter_text['normal'] ) . ';}';
}
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'stepCounter', '.' . $sgs_form_uid . ' .sgs-form__step-counter', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'savedNotice', '.' . $sgs_form_uid . ' .sgs-form__saved-notice', '', false, false, sgs_object_attr_keys( $block ) );
// The note beside the buttons has its own colour and type. Unset, it follows the help text's type above (which also styles the fields'
// help) and the stylesheet's muted colour; set, these rules come after the help-text one and win on the same selector.
$sgs_note_text = sgs_text_decls( $attributes, array( 'base' => 'actionsNoteColour' ) );
if ( ! empty( $sgs_note_text['normal'] ) ) {
	$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form__actions-note{' . implode( ';', $sgs_note_text['normal'] ) . ';}';
}
$sgs_field_css .= sgs_typography_css_rule( $attributes, 'actionsNote', '.' . $sgs_form_uid . ' .sgs-form__actions-note', '', false, false, sgs_object_attr_keys( $block ) );
// Grid column heading, saved-progress notice and uploading message text. Each is opt-in: unset prints nothing.
$sgs_field_css .= sgs_text_states_css(
	'.' . $sgs_form_uid . ' .sgs-form-field__column-heading',
	$attributes,
	array(
		'base'  => 'gridColHeadingColour',
		'hover' => 'gridColHeadingColourHover',
	)
);
$sgs_field_css .= sgs_text_states_css(
	'.' . $sgs_form_uid . ' .sgs-form__saved-notice',
	$attributes,
	array(
		'base'  => 'savedNoticeColour',
		'hover' => 'savedNoticeColourHover',
	)
);
$sgs_field_css .= sgs_text_states_css(
	'.' . $sgs_form_uid . ' .sgs-form-file__progress',
	$attributes,
	array(
		'base'  => 'fileProgressColour',
		'hover' => 'fileProgressColourHover',
	)
);
// The Choose file button sits inside the upload zone's click target, so its hover and focus colours follow the zone's.
$sgs_choose = sgs_text_decls(
	$attributes,
	array(
		'base'  => 'fileButtonColour',
		'hover' => 'fileButtonColourHover',
	)
);
$sgs_field_css     .= sgs_border_states_css( '.' . $sgs_form_uid . ' .sgs-form-field__file-button', $attributes, array( 'base' => 'fileButtonBorderColour' ) );
$sgs_choose_border  = sgs_colour_value( (string) ( $attributes['fileButtonBorderColourHover'] ?? '' ) );
if ( '' !== $sgs_choose_border ) {
	$sgs_choose['hover'][] = 'border-color:' . $sgs_choose_border;
}
if ( ! empty( $sgs_choose['normal'] ) ) {
	$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form-field__file-button{' . implode( ';', $sgs_choose['normal'] ) . ';}';
}
if ( ! empty( $sgs_choose['hover'] ) ) {
	$sgs_field_css .= sgs_hover_state_rules(
		'.' . $sgs_form_uid . ' .sgs-form-field__file-zone:not(.sgs-form-field__file-zone--native)',
		implode( ';', $sgs_choose['hover'] ) . ';',
		':focus-within',
		' .sgs-form-field__file-button'
	);
}
$sgs_field_css .= sgs_form_sent_css( $attributes, '.' . $sgs_form_uid, sgs_object_attr_keys( $block ) );

// Progress track (colour and per-device height), stepper colours, per-device hiding of the counter's step name and
// of the buttons-row note, and the counter row's wrap and gap. Each is opt-in: unset prints nothing.
$sgs_hidden_display = static fn( $raw ): string => is_bool( $raw ) || is_numeric( $raw ) ? ( $raw ? 'none' : 'revert' ) : '';
$sgs_form_length    = static fn( $raw ): string => is_numeric( $raw ) ? (string) (float) $raw . 'px' : sgs_css_single_length_value( $raw );
$sgs_track_colour   = sgs_colour_value( (string) ( $attributes['progressTrackColour'] ?? '' ) );
$sgs_track_height   = $attributes['progressTrackHeight'] ?? null;
$sgs_track_has_h    = is_array( $sgs_track_height ) && array() !== $sgs_track_height;
if ( '' !== $sgs_track_colour || $sgs_track_has_h ) {
	$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form__progress{' . ( '' !== $sgs_track_colour ? 'background-color:' . $sgs_track_colour . ';' : '' ) . 'border-radius:999px;overflow:hidden;}';
}
if ( $sgs_track_has_h ) {
	$sgs_field_css .= sgs_emit_responsive_css(
		'.' . $sgs_form_uid . ' .sgs-form__progress',
		array(
			array(
				'value'     => $sgs_track_height,
				'css'       => 'height',
				'transform' => $sgs_form_length,
			),
		)
	);
	$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form__progress-bar{height:100%;}';
}
$sgs_label_off = sgs_text_decls( $attributes, array( 'base' => 'stepLabelColour' ) );
if ( ! empty( $sgs_label_off['normal'] ) ) {
	$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form__progress-step:not(.sgs-form__progress-step--active) .sgs-form__progress-step-label{' . implode( ';', $sgs_label_off['normal'] ) . ';}';
}
$sgs_label_on = sgs_text_decls( $attributes, array( 'base' => 'stepLabelColourActive' ) );
if ( ! empty( $sgs_label_on['normal'] ) ) {
	$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form__progress-step--active .sgs-form__progress-step-label{' . implode( ';', $sgs_label_on['normal'] ) . ';}';
}
$sgs_label_done       = sgs_text_decls( $attributes, array( 'base' => 'stepLabelColourCompleted' ) );
$sgs_label_done_decls = (array) ( $sgs_label_done['normal'] ?? array() );
$sgs_label_done_wt    = sgs_font_weight_value( $attributes['stepLabelFontWeightCompleted'] ?? '' );
if ( '' !== $sgs_label_done_wt ) {
	$sgs_label_done_decls[] = 'font-weight:' . $sgs_label_done_wt;
}
if ( array() !== $sgs_label_done_decls ) {
	$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form__progress-step.sgs-form__progress-step--completed .sgs-form__progress-step-label{' . implode( ';', $sgs_label_done_decls ) . ';}';
}
$sgs_number_off_bg     = sgs_colour_value( (string) ( $attributes['stepNumberInactiveBackground'] ?? '' ) );
$sgs_number_off_colour = sgs_colour_value( (string) ( $attributes['stepNumberInactiveColour'] ?? '' ) );
if ( '' !== $sgs_number_off_bg || '' !== $sgs_number_off_colour ) {
	$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form__progress-step:not(.sgs-form__progress-step--active):not(.sgs-form__progress-step--completed) .sgs-form__progress-step-number{'
		. ( '' !== $sgs_number_off_bg ? 'background-color:' . $sgs_number_off_bg . ';' : '' )
		. ( '' !== $sgs_number_off_colour ? 'color:' . $sgs_number_off_colour . ';' : '' ) . '}';
}
$sgs_ring = sgs_css_single_length_value( (string) ( $attributes['stepNumberActiveBorderWidth'] ?? '' ) );
if ( '' !== $sgs_ring ) {
	$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form__progress-step--active .sgs-form__progress-step-number,.' . $sgs_form_uid . ' .sgs-form__progress-step--completed .sgs-form__progress-step-number{border-width:' . $sgs_ring . ';}';
}
$sgs_done_bg     = sgs_colour_value( (string) ( $attributes['stepNumberCompletedBackground'] ?? '' ) );
$sgs_done_colour = sgs_colour_value( (string) ( $attributes['stepNumberCompletedColour'] ?? '' ) );
if ( '' !== $sgs_done_bg || '' !== $sgs_done_colour ) {
	$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form__progress-step--completed .sgs-form__progress-step-number{'
		. ( '' !== $sgs_done_bg ? 'background-color:' . $sgs_done_bg . ';border-color:' . $sgs_done_bg . ';' : '' )
		. ( '' !== $sgs_done_colour ? 'color:' . $sgs_done_colour . ';' : '' ) . '}';
}
foreach ( array(
	'stepCounterNameHidden' => '.sgs-form__step-counter-name',
	'stepNamesHidden'       => '.sgs-form__progress-step-label',
	'actionsNoteHidden'     => '.sgs-form__actions-note',
	'requiredMarkHidden'    => '.sgs-form-field__required',
) as $sgs_hide_attr => $sgs_hide_sel ) {
	$sgs_hide_value = $attributes[ $sgs_hide_attr ] ?? null;
	if ( is_array( $sgs_hide_value ) && array() !== $sgs_hide_value ) {
		$sgs_field_css .= sgs_emit_responsive_css(
			'.' . $sgs_form_uid . ' ' . $sgs_hide_sel,
			array(
				array(
					'value'     => $sgs_hide_value,
					'css'       => 'display',
					'transform' => $sgs_hidden_display,
				),
			)
		);
	}
}
$sgs_status_gap = $attributes['statusRowGap'] ?? null;
if ( is_array( $sgs_status_gap ) && array() !== $sgs_status_gap ) {
	$sgs_field_css .= sgs_emit_responsive_css(
		'.' . $sgs_form_uid . ' .sgs-form__status-row',
		array(
			array(
				'value'     => $sgs_status_gap,
				'css'       => 'row-gap',
				'transform' => $sgs_form_length,
			),
		)
	);
}
$sgs_actions_space = $attributes['actionsTopPadding'] ?? null;
if ( is_array( $sgs_actions_space ) && array() !== $sgs_actions_space ) {
	// padding-top itself, plus the same value as a custom property so the sticky
	// row's "off" reset (below) reads it too.
	$sgs_field_css .= sgs_emit_responsive_css(
		'.' . $sgs_form_uid . ' .sgs-form__actions',
		array(
			array(
				'value'     => $sgs_actions_space,
				'css'       => 'padding-top',
				'transform' => $sgs_form_length,
			),
			array(
				'value'     => $sgs_actions_space,
				'css'       => '--sgs-form-actions-space',
				'transform' => $sgs_form_length,
			),
		)
	);
}
foreach ( array(
	'actionsNoteMarginRight' => 'margin-right',
	'actionsNoteMaxWidth'    => 'max-width',
) as $sgs_note_attr => $sgs_note_prop ) {
	$sgs_note_value = $attributes[ $sgs_note_attr ] ?? null;
	if ( is_array( $sgs_note_value ) && array() !== $sgs_note_value ) {
		$sgs_field_css .= sgs_emit_responsive_css(
			'.' . $sgs_form_uid . ' .sgs-form__actions-note',
			array(
				array(
					'value'     => $sgs_note_value,
					'css'       => $sgs_note_prop,
					'transform' => $sgs_form_length,
				),
			)
		);
	}
}
$sgs_actions_margin = $attributes['actionsTopMargin'] ?? null;
if ( is_array( $sgs_actions_margin ) && array() !== $sgs_actions_margin ) {
	$sgs_field_css .= sgs_emit_responsive_css(
		'.' . $sgs_form_uid . ' .sgs-form__actions',
		array(
			array(
				'value'     => $sgs_actions_margin,
				'css'       => 'margin-top',
				'transform' => $sgs_form_length,
			),
		)
	);
}
// Prints one assembler result for an element: the resting declarations, the tablet and mobile lists, the complete rules (a gradient
// ring, the explicit `none` override) and the hover colour as a hover and focus pair keyed on $focus.
$sgs_form_print_border = static function ( array $decls, string $selector, string $focus ): string {
	$css = $decls['base'] ? $selector . '{' . implode( ';', $decls['base'] ) . ';}' : '';
	foreach ( array( 'tablet', 'mobile' ) as $tier ) {
		if ( $decls[ $tier ] ) {
			$css .= sgs_emit_tier_decls( $selector, array( $tier => $decls[ $tier ] ) );
		}
	}
	return $css . implode( '', $decls['rules'] ) . sgs_hover_state_rules( $selector, implode( ';', $decls['hover'] ), $focus );
};

// Divider above the buttons row, through the shared assembler. The width is one length (the line along the top edge, as saved
// before the box shape), a box, or either per device; the assembler reads {prefix}BorderWidth and {prefix}BorderStyle, so the
// divider's `actionsBorderTop*` values are handed to it under the prefix's own names. The resolved top width, style and colour are
// also custom properties, so the sticky row's "off" reset (below) restores the divider instead of clearing it.
$sgs_actions_sel = '.' . $sgs_form_uid . ' .sgs-form__actions';
$sgs_actions_raw = $attributes['actionsBorderTopWidth'] ?? null;
$sgs_actions_top_line = static function ( $value ) use ( $sgs_form_length ): array {
	$length = is_array( $value ) ? '' : $sgs_form_length( $value );
	return is_array( $value ) ? $value : ( '' !== $length ? array( 'top' => $length ) : array() );
};
$sgs_actions_box      = $sgs_actions_top_line( $sgs_actions_raw );
foreach ( array_intersect_key( $sgs_actions_box, array_flip( array( 'desktop', 'tablet', 'mobile' ) ) ) as $sgs_tier => $sgs_tier_value ) {
	$sgs_actions_box[ $sgs_tier ] = $sgs_actions_top_line( $sgs_tier_value );
}
if ( array() !== $sgs_actions_box ) {
	$sgs_actions_top = sgs_border_element_decls(
		array_merge(
			$attributes,
			array(
				'actionsTopBorderWidth' => $sgs_actions_box,
				'actionsTopBorderStyle' => $attributes['actionsBorderTopStyle'] ?? '',
			)
		),
		'actionsTop',
		$sgs_actions_sel,
		array(
			'colour'         => array(
				'base'  => 'actionsBorderTopColour',
				'hover' => 'actionsBorderTopColourHover',
			),
			'radius'         => false,
			'colour_default' => 'currentcolor',
			'facts'          => true,
		)
	);
	$sgs_actions_vars = array();
	if ( '' !== $sgs_actions_top['facts']['width_top'] ) {
		$sgs_actions_vars[] = '--sgs-form-actions-border-width:' . $sgs_actions_top['facts']['width_top'];
		$sgs_actions_vars[] = '--sgs-form-actions-border-style:' . $sgs_actions_top['facts']['style'];
		foreach ( $sgs_actions_top['base'] as $sgs_actions_decl ) {
			if ( preg_match( '/^border-(?:top-)?color:(.+)$/', (string) $sgs_actions_decl, $sgs_actions_match ) ) {
				$sgs_actions_vars[] = '--sgs-form-actions-border-colour:' . $sgs_actions_match[1];
				break;
			}
		}
	}
	$sgs_actions_top['base'] = array_merge( $sgs_actions_top['base'], $sgs_actions_vars );
	$sgs_field_css          .= $sgs_form_print_border( $sgs_actions_top, $sgs_actions_sel, ':focus-visible' );
}
$sgs_actions_gap = $attributes['actionsGap'] ?? null;
if ( is_array( $sgs_actions_gap ) && array() !== $sgs_actions_gap ) {
	$sgs_field_css .= sgs_emit_responsive_css(
		'.' . $sgs_form_uid . ' .sgs-form__actions',
		array(
			array(
				'value'     => $sgs_actions_gap,
				'css'       => 'gap',
				'transform' => $sgs_form_length,
			),
		)
	);
}
$sgs_actions_align = $attributes['actionsAlignItems'] ?? null;
if ( is_array( $sgs_actions_align ) && array() !== $sgs_actions_align ) {
	$sgs_field_css .= sgs_emit_responsive_css(
		'.' . $sgs_form_uid . ' .sgs-form__actions',
		array(
			array(
				'value'     => $sgs_actions_align,
				'css'       => 'align-items',
				'transform' => static fn( $raw ): string => in_array( $raw, array( 'flex-start', 'center', 'flex-end', 'stretch', 'baseline' ), true ) ? $raw : '',
			),
		)
	);
}
$sgs_next_fill = $attributes['nextButtonFill'] ?? null;
if ( is_array( $sgs_next_fill ) && array() !== $sgs_next_fill ) {
	foreach ( array( '.sgs-form__button--next', '.sgs-form__button--submit' ) as $sgs_fill_sel ) {
		$sgs_field_css .= sgs_emit_responsive_css(
			'.' . $sgs_form_uid . ' ' . $sgs_fill_sel,
			array(
				array(
					'value'     => $sgs_next_fill,
					'css'       => 'flex',
					'transform' => static fn( $raw ): string => is_bool( $raw ) || is_numeric( $raw ) ? ( $raw ? '1 1 0%' : 'initial' ) : '',
				),
			)
		);
	}
}
$sgs_status_margin = sgs_css_single_length_value( $attributes['statusRowMarginBottom'] ?? '' );
if ( '' !== $sgs_status_margin ) {
	$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form__status-row{margin-bottom:' . $sgs_status_margin . ';}';
}
$sgs_field_css .= sgs_flex_wrap_css( $attributes, '.' . $sgs_form_uid, array( 'statusRowWrap' => '.sgs-form__status-row' ) );

// Icon on the step buttons: its size and the gap to the label. Printed only when an icon is set. A custom drawing (navIconSvg, the
// IconPicker's Custom SVG source) is re-sanitised with the allowlist every inline-SVG surface uses and takes the Lucide slug's place.
$sgs_nav_icon_name = sanitize_key( (string) ( $attributes['navIcon'] ?? '' ) );
$sgs_nav_icon_raw  = (string) ( $attributes['navIconSvg'] ?? '' );
$sgs_nav_icon_svg  = '';
if ( '' !== trim( $sgs_nav_icon_raw ) ) {
	$sgs_nav_icon_svg = wp_kses( $sgs_nav_icon_raw, sgs_svg_kses_allowed_tags() );
}
if ( '' === $sgs_nav_icon_svg && '' !== $sgs_nav_icon_name ) {
	$sgs_nav_icon_svg = sgs_get_lucide_icon( $sgs_nav_icon_name );
}
$sgs_nav_icon_class      = '';
$sgs_nav_icon_html_start = '';
$sgs_nav_icon_html_end   = '';
$sgs_submit_icon_before  = false;
if ( '' !== $sgs_nav_icon_svg ) {
	$sgs_nav_icon_class      = ' sgs-form__button--has-icon';
	$sgs_nav_icon_html_start = '<span class="sgs-form__button-icon" aria-hidden="true">' . $sgs_nav_icon_svg . '</span>';
	$sgs_nav_icon_html_end   = $sgs_nav_icon_html_start;
	$sgs_nav_icon_size = max( 1, (float) ( $attributes['navIconSize'] ?? 18 ) );
	$sgs_nav_icon_gap  = sgs_css_length_value( $attributes['navIconGap'] ?? '10px' );
	$sgs_nav_icon_gap  = '' !== $sgs_nav_icon_gap ? $sgs_nav_icon_gap : '10px';
	$sgs_field_css    .= '.' . $sgs_form_uid . ' .sgs-form__button--has-icon{gap:' . $sgs_nav_icon_gap . ';}';
	$sgs_field_css    .= '.' . $sgs_form_uid . ' .sgs-form__button-icon{width:' . $sgs_nav_icon_size . 'px;height:' . $sgs_nav_icon_size . 'px;}';
	if ( is_numeric( $attributes['navIconStrokeWidth'] ?? null ) && (float) $attributes['navIconStrokeWidth'] > 0 ) {
		$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form__button-icon svg{stroke-width:' . (float) $attributes['navIconStrokeWidth'] . ';}';
	}
	// The Submit button's own icon look (submitIconColour, submitIconBackground, submitIconShapeSize, submitIconPosition): only the
	// Submit button, never Next or Previous. The circle is the one sgs/button draws (sgs_button_icon_circle_css), on the form's
	// own icon element; with a circle the glyph keeps navIconSize inside it. All unset prints nothing and keeps the markup order.
	$sgs_submit_icon_sel   = '.' . $sgs_form_uid . ' .sgs-form__button--submit';
	$sgs_submit_icon_color = is_string( $attributes['submitIconColour'] ?? null ) ? $attributes['submitIconColour'] : '';
	if ( '' !== $sgs_submit_icon_color ) {
		$sgs_field_css .= $sgs_submit_icon_sel . ' .sgs-form__button-icon{color:' . sgs_colour_value( $sgs_submit_icon_color ) . ';}';
	}
	$sgs_submit_icon_circle = sgs_button_icon_circle_css(
		$sgs_form_uid,
		$attributes,
		array(
			'root'         => $sgs_submit_icon_sel,
			'icon'         => ' .sgs-form__button-icon',
			'fill'         => (string) ( $attributes['submitIconBackground'] ?? '' ),
			'fill_hover'   => '',
			'shape'        => $attributes['submitIconShapeSize'] ?? array(),
			'size_var'     => '--sgs-form-submit-icon-shape-size',
			'default_size' => 'calc(' . $sgs_nav_icon_size . 'px*1.8)',
			'glyph_motion' => false,
		)
	);
	if ( array() !== $sgs_submit_icon_circle ) {
		$sgs_field_css .= implode( '', $sgs_submit_icon_circle ) . $sgs_submit_icon_sel . ' .sgs-form__button-icon svg{width:' . $sgs_nav_icon_size . 'px;height:' . $sgs_nav_icon_size . 'px;}';
	}
	$sgs_submit_icon_before = 'before' === ( $attributes['submitIconPosition'] ?? '' );
}

// A note at the left of the buttons row ("Takes about 5 minutes"). With actionsNoteFirstStepOnly
// (default on) a multi-step form hides it once the visitor leaves step one.
$sgs_actions_note_html = '';
if ( '' !== $sgs_actions_note ) {
	$sgs_actions_note_hide = $is_multi_step && false !== ( $attributes['actionsNoteFirstStepOnly'] ?? true ) ? ' data-wp-bind--hidden="!state.isFirstStep"' : '';
	$sgs_actions_note_html = '<span class="sgs-form__actions-note"' . $sgs_actions_note_hide . '>' . sgs_rich_text_kses( $sgs_actions_note, false ) . '</span>';
}

// Submit button row alignment (the stylesheet's own value is flex-end). Narrow
// containers stack the button full width unless stretchButtonsNarrow is false.
$sgs_submit_align_map = array(
	'start'         => 'flex-start',
	'center'        => 'center',
	'end'           => 'flex-end',
	'space-between' => 'space-between',
);
$sgs_submit_align     = $sgs_submit_align_map[ (string) ( $attributes['submitAlign'] ?? '' ) ] ?? '';
if ( '' !== $sgs_submit_align ) {
	$sgs_field_css .= '.' . $sgs_form_uid . ' .sgs-form__actions{justify-content:' . $sgs_submit_align . ';}';
}
$sgs_field_css .= sgs_flex_wrap_css( $attributes, '.' . $sgs_form_uid, array( 'actionsFlexWrap' => '.sgs-form__actions' ) );

// Sticky buttons row. Each device is on or off (a blank device follows the one above it); a tier that
// differs from the tier above prints either the sticky block or a reset to the stylesheet's own look.
$sgs_sticky_raw = is_array( $attributes['actionsSticky'] ?? null ) ? $attributes['actionsSticky'] : array();
if ( array() !== $sgs_sticky_raw ) {
	$sgs_sticky_bool  = static fn( $v ): ?bool => is_bool( $v ) || is_numeric( $v ) ? (bool) $v : null;
	$sgs_sticky_on    = array();
	$sgs_sticky_prev  = false;
	foreach ( array( 'desktop', 'tablet', 'mobile' ) as $sgs_tier ) {
		$sgs_tier_value           = $sgs_sticky_bool( $sgs_sticky_raw[ $sgs_tier ] ?? null );
		$sgs_sticky_prev            = $sgs_tier_value ?? $sgs_sticky_prev;
		$sgs_sticky_on[ $sgs_tier ] = $sgs_sticky_prev;
	}
	$sgs_sticky_bg     = sgs_colour_value( (string) ( $attributes['actionsStickyBackground'] ?? '' ) );
	// The sticky row's top line is 1px solid in the top side's colour; a device that sets none keeps the wider device's.
	$sgs_sticky_border       = sgs_border_colour_first( $attributes['actionsStickyBorderColour'] ?? null, 'top' );
	$sgs_sticky_border_hover = sgs_border_colour_first( $attributes['actionsStickyBorderColourHover'] ?? null, 'top' );
	$sgs_wider = 'desktop';
	foreach ( array( 'tablet', 'mobile' ) as $sgs_tier ) {
		$sgs_sticky_border[ $sgs_tier ] = '' !== $sgs_sticky_border[ $sgs_tier ] ? $sgs_sticky_border[ $sgs_tier ] : $sgs_sticky_border[ $sgs_wider ];
		$sgs_wider                      = $sgs_tier;
	}
	$sgs_sticky_has_hover = (bool) array_filter( $sgs_sticky_border_hover );
	$sgs_sticky_bleed  = sgs_css_single_length_value( (string) ( $attributes['actionsStickyBleed'] ?? '' ) );
	$sgs_sticky_shadow = sgs_shadow_decls( $attributes, array( 'base' => 'actionsStickyShadow', 'colour' => 'actionsStickyShadowColour' ), $block->name ?? '' );
	$sgs_sticky_pad    = is_array( $attributes['actionsStickyPadding'] ?? null ) ? $attributes['actionsStickyPadding'] : array();
	$sgs_sticky_box    = static function ( string $tier ) use ( $sgs_sticky_pad ): string {
		$order = array( 'desktop', 'tablet', 'mobile' );
		$box   = array();
		foreach ( array_slice( $order, 0, array_search( $tier, $order, true ) + 1 ) as $t ) {
			if ( is_array( $sgs_sticky_pad[ $t ] ?? null ) ) {
				$box = array_merge( $box, array_filter( $sgs_sticky_pad[ $t ], static fn( $x ) => '' !== (string) $x && null !== $x ) );
			}
		}
		return $box ? (string) sgs_box_object_longhands( $box, 'padding' ) : '';
	};
	$sgs_sticky_sel = '.' . $sgs_form_uid . ' .sgs-form__actions';
	$sgs_sticky_on_decls = static function ( string $tier ) use ( $sgs_sticky_bg, $sgs_sticky_border, $sgs_sticky_has_hover, $sgs_sticky_bleed, $sgs_sticky_shadow, $sgs_sticky_box ): string {
		$d  = 'position:sticky;bottom:0;z-index:5;';
		$d .= 'background-color:' . ( '' !== $sgs_sticky_bg ? $sgs_sticky_bg : 'transparent' ) . ';';
		// With a Hover colour the line reads a custom property, which the hover rule below changes.
		$line = $sgs_sticky_border[ $tier ];
		$d   .= '' !== $line ? 'border-top:1px solid ' . ( $sgs_sticky_has_hover ? 'var(--sgs-form-sticky-line,' . $line . ')' : $line ) . ';' : '';
		$d .= '' !== $sgs_sticky_bleed ? 'margin-inline:calc(-1 * ' . $sgs_sticky_bleed . ');' : '';
		$d .= $sgs_sticky_shadow['normal'] ? implode( ';', $sgs_sticky_shadow['normal'] ) . ';' : '';
		$box = $sgs_sticky_box( $tier );
		$d  .= '' !== $box ? $box . ';' : '';
		return $d;
	};
	$sgs_sticky_off_decls = 'position:static;bottom:auto;z-index:auto;background-color:transparent;border-top:var(--sgs-form-actions-border-width,0) var(--sgs-form-actions-border-style,solid) var(--sgs-form-actions-border-colour,currentcolor);margin-inline:0;box-shadow:none;padding:0;padding-top:var(--sgs-form-actions-space,var(--wp--preset--spacing--30,1rem));';
	$sgs_prev_decls       = '';
	foreach ( array( 'desktop' => null, 'tablet' => SGS_Breakpoints::TABLET_MAX, 'mobile' => SGS_Breakpoints::MOBILE_MAX ) as $sgs_tier => $sgs_max ) {
		$sgs_decls = $sgs_sticky_on[ $sgs_tier ] ? $sgs_sticky_on_decls( $sgs_tier ) : $sgs_sticky_off_decls;
		// Print a tier only where it differs from the one above; desktop prints only when sticky.
		if ( $sgs_decls === $sgs_prev_decls || ( 'desktop' === $sgs_tier && ! $sgs_sticky_on['desktop'] ) ) {
			$sgs_prev_decls = $sgs_decls;
			continue;
		}
		$sgs_prev_decls = $sgs_decls;
		$sgs_rule       = $sgs_sticky_sel . '{' . $sgs_decls . '}';
		if ( null === $sgs_max ) {
			$sgs_field_css .= $sgs_rule;
		} else {
			foreach ( SGS_Breakpoints::tier_at_rules( $sgs_max, false ) as $sgs_prefix ) {
				$sgs_field_css .= $sgs_prefix . $sgs_rule . '}';
			}
		}
	}
	// Keep a focused field clear of the pinned row.
	if ( in_array( true, $sgs_sticky_on, true ) ) {
		// The line's Hover colour: the row is not focusable, so this is the pointer hover alone.
		foreach ( array_filter( array_filter( $sgs_sticky_border ) ? $sgs_sticky_border_hover : array() ) as $sgs_tier => $sgs_line ) {
			$sgs_rule       = sgs_hover_state_rules( $sgs_sticky_sel, '--sgs-form-sticky-line:' . $sgs_line, ':focus-visible' );
			$sgs_field_css .= 'desktop' === $sgs_tier ? $sgs_rule : SGS_Breakpoints::media( $sgs_tier ) . '{' . $sgs_rule . '}';
		}
		$sgs_field_css .= '.' . $sgs_form_uid . '{scroll-padding-bottom:6rem;}';
	}
}

if ( '' !== $sgs_field_css ) {
	if ( ! in_array( $sgs_form_uid, $sgs_form_supports_classes, true ) ) {
		$sgs_form_supports_classes[] = $sgs_form_uid;
	}
	$sgs_form_supports_css .= $sgs_field_css;
}

$submit_colour_hover           = $attributes['submitColourHover'] ?? '';
$submit_colour_gradient_hover  = $attributes['submitColourHoverGradient'] ?? '';
$submit_colour_effective_hover = sgs_resolve_text_colour_or_gradient( $submit_colour_hover, $submit_colour_gradient_hover );
if ( '' !== $submit_colour_effective_hover ) {
	$submit_colour_effective_hover_decl = sgs_text_colour_decl( $submit_colour_effective_hover );
	if ( '' !== $submit_colour_effective_hover_decl ) {
		$scoped_css[] = sgs_hover_state_rules( '.' . $sgs_form_uid . ' .sgs-form__button--submit', $submit_colour_effective_hover_decl );
	}
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule( '.' . $sgs_form_uid . ' .sgs-form__button--submit:hover', $submit_colour_effective_hover );
}

// Progress-bar colour custom-property VALUE (FR-32-4) — scoped rule on
// `.uid .sgs-form__progress`, NOT an inline `style="--x:y"` attribute. Uses the
// SAME uid as the color/border/typography/submit-button supports above
// (minted eagerly here when none of those already needed one) so everything
// lands in ONE scoped <style>. progressBarColourGradient sibling (2026-09-04)
// — the gradient wins when set; flat colour acts as fallback. HOVER SIBLING
// (2026-09-06, hover-sibling closeout) — the same 5-arg call now also emits
// -hover/-hover-gradient custom-property siblings, consumed by a new
// .sgs-form__progress-bar:hover/:focus-visible rule in style.css. Unset
// hover attrs mean the two extra decls are simply never appended, so an
// untouched form stays byte-identical.
$progress_colour_decls = function_exists( 'sgs_custom_property_gradient_decls' )
	? sgs_custom_property_gradient_decls(
		'sgs-progress-colour',
		(string) $progress_colour,
		(string) $progress_colour_gradient,
		(string) ( $attributes['progressBarColourHover'] ?? '' ),
		(string) ( $attributes['progressBarColourHoverGradient'] ?? '' )
	)
	: array();
if ( ! empty( $progress_colour_decls ) ) {
	if ( ! in_array( $sgs_form_uid, $sgs_form_supports_classes, true ) ) {
		// The uid is hoisted above; this now registers the CLASS exactly once. It
		// used to key on empty($sgs_form_uid), which the hoist made permanently
		// false -- so the class stopped being added and .{uid}.sgs-form matched nothing.
		$sgs_form_supports_classes[] = $sgs_form_uid;
	}
	$sgs_form_supports_css .= '.' . $sgs_form_uid . ' .sgs-form__progress{' . implode( ';', $progress_colour_decls ) . ';}';
}

// Prev-button, tile + file-label hover colours — moved off style.css hardcoded
// `:hover` rules into scoped attribute-driven CSS (mirrors the submit-button
// pattern above). Uses the SAME uid so everything lands in ONE scoped <style>.
$sgs_form_prev_css = function_exists( 'sgs_button_element_style_css' )
	? sgs_button_element_style_css( $attributes, 'prev', '.' . $sgs_form_uid . ' .sgs-form__button--prev' )
	: '';
if ( '' !== $sgs_form_prev_css ) {
	if ( ! in_array( $sgs_form_uid, $sgs_form_supports_classes, true ) ) {
		$sgs_form_supports_classes[] = $sgs_form_uid;
	}
	$sgs_form_supports_css .= $sgs_form_prev_css;
}

// Next-button colours — the same helper and attribute shapes as Previous, prefix 'next'.
$sgs_form_next_css = function_exists( 'sgs_button_element_style_css' )
	? sgs_button_element_style_css( $attributes, 'next', '.' . $sgs_form_uid . ' .sgs-form__button--next' )
	: '';
if ( '' !== $sgs_form_next_css ) {
	if ( ! in_array( $sgs_form_uid, $sgs_form_supports_classes, true ) ) {
		$sgs_form_supports_classes[] = $sgs_form_uid;
	}
	$sgs_form_supports_css .= $sgs_form_next_css;
}

// Next and Previous resting shadow, hover shadow and hover lift: the submit button's emitter under their own prefix.
foreach ( array( 'prev', 'next' ) as $sgs_form_nav_prefix ) {
	$sgs_form_nav_motion = sgs_form_submit_motion_css( '.' . $sgs_form_uid . ' .sgs-form__button--' . $sgs_form_nav_prefix, $attributes, $block->name ?? '', $sgs_form_nav_prefix );
	if ( '' !== $sgs_form_nav_motion ) {
		if ( ! in_array( $sgs_form_uid, $sgs_form_supports_classes, true ) ) {
			$sgs_form_supports_classes[] = $sgs_form_uid;
		}
		$sgs_form_supports_css .= $sgs_form_nav_motion;
	}
}

// Tile border: the colour, its gradient ring and the Hover of each, through the shared assembler. A tile has no width setting,
// so a ring is 2px thick.
$sgs_form_tile_sel        = '.' . $sgs_form_uid . ' .sgs-form-tile';
$sgs_form_tile_border_css = $sgs_form_print_border(
	sgs_border_element_decls(
		$attributes,
		'tile',
		$sgs_form_tile_sel,
		array(
			'colour'     => array(
				'base'           => 'tileBorderColour',
				'hover'          => 'tileBorderColourHover',
				'gradient'       => 'tileBorderColourGradient',
				'hover_gradient' => 'tileBorderColourHoverGradient',
			),
			'radius'     => false,
			'ring_width' => '2px',
		)
	),
	$sgs_form_tile_sel,
	':focus-within'
);
if ( '' !== $sgs_form_tile_border_css ) {
	if ( ! in_array( $sgs_form_uid, $sgs_form_supports_classes, true ) ) {
		$sgs_form_supports_classes[] = $sgs_form_uid;
	}
	$sgs_form_supports_css .= $sgs_form_tile_border_css;
}

// File-label border and background. The border (every part of it) is one sgs_border_element_decls() call; the background is
// sgs_fill_states_css() on the same selector. Each returns finished CSS for its own properties and the two are concatenated.
$sgs_form_file_label_sel = '.' . $sgs_form_uid . ' .sgs-form-field__file-label';

// The label's whole border (width, style, corners, colour, gradient ring and the Hover of each) comes from one assembler call; a
// ring with no width is 2px thick.
$sgs_zone_border          = sgs_border_element_decls(
	$attributes,
	'fileLabel',
	$sgs_form_file_label_sel,
	array(
		'colour'     => array(
			'base'           => 'fileLabelBorderColour',
			'hover'          => 'fileLabelBorderColourHover',
			'gradient'       => 'fileLabelBorderColourGradient',
			'hover_gradient' => 'fileLabelBorderColourHoverGradient',
		),
		'ring_width' => '2px',
	)
);
$sgs_form_file_border_css = $sgs_form_print_border( $sgs_zone_border, $sgs_form_file_label_sel, ':focus-within' );

$sgs_form_file_fill_css = function_exists( 'sgs_fill_states_css' )
	? sgs_fill_states_css(
		$sgs_form_file_label_sel,
		$attributes,
		array(
			'base'           => 'fileLabelBackgroundColour',
			'hover'          => 'fileLabelBackgroundColourHover',
			'gradient'       => 'fileLabelBackgroundColourGradient',
			'hover_gradient' => 'fileLabelBackgroundColourHoverGradient',
		)
	)
	: '';

// The file input covers the label, so the label is never pointed at or pressed: both halves of its hover rules, the
// mouse's `:hover` and a finger's `.sgs-pressed`, key on the zone instead (the native zone has no label and is handled below).
$sgs_form_file_zone_sel    = '.' . $sgs_form_uid . ' .sgs-form-field__file-zone:not(.sgs-form-field__file-zone--native)';
$sgs_form_file_label_parts = array( $sgs_form_file_label_sel . ':hover', $sgs_form_file_label_sel . '.sgs-pressed' );
$sgs_form_file_zone_parts  = array( $sgs_form_file_zone_sel . ':hover .sgs-form-field__file-label', $sgs_form_file_zone_sel . '.sgs-pressed .sgs-form-field__file-label' );
$sgs_form_file_border_css  = str_replace( $sgs_form_file_label_parts, $sgs_form_file_zone_parts, $sgs_form_file_border_css );
$sgs_form_file_fill_css    = str_replace( $sgs_form_file_label_parts, $sgs_form_file_zone_parts, $sgs_form_file_fill_css );

// A native-look file field (zoneStyle 'native') has no label element: the file-label colours paint the
// input itself. Each emitter is called on its own selector so the hover suffix lands on it, and no
// gradient is passed (an input has no pseudo-element to carry a ring). Printed only when a native field
// sits in the form, so every other form is unchanged.
if ( str_contains( (string) $content, 'sgs-form-field__file-zone--native' ) ) {
	$sgs_form_file_native_sel = '.' . $sgs_form_uid . ' .sgs-form-field__file-zone--native .sgs-form-field__file-input';
	$sgs_form_file_border_css .= $sgs_form_print_border(
		\SGS\Blocks\Forms\file_zone_native_border_decls( $attributes, $sgs_form_file_native_sel ),
		$sgs_form_file_native_sel,
		':focus-within'
	);
	if ( function_exists( 'sgs_fill_states_css' ) ) {
		$sgs_form_file_fill_css .= sgs_fill_states_css(
			$sgs_form_file_native_sel,
			$attributes,
			array(
				'base'  => 'fileLabelBackgroundColour',
				'hover' => 'fileLabelBackgroundColourHover',
			)
		);
	}
}

if ( '' !== $sgs_form_file_border_css || '' !== $sgs_form_file_fill_css ) {
	if ( ! in_array( $sgs_form_uid, $sgs_form_supports_classes, true ) ) {
		$sgs_form_supports_classes[] = $sgs_form_uid;
	}
	$sgs_form_supports_css .= $sgs_form_file_border_css . $sgs_form_file_fill_css;
}

// Upload zone box and icon: padding, border width, style and corner radius, gap, and the icon holder's size, fill,
// colour and radius. The zone's colours are printed above; every value here is opt-in and an unset one prints nothing.
$sgs_zone_css = '';
$sgs_zone_css .= sgs_emit_responsive_css(
	$sgs_form_file_label_sel,
	array(
		array(
			'value'        => sgs_responsive_normalise_object( $attributes['fileLabelPadding'] ?? null, true ),
			'css'          => 'padding',
			'box'          => true,
			'unit_default' => 'px',
		),
		array(
			'value'        => sgs_responsive_normalise_object( $attributes['fileLabelGap'] ?? null ),
			'css'          => 'gap',
			'unit_default' => 'px',
		),
	)
);
$sgs_zone_icon_sel    = '.' . $sgs_form_uid . ' .sgs-form-field__file-icon';
$sgs_zone_icon_fill   = sgs_fill_decls( $attributes, array( 'base' => 'fileIconBackground' ) );
$sgs_zone_icon_text   = sgs_text_decls( $attributes, array( 'base' => 'fileIconColour' ) );
$sgs_zone_icon_radius = sgs_border_element_decls( $attributes, 'fileIcon', $sgs_zone_icon_sel, array( 'radius' => 'fileIconRadius' ) );
$sgs_zone_icon_decls  = array_merge( $sgs_zone_icon_fill['normal'], $sgs_zone_icon_text['normal'], $sgs_zone_icon_radius['base'] );
if ( $sgs_zone_icon_decls ) {
	$sgs_zone_css .= $sgs_zone_icon_sel . '{' . implode( ';', $sgs_zone_icon_decls ) . ';}';
}
foreach ( array( 'tablet', 'mobile' ) as $sgs_zone_tier ) {
	if ( $sgs_zone_icon_radius[ $sgs_zone_tier ] ) {
		$sgs_zone_css .= sgs_emit_tier_decls( $sgs_zone_icon_sel, array( $sgs_zone_tier => $sgs_zone_icon_radius[ $sgs_zone_tier ] ) );
	}
}
$sgs_zone_css .= sgs_emit_responsive_css(
	$sgs_zone_icon_sel,
	array(
		array(
			'value'        => sgs_responsive_normalise_object( $attributes['fileIconBoxSize'] ?? null ),
			'css'          => 'width',
			'unit_default' => 'px',
		),
		array(
			'value'        => sgs_responsive_normalise_object( $attributes['fileIconBoxSize'] ?? null ),
			'css'          => 'height',
			'unit_default' => 'px',
		),
	)
);
$sgs_zone_css .= sgs_emit_responsive_css(
	$sgs_zone_icon_sel . ' svg',
	array(
		array(
			'value'        => sgs_responsive_normalise_object( $attributes['fileIconSize'] ?? null ),
			'css'          => 'width',
			'unit_default' => 'px',
		),
		array(
			'value'        => sgs_responsive_normalise_object( $attributes['fileIconSize'] ?? null ),
			'css'          => 'height',
			'unit_default' => 'px',
		),
	)
);
if ( '' !== $sgs_zone_css ) {
	if ( ! in_array( $sgs_form_uid, $sgs_form_supports_classes, true ) ) {
		$sgs_form_supports_classes[] = $sgs_form_uid;
	}
	$sgs_form_supports_css .= $sgs_zone_css;
}

$sgs_sent_message = sgs_form_sent_tokens( sgs_rich_text_kses( (string) $success_message ) );
// The message shown with the form kept in place, printed below it or beside its button.
$sgs_sent_beside  = ! $sgs_form_sent_replaces && 'beside' === ( $attributes['successMessagePlace'] ?? '' ) && ( $is_multi_step || ! $has_own_submit );
$sgs_inplace_html = $sgs_form_sent_replaces ? '' : '<div class="sgs-form__message sgs-form__message--success" role="alert" aria-live="polite" data-wp-bind--hidden="!context.submitted">' . $sgs_sent_message . '</div>';

// ── Build inner HTML ───────────────────────────────────────────────────────
// Capture the form interior (progress bar + <form> + messages) as a string
// so it can be passed to SGS_Container_Wrapper::render() as $inner_html.

// Field stagger (Spec 38A FR-38A-26): the fields are inner blocks printed straight into the form, so the container's stored
// `sgsMotion.stagger` becomes one scoped delay rule per field (`.sgs-form-field`), found by its `data-sgs-loop-i` index.
// Null (no stagger) leaves the fields untagged; the string is only non-empty where the collector never flushes (the editor preview).
$sgs_form_loop_tagged = \SGS\Blocks\Motion\Sgs_Motion_Loop_Delays::tag_by_class( (string) $content, 'sgs-form-field' );
$sgs_form_loop_style  = \SGS\Blocks\Motion\Sgs_Motion_Loop_Delays::item_array( 'sgs/form', $sgs_form_uid, $attributes, $sgs_form_loop_tagged['count'], '.sgs-form-field' );
if ( null !== $sgs_form_loop_style ) {
	$content = $sgs_form_loop_tagged['html'];
}

// Saved progress (Spec 04 FR-4-9): the notice shows only when the setting is on; view.js stores every field and the step in
// localStorage and switches the wording to the saved label. The dot colour is a scoped rule, never an inline style.
$sgs_form_saved_on = ! empty( $attributes['savedProgress'] );
if ( $sgs_form_saved_on ) {
	$sgs_form_saved_dot = function_exists( 'sgs_colour_value' ) ? sgs_colour_value( (string) ( $attributes['savedProgressDotColour'] ?? '' ) ) : '';
	if ( '' !== $sgs_form_saved_dot ) {
		if ( ! in_array( $sgs_form_uid, $sgs_form_supports_classes, true ) ) {
			$sgs_form_supports_classes[] = $sgs_form_uid;
		}
		$sgs_form_supports_css .= '.' . $sgs_form_uid . ' .sgs-form__saved-dot{background-color:' . $sgs_form_saved_dot . ';}';
	}
}

ob_start();

// One row holds the step counter and the saved-progress notice, the counter at the left and the notice at the right.
if ( $sgs_form_counter_on ) {
	$sgs_form_counter_text = str_replace(
		array( '%1$d', '%2$d' ),
		array( '1', (string) (int) $total_steps ),
		$sgs_form_counter_label
	);
	if ( $sgs_form_counter_names ) {
		// The counter and the step name travel together, so the row keeps them at its left.
		$sgs_form_counter_name = str_replace( '%3$s', (string) ( $context['stepNames'][0] ?? '' ), $sgs_form_counter_suffix );
		echo '<div class="sgs-form__status-row"><span class="sgs-form__step-counter"><span data-wp-text="state.stepCounterText">' . esc_html( $sgs_form_counter_text ) . '</span>'
			. '<span class="sgs-form__step-counter-name" data-wp-text="state.stepCounterNameText">' . esc_html( $sgs_form_counter_name ) . '</span></span>';
	} else {
		echo '<div class="sgs-form__status-row"><span class="sgs-form__step-counter" data-wp-text="state.stepCounterText">' . esc_html( $sgs_form_counter_text ) . '</span>';
	}
}

if ( $sgs_form_saved_on ) :
	$sgs_form_saved_label      = trim( (string) ( $attributes['savedProgressLabel'] ?? '' ) );
	$sgs_form_saved_done_label = trim( (string) ( $attributes['savedProgressSavedLabel'] ?? '' ) );
	$sgs_form_saved_label      = '' !== $sgs_form_saved_label ? $sgs_form_saved_label : __( 'Saves as you go', 'sgs-blocks' );
	$sgs_form_saved_done_label = '' !== $sgs_form_saved_done_label ? $sgs_form_saved_done_label : __( 'Progress saved', 'sgs-blocks' );
	?>
<p class="sgs-form__saved-notice">
	<span class="sgs-form__saved-dot" aria-hidden="true"></span>
	<span class="sgs-form__saved-text" role="status" data-saved-label="<?php echo esc_attr( sgs_rich_text_kses( $sgs_form_saved_done_label, false ) ); ?>"><?php echo sgs_rich_text_kses( $sgs_form_saved_label, false ); ?></span>
</p>
	<?php
endif;

if ( $sgs_form_counter_on ) {
	echo '</div>';
}

if ( $is_multi_step ) :
	?>
	<div class="sgs-form__progress-wrapper">
		<div
			class="sgs-form__progress"
			role="progressbar"
			aria-label="<?php esc_attr_e( 'Form progress', 'sgs-blocks' ); ?>"
			aria-valuenow="0"
			aria-valuemin="0"
			aria-valuemax="100"
			data-wp-bind--aria-valuenow="state.progressPercent"
		>
			<div class="sgs-form__progress-bar" data-wp-style--width="state.progressWidth" aria-hidden="true"></div>
		</div>
		<nav class="sgs-form__progress-steps<?php echo 'tick' === (string) ( $attributes['stepCompletedIcon'] ?? '' ) ? ' sgs-form__progress-steps--tick' : ''; ?>" aria-label="<?php esc_attr_e( 'Form steps', 'sgs-blocks' ); ?>">
			<?php foreach ( $steps as $index => $step ) : ?>
				<?php
				$step_context = wp_json_encode( array( 'stepIndex' => $index ) );
				?>
				<button
					type="button"
					class="sgs-form__progress-step"
					data-wp-context='<?php echo $step_context; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_json_encode output ?>'
					data-wp-on--click="actions.goToStep"
					data-wp-class--sgs-form__progress-step--active="state.isStepActive"
					data-wp-class--sgs-form__progress-step--completed="state.isStepCompleted"
					aria-label="<?php echo esc_attr( sprintf( 'Go to %s', sgs_authored_text_plain( $step['label'] ) ) ); ?>"
					data-wp-bind--aria-current="state.isStepActive"
					data-wp-bind--disabled="state.isStepLocked"
				>
					<span class="sgs-form__progress-step-number"><span class="sgs-form__progress-step-numeral"><?php echo absint( $index + 1 ); ?></span><?php if ( 'tick' === (string) ( $attributes['stepCompletedIcon'] ?? '' ) ) : ?><svg class="sgs-form__progress-step-tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><?php endif; ?></span>
					<span class="sgs-form__progress-step-label"><?php echo sgs_rich_text_kses( $step['label'], false ); ?></span>
				</button>
			<?php endforeach; ?>
		</nav>
	</div>
<?php endif; ?>

<?php
// ACCESSIBLE NAME. Without an accessible name every SGS form is a real WCAG 2.1
// gap when a page carries more than one form — a screen-reader user hears
// "form" twice with nothing to tell them apart.
//
// Rendered as aria-label rather than a visible heading DELIBERATELY: a visible title
// is the operator's own sgs/heading block placed above the form, and emitting a
// second one would duplicate it and fight their layout. The name is metadata about
// the form, so it belongs in the accessible name.
//
// Emitted only when non-empty: an `aria-label=""` is worse than none (it can strip a
// naming fallback), so the whole attribute is omitted rather than emitted blank.
$sgs_form_label      = trim( (string) $form_name );
$sgs_form_label_attr = '' !== $sgs_form_label
	? ' aria-label="' . esc_attr( $sgs_form_label ) . '"'
	: '';
?>
<form class="sgs-form__inner" method="post" novalidate<?php echo $sgs_form_label_attr; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built immediately above from esc_attr(). ?> data-wp-on--submit="actions.submitForm">

	<input type="hidden" name="_sgs_form_id" value="<?php echo esc_attr( $form_id ); ?>" />

	<?php if ( $honeypot ) : ?>
		<?php // No-inline contract (§A): position/left/width/height/overflow moved to the pre-existing .sgs-form__honeypot rule in style.css — this div carries only its class. ?>
		<div class="sgs-form__honeypot" aria-hidden="true">
			<label for="sgs_hp_<?php echo esc_attr( $form_id ); ?>"><?php esc_html_e( 'Leave this field empty', 'sgs-blocks' ); ?></label>
			<input type="text" id="sgs_hp_<?php echo esc_attr( $form_id ); ?>" name="sgs_hp_<?php echo esc_attr( $form_id ); ?>" tabindex="-1" autocomplete="off" />
		</div>
	<?php endif; ?>

	<?php echo $content; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- InnerBlocks output, pre-rendered and escaped by WordPress. ?>

	<?php if ( $is_multi_step || ! $has_own_submit ) : ?>
	<div class="sgs-form__actions"><?php echo $sgs_actions_note_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from sgs_rich_text_kses() or empty. ?>

		<?php if ( $is_multi_step ) : ?>
			<button
				type="button"
				class="sgs-form__button sgs-form__button--prev<?php echo esc_attr( $sgs_nav_icon_class ); ?>"
				data-wp-on--click="actions.prevStep"
				data-wp-bind--hidden="state.isFirstStep"
			>
				<?php echo $sgs_nav_icon_html_start . sgs_rich_text_kses( is_string( $attributes['prevLabel'] ?? null ) && '' !== trim( $attributes['prevLabel'] ) ? $attributes['prevLabel'] : __( 'Previous', 'sgs-blocks' ), false ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the icon is sgs_get_lucide_icon() SVG or empty, the label is kses'd. ?>
			</button>

			<button
				type="button"
				class="sgs-form__button sgs-form__button--next<?php echo esc_attr( $sgs_nav_icon_class ); ?>"
				data-wp-on--click="actions.nextStep"
				data-wp-bind--hidden="state.isLastStep"
			>
				<?php echo sgs_rich_text_kses( is_string( $attributes['nextLabel'] ?? null ) && '' !== trim( $attributes['nextLabel'] ) ? $attributes['nextLabel'] : __( 'Next', 'sgs-blocks' ), false ) . $sgs_nav_icon_html_end; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the label is kses'd, the icon is sgs_get_lucide_icon() SVG or empty. ?>
			</button>
		<?php endif; ?>

		<?php if ( ! $has_own_submit ) : ?>
		<button
			type="submit"
			class="sgs-form__button sgs-form__button--submit sgs-form__button--<?php echo esc_attr( $submit_style ); ?><?php echo esc_attr( $sgs_nav_icon_class ); ?>"
			data-wp-bind--disabled="context.submitting"
			data-wp-bind--aria-busy="context.submitting"
			<?php if ( $is_multi_step ) : ?>
				data-wp-bind--hidden="!state.isLastStep"
			<?php endif; ?>
		>
			<?php if ( '' !== $sgs_sending_label ) : ?><?php echo $sgs_submit_icon_before ? $sgs_nav_icon_html_start : ''; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the icon is sgs_get_lucide_icon() SVG or kses'd custom SVG. ?><span class="sgs-form__button-label sgs-form__button-label--resting"><?php echo sgs_rich_text_kses( (string) $submit_label, false ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the label is kses'd. ?></span><span class="sgs-form__button-label sgs-form__button-label--sending"><?php echo sgs_rich_text_kses( $sgs_sending_label, false ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the label is kses'd. ?></span><?php echo $sgs_submit_icon_before ? '' : $sgs_nav_icon_html_end; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the icon is sgs_get_lucide_icon() SVG or empty. ?><?php else : ?><?php echo ( $sgs_submit_icon_before ? $sgs_nav_icon_html_start : '' ) . sgs_rich_text_kses( (string) $submit_label, false ) . ( $sgs_submit_icon_before ? '' : $sgs_nav_icon_html_end ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the label is kses'd, the icon is sgs_get_lucide_icon() SVG or empty. ?><?php endif; ?>
		</button>
		<?php endif; ?>
		<?php echo $sgs_sent_beside ? $sgs_inplace_html : ''; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the message is kses'd. ?>
	</div>
	<?php endif; ?>

</form>

<?php
if ( $sgs_form_sent_replaces ) :
	echo sgs_form_sent_view( $attributes, $sgs_sent_message, $sgs_sent_blocks ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from kses'd, escaped and pre-rendered parts.
else :
	echo $sgs_sent_beside ? '' : $sgs_inplace_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the message is kses'd.
	if ( '' !== $sgs_sent_blocks ) :
		echo '<div data-wp-bind--hidden="!context.submitted" hidden>' . $sgs_sent_blocks . '</div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- InnerBlocks output, pre-rendered and escaped by WordPress.
	endif;
endif;
?>

<div
	class="sgs-form__message sgs-form__message--error"
	role="alert"
	aria-live="assertive"
	data-wp-bind--hidden="!context.errorMessage"
	data-wp-text="context.errorMessage"
></div>
<?php
$inner_html = ob_get_clean();

// ── Root border (width, style, colour, gradient ring, radius at three tiers)
// through the shared assembler. The base rule prints before the tier rules. ──
$sgs_form_border = sgs_border_element_decls(
	$attributes,
	'',
	$sgs_form_sel,
	array(
		'colour' => array(
			'base'           => 'borderColour',
			'hover'          => 'borderColourHover',
			'gradient'       => 'borderColourGradient',
			'hover_gradient' => 'borderColourHoverGradient',
		),
	)
);
if ( $sgs_form_border['base'] ) {
	$sgs_form_supports_css .= $sgs_form_sel . '{' . implode( ';', $sgs_form_border['base'] ) . ';}';
}
$sgs_form_supports_css .= sgs_hover_state_rules( $sgs_form_sel, implode( ';', $sgs_form_border['hover'] ), ':focus-within' );
$sgs_form_supports_css .= implode( '', $sgs_form_border['rules'] );
if ( $sgs_form_border['tablet'] ) {
	$sgs_form_supports_css .= sgs_emit_tier_decls( $sgs_form_sel, array( 'tablet' => $sgs_form_border['tablet'] ) );
}
if ( $sgs_form_border['mobile'] ) {
	$sgs_form_supports_css .= sgs_emit_tier_decls( $sgs_form_sel, array( 'mobile' => $sgs_form_border['mobile'] ) );
}

// ── WS-4 wrapper via SGS_Container_Wrapper ─────────────────────────────────
// tag='div' — the form block outer wrapper is always a <div>; the <form>
// element is the inner .sgs-form__inner child.
// extra_attrs carry ALL Interactivity API data-* + form-specific identifiers
// that view.js / the store / REST handler depend on.
// extra_classes carries 'sgs-form' + the uid +
// re-added preset has-* classes computed above (color/typography/border are
// block-private, scoped in $sgs_form_supports_css).
$sgs_form_output = SGS_Container_Wrapper::render(
	$attributes,
	$block,
	$inner_html,
	'layout',
	array(
		'tag'           => 'div',
		'extra_classes' => $sgs_form_supports_classes,
		'extra_attrs'   => array(
			'data-wp-interactive'    => 'sgs/form',
			'data-wp-context'        => wp_json_encode( $context ),
			'data-form-id'           => esc_attr( $form_id ),
			'data-store-submissions' => $store_submissions ? 'true' : 'false',
			'data-saved-progress'    => $sgs_form_saved_on ? 'true' : 'false',
		) + ( empty( $attributes['successHidesBeside'] ) ? array() : array( 'data-sgs-hides-beside' => 'true' ) ),
	)
);

if ( '' !== $sgs_form_supports_css ) {
	// wp_strip_all_tags (NOT esc_html) blocks a </style> breakout while leaving
	// CSS combinators intact — $sgs_form_supports_css is entirely style-engine-
	// generated or built from sgs_colour_value()/sanitised values, so nothing
	// un-sanitised survives here.
	$sgs_form_output = '<style>' . wp_strip_all_tags( $sgs_form_supports_css ) . '</style>' . $sgs_form_output;
}
$sgs_form_output = (string) $sgs_form_loop_style . $sgs_form_output;

// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped -- SGS_Container_Wrapper::render() output is pre-sanitised; the prepended <style> is pre-sanitised above.
echo $sgs_form_output;
// phpcs:enable WordPress.Security.EscapeOutput.OutputNotEscaped
