<?php
/**
 * Server-side render for sgs/product-search.
 *
 * Renders an accessible combobox search form with a no-JS fallback.
 *
 * No-JS behaviour: the <form method="get"> submits to /?s={q}&post_type=product,
 * which the block theme's search template renders product-scoped.
 * With JS: view.js takes over, debounces keystrokes, calls the REST endpoint,
 * and populates the listbox with product suggestions.
 *
 * ARIA pattern: role=combobox on the input + aria-controls pointing at the
 * role=listbox <ul>. Live region (role=status aria-live=polite) announces
 * result counts and error messages.
 *
 * Security: all output is escaped. REST URL + i18n strings are carried on
 * data-attributes so view.js never touches raw PHP output.
 *
 * Display modes (FR-36-20 — ONE shared combobox implementation, $form_html,
 * reused unmodified across all three; only the wrapping chrome differs):
 *   inline-bar          — (default) always-visible search bar.
 *   icon-expand         — collapsed icon button that expands the search
 *                          panel via a native <details>/<summary> DISCLOSURE
 *                          element (FR-36-10). Works with JS disabled.
 *   full-screen-overlay — icon trigger that opens a native <dialog> DIALOG
 *                          (FR-36-10) by the shared drawer controller
 *                          (open/close/focus/inert, FR-36-7); dimmed by the
 *                          shared scrim while open. With scripts off, style.css
 *                          shows the dialog in place so the GET form works.
 *   command-palette      — Same <dialog> DIALOG + shared drawer
 *                          controller as full-screen-overlay
 *                          (deliberately NOT a second containment mechanism —
 *                          only the wrapper/dialog modifier class differs, so
 *                          CSS can render it as a smaller centred ~600px
 *                          modal with a blurred backdrop rather than a true
 *                          full-screen panel). Also opens on Ctrl/Cmd+K
 *                          (view.js) by dispatching a real click on the same
 *                          trigger button.
 * Aliases 'inline'/'icon' map onto 'inline-bar'/'icon-expand', so stored
 * instances keep rendering.
 *
 * @var array     $attributes Block attributes.
 * @var string    $content    InnerBlocks HTML (unused — dynamic block).
 * @var \WP_Block $block      Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

// padding/margin are owned tier-object attrs {desktop,tablet,mobile}.
// Normalise once, into fresh locals only -- never write back into
// $attributes.
// sgs_responsive_normalise_object() lives in helpers-responsive.php,
// which this file's own render-helpers.php require below WOULD load --
// but too late, since these two calls run before that require executes.
// A block whose render.php is the first SGS block PHP to run in a request
// (e.g. the site-header navigation bar, present on every page) would
// otherwise fatal with "Call to undefined function". Requiring the
// defining file directly, here, removes the load-order dependency.
require_once dirname( __DIR__, 3 ) . '/includes/helpers-responsive.php';
$sgs_tor_padding_tiers  = sgs_responsive_normalise_object( $attributes['padding'] ?? null, true );
$sgs_tor_margin_tiers   = sgs_responsive_normalise_object( $attributes['margin'] ?? null, true );
$sgs_tor_padding_desktop = is_array( $sgs_tor_padding_tiers['desktop'] ) ? $sgs_tor_padding_tiers['desktop'] : array();
$sgs_tor_margin_desktop  = is_array( $sgs_tor_margin_tiers['desktop'] ) ? $sgs_tor_margin_tiers['desktop'] : array();


require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';

// ---------------------------------------------------------------------------
// NO-INLINE (per-block no-inline migration contract): a CSS-length sanitiser
// for hand-built box shorthand values (mirrors sgs/label + sgs/heading).
// ---------------------------------------------------------------------------

// -------------------------------------------------------------------------
// Attributes.
// -------------------------------------------------------------------------
$placeholder = ! empty( $attributes['placeholder'] )
	? $attributes['placeholder']
	: __( 'Search products…', 'sgs-blocks' );

$button_label = ! empty( $attributes['buttonLabel'] )
	? $attributes['buttonLabel']
	: __( 'Search', 'sgs-blocks' );
// The label is typed rich text: markup in the visible text, plain words wherever it is an accessible name.
$button_label_plain = sgs_authored_text_plain( $button_label );

// FR-36-20 MUST: ≤10 desktop / 4–8 mobile — both caps are clamped server-side
// so a stored value can never widen past the spec ceiling regardless of what
// the editor sent. `maxResults` is a TIER OBJECT — ONE attr
// holding {desktop,tablet,mobile}. Tablet has no design-distinct cap
// (Baymard's mobile-only finding — see edit.js), so it inherits the desktop
// cap/value.
$max_results_tiers  = sgs_responsive_normalise_object( $attributes['maxResults'] ?? null );
$max_results        = isset( $max_results_tiers['desktop'] ) && '' !== $max_results_tiers['desktop'] && null !== $max_results_tiers['desktop'] ? max( 1, min( 10, (int) $max_results_tiers['desktop'] ) ) : 10;
$max_results_mobile = isset( $max_results_tiers['mobile'] ) && '' !== $max_results_tiers['mobile'] && null !== $max_results_tiers['mobile'] ? max( 4, min( 8, (int) $max_results_tiers['mobile'] ) ) : 6;

// Validate display mode. FR-36-20: inline-bar | icon-expand |
// full-screen-overlay | command-palette.
// The alias map keeps stored 'inline'/'icon' instances rendering as
// 'inline-bar'/'icon-expand'.
$sgs_ps_display_aliases = array(
	'inline' => 'inline-bar',
	'icon'   => 'icon-expand',
);
$display_raw            = (string) ( $attributes['displayMode'] ?? 'inline-bar' );
$display_raw            = $sgs_ps_display_aliases[ $display_raw ] ?? $display_raw;
$display                = in_array( $display_raw, array( 'inline-bar', 'icon-expand', 'full-screen-overlay', 'command-palette' ), true )
	? $display_raw
	: 'inline-bar';

// full-screen-overlay AND command-palette both open a <dialog> DIALOG through
// the SAME shared drawer controller — command-palette is deliberately
// NOT a second containment mechanism, only a CSS modifier class differs.
$sgs_ps_is_dialog_mode = in_array( $display, array( 'full-screen-overlay', 'command-palette' ), true );

// -------------------------------------------------------------------------
// -------------------------------------------------------------------------
// NO-INLINE scoped-styling uid (separate from the ARIA uid above — a CLASS,
// not an id, matching the sgs/label / sgs/heading / sgs/container pattern).
// Deterministic per attribute-set so repeat renders reuse the same class.
// -------------------------------------------------------------------------
$sgs_style_uid = 'sgs-ps-' . substr( md5( wp_json_encode( $attributes ) ), 0, 8 );
$sgs_style_sel = '.' . $sgs_style_uid . '.wp-block-sgs-product-search';

// Colour overrides — 4 client-controllable colour rows,
// each routed through the conformant shared helper for its DB mechanism
// rather than a bare custom-property array literal
// (block_attributes.css_property).
// inputBorderColour (border-color, css_element=input) routes through
// sgs_border_states_css() -- .claude/rules/colour-emission.md "Colour EMISSION helpers".
// listboxBackgroundColour / resultHoverBackgroundColour /
// matchHighlightColour (background-color, css_element=results/
// result-title) route through sgs_custom_property_gradient_decls() -- the
// same background/border custom-property-gradient shape used on
// brand-strip/post-grid/social-icons/form/gallery/before-after.
// $sgs_ps_input_sel/$sgs_ps_results_sel are declared here (ahead of
// $sgs_ps_border_sel below) because the border row keys off them.
// -------------------------------------------------------------------------
$sgs_ps_input_sel   = '.' . $sgs_style_uid . ' .sgs-product-search__input';
$sgs_ps_results_sel = '.' . $sgs_style_uid . ' .sgs-product-search__results';

// -- inputBorderColour: paints the search input's border AND (a
// KNOWN MODELLING LIMIT, see block.json's "input" element _note) the
// listbox's border, which shares the same attributes. One assembler call per
// element, so a gradient ring lands on each. --
$sgs_ps_input_border_css = array();
foreach ( array( $sgs_ps_input_sel, $sgs_ps_results_sel ) as $sgs_ps_part_sel ) {
	$sgs_ps_part = sgs_border_element_decls(
		$attributes,
		'input',
		$sgs_ps_part_sel,
		array(
			'colour' => array(
				'base'           => 'inputBorderColour',
				'hover'          => 'inputBorderColourHover',
				'gradient'       => 'inputBorderColourGradient',
				'hover_gradient' => 'inputBorderColourHoverGradient',
			),
			'radius' => false,
		)
	);
	if ( $sgs_ps_part['base'] ) {
		$sgs_ps_input_border_css[] = $sgs_ps_part_sel . '{' . implode( ';', $sgs_ps_part['base'] ) . ';}';
	}
	if ( $sgs_ps_part['hover'] ) {
		$sgs_ps_input_border_css[] = sgs_hover_state_rules( $sgs_ps_part_sel, implode( ';', $sgs_ps_part['hover'] ), ':focus-within' );
	}
	$sgs_ps_input_border_css = array_merge( $sgs_ps_input_border_css, $sgs_ps_part['rules'] );
	if ( $sgs_ps_part['tablet'] ) {
		$sgs_ps_input_border_css[] = sgs_emit_tier_decls( $sgs_ps_part_sel, array( 'tablet' => $sgs_ps_part['tablet'] ) );
	}
	if ( $sgs_ps_part['mobile'] ) {
		$sgs_ps_input_border_css[] = sgs_emit_tier_decls( $sgs_ps_part_sel, array( 'mobile' => $sgs_ps_part['mobile'] ) );
	}
}

// -- listboxBackgroundColour / resultHoverBackgroundColour
// / matchHighlightColour: bare custom-property VALUES; style.css's existing
// var(--sgs-ps-*) rules consume each (the 3 background-color rows each gain
// one sibling background-image line + a hover-state rule consuming the
// *-hover(-gradient) pair). --
$sgs_ps_fill_decls = array_merge(
	sgs_custom_property_gradient_decls(
		'sgs-ps-listbox-bg',
		(string) ( $attributes['listboxBackgroundColour'] ?? '' ),
		(string) ( $attributes['listboxBackgroundColourGradient'] ?? '' ),
		(string) ( $attributes['listboxBackgroundColourHover'] ?? '' ),
		(string) ( $attributes['listboxBackgroundColourHoverGradient'] ?? '' )
	),
	sgs_custom_property_gradient_decls(
		'sgs-ps-result-hover-bg',
		(string) ( $attributes['resultHoverBackgroundColour'] ?? '' ),
		(string) ( $attributes['resultHoverBackgroundColourGradient'] ?? '' ),
		(string) ( $attributes['resultHoverBackgroundColourHover'] ?? '' ),
		(string) ( $attributes['resultHoverBackgroundColourHoverGradient'] ?? '' )
	),
	sgs_custom_property_gradient_decls(
		'sgs-ps-mark-bg',
		(string) ( $attributes['matchHighlightColour'] ?? '' ),
		(string) ( $attributes['matchHighlightColourGradient'] ?? '' ),
		(string) ( $attributes['matchHighlightColourHover'] ?? '' ),
		(string) ( $attributes['matchHighlightColourHoverGradient'] ?? '' )
	)
);

// -------------------------------------------------------------------------
// Unique IDs for ARIA wiring (stable per request — not per page-load).
// All echoed inline with esc_attr() at the echo site (WPCS requirement).
// -------------------------------------------------------------------------
$uid       = wp_unique_id( 'sgs-product-search-' );
$input_id  = $uid . '-input';
$list_id   = $uid . '-listbox';
$status_id = $uid . '-status';
$label_id  = $uid . '-label';
// Dialog modes only — the <dialog> id is the drawer controller's drawerRef (FR-36-20: never a second utility).
$dialog_id = $uid . '-dialog';

$sgs_scoped_css = array();

// --- Border (Block Customisation Standard — wrapper-level border control).
// Keyed on the BARE uid class (not $sgs_style_sel's wrapper-qualified form),
// for the SAME reason as the colour overrides below: view.js reparents the
// <dialog> in overlay/command-palette display modes out of the wrapper, and
// the dialog carries this uid class directly so the rule keeps matching it.
// Box-object interface contract §1/§2: borderWidth is an SGS custom OBJECT
// attr { top, right, bottom, left }, no tiers. Colour resolution (flat vs
// gradient, base + hover) is delegated to sgs_border_element_decls(). ---
$sgs_ps_border_sel = '.' . $sgs_style_uid;
$sgs_ps_border     = sgs_border_element_decls(
	$attributes,
	'',
	$sgs_ps_border_sel,
	array(
		'colour' => array(
			'base'           => 'borderColour',
			'hover'          => 'borderColourHover',
			'gradient'       => 'borderColourGradient',
			'hover_gradient' => 'borderColourHoverGradient',
		),
	)
);
if ( $sgs_ps_border['base'] ) {
	$sgs_scoped_css[] = "{$sgs_ps_border_sel}{" . implode( ';', $sgs_ps_border['base'] ) . ';}';
}
if ( $sgs_ps_border['hover'] ) {
	$sgs_scoped_css[] = sgs_hover_state_rules( $sgs_ps_border_sel, implode( ';', $sgs_ps_border['hover'] ), ':focus-within' );
}
$sgs_scoped_css = array_merge( $sgs_scoped_css, $sgs_ps_border['rules'] );
if ( $sgs_ps_border['tablet'] ) {
	$sgs_scoped_css[] = sgs_emit_tier_decls( $sgs_ps_border_sel, array( 'tablet' => $sgs_ps_border['tablet'] ) );
}
if ( $sgs_ps_border['mobile'] ) {
	$sgs_scoped_css[] = sgs_emit_tier_decls( $sgs_ps_border_sel, array( 'mobile' => $sgs_ps_border['mobile'] ) );
}

// --- Colour overrides (input border / focus ring / listbox background /
// result-hover background / match highlight) — finished CSS from the
// border call above, plus scoped custom-property VALUES (no-inline
// contract: this is a <style> rule, not an inline style="" attribute) for
// the flat focus-ring row and the three fill rows, only emitted when at
// least one has a client-set value. style.css consumes each var via
// var(--sgs-ps-*, existing-token-default). ---
$sgs_scoped_css = array_merge( $sgs_scoped_css, $sgs_ps_input_border_css );
if ( $sgs_ps_fill_decls ) {
	// Keyed on the uid class ALONE (not $sgs_style_sel's wrapper-qualified
	// form) so the rule also matches the <dialog> once view.js reparents it
	// out of the wrapper — see the dialog markup below for why it carries
	// this same class.
	$sgs_scoped_css[] = '.' . $sgs_style_uid . '{' . implode( ';', $sgs_ps_fill_decls ) . ';}';
}

// --- Result thumbnail Fit (Spec 49 §10.4: a small fixed thumbnail keeps its own attributes). view.js builds the
// results list from a live REST response, so there is no server-rendered <img> to class; the rule is scoped to the
// wrapper's $sgs_style_uid and matches each thumbnail view.js adds. ---
require_once dirname( __DIR__, 3 ) . '/includes/media/fixed-thumb-fit.php';
$sgs_ps_fit_css = sgs_fixed_thumb_fit_css( $attributes, 'sgs/product-search', '.' . $sgs_style_uid . ' .sgs-media-el' );
if ( '' !== $sgs_ps_fit_css ) {
	$sgs_scoped_css[] = $sgs_ps_fit_css;
}

// --- Search button: the built-in button kit's `submit` set (preset, colours, border, padding, width, type, min height and
// shadow). Keyed on the bare uid class for the same reason as the colour overrides (the dialog modes reparent the form out of
// the wrapper); `.sgs-product-search__form` lifts the weight to (0,3,0), level with the shared preset rule, which the kit's
// look rules follow. Every setting is unset by default, so the button keeps style.css's look (a fixed primary fill, an 8px
// radius) and a class string of ''. ---
$sgs_ps_submit_css = sgs_button_kit_css( $attributes, 'submit', '.' . $sgs_style_uid . ' .sgs-product-search__form .sgs-product-search__submit', array( 'element' => '.sgs-product-search__submit' ) );
if ( '' !== $sgs_ps_submit_css ) {
	$sgs_scoped_css[] = $sgs_ps_submit_css;
}
$sgs_ps_submit_classes = sgs_button_kit_classes( $attributes, 'submit', '.sgs-product-search__submit' );

// --- Base padding/margin — WP-native style.spacing objects (skip-serialised
// in block.json → not auto-inlined by get_block_wrapper_attributes()).
// Emitted scoped via the stable core style engine. ---

$sgs_spacing_args = array();
if ( ! empty( $sgs_tor_padding_desktop ) ) {
	$sgs_spacing_args['padding'] = $sgs_tor_padding_desktop;
}
if ( ! empty( $sgs_tor_margin_desktop ) ) {
	$sgs_spacing_args['margin'] = $sgs_tor_margin_desktop;
}
if ( ! empty( $sgs_spacing_args ) ) {
	$sgs_base_scoped = wp_style_engine_get_styles(
		array( 'spacing' => $sgs_spacing_args ),
		array( 'selector' => $sgs_style_sel )
	);
	if ( ! empty( $sgs_base_scoped['css'] ) ) {
		$sgs_scoped_css[] = $sgs_base_scoped['css'];
	}
}

// --- Responsive padding/margin tiers — SGS custom object attrs, longhands for
// the set sides and corners only, scoped @media on the SAME selector (contract: tablet
// max-width:1023.98px, mobile max-width:767.98px). ---
$sgs_padding_tablet_obj = is_array( $sgs_tor_padding_tiers['tablet'] ?? null ) ? $sgs_tor_padding_tiers['tablet'] : array();
$sgs_padding_mobile_obj = is_array( $sgs_tor_padding_tiers['mobile'] ?? null ) ? $sgs_tor_padding_tiers['mobile'] : array();
$sgs_margin_tablet_obj  = is_array( $sgs_tor_margin_tiers['tablet'] ?? null ) ? $sgs_tor_margin_tiers['tablet'] : array();
$sgs_margin_mobile_obj  = is_array( $sgs_tor_margin_tiers['mobile'] ?? null ) ? $sgs_tor_margin_tiers['mobile'] : array();

$sgs_padding_tab_val = sgs_box_object_longhands( $sgs_padding_tablet_obj, 'padding' );
$sgs_padding_mob_val = sgs_box_object_longhands( $sgs_padding_mobile_obj, 'padding' );
$sgs_margin_tab_val  = sgs_box_object_longhands( $sgs_margin_tablet_obj, 'margin' );
$sgs_margin_mob_val  = sgs_box_object_longhands( $sgs_margin_mobile_obj, 'margin' );

$sgs_tablet_decls = array();
if ( null !== $sgs_padding_tab_val ) {
	$sgs_tablet_decls[] = "{$sgs_padding_tab_val}";
}
if ( null !== $sgs_margin_tab_val ) {
	$sgs_tablet_decls[] = "{$sgs_margin_tab_val}";
}
if ( $sgs_tablet_decls ) {
	$sgs_scoped_css[] = sgs_emit_tier_decls( $sgs_style_sel, array( 'tablet' => $sgs_tablet_decls ) );
}

$sgs_mobile_decls = array();
if ( null !== $sgs_padding_mob_val ) {
	$sgs_mobile_decls[] = "{$sgs_padding_mob_val}";
}
if ( null !== $sgs_margin_mob_val ) {
	$sgs_mobile_decls[] = "{$sgs_margin_mob_val}";
}
if ( $sgs_mobile_decls ) {
	$sgs_scoped_css[] = sgs_emit_tier_decls( $sgs_style_sel, array( 'mobile' => $sgs_mobile_decls ) );
}

// -------------------------------------------------------------------------
// i18n strings carried as data-attributes for view.js.
// -------------------------------------------------------------------------
$i18n_no_results   = esc_attr__( 'No products found', 'sgs-blocks' );
$i18n_busy         = esc_attr__( 'Search is busy — please try again in a moment', 'sgs-blocks' );
$i18n_out_of_stock = esc_attr__( 'Out of stock', 'sgs-blocks' );

// The result count is only known client-side (view.js populates the listbox
// after a REST fetch), so both plural forms are resolved here and handed to
// view.js — it selects the correct form by count rather than doing English-
// only string surgery on a single template (WCAG 4.1.3: this text is read
// aloud by the aria-live status region).
// translators: %d is replaced with the number of products found.
$i18n_count_nooop = _n_noop( '%d product found', '%d products found', 'sgs-blocks' );

$i18n_count_template_one   = esc_attr( translate_nooped_plural( $i18n_count_nooop, 1, 'sgs-blocks' ) );
$i18n_count_template_other = esc_attr( translate_nooped_plural( $i18n_count_nooop, 2, 'sgs-blocks' ) );

// -------------------------------------------------------------------------
// REST endpoint URL for view.js.
// -------------------------------------------------------------------------
$rest_url = esc_url( rest_url( 'sgs/v1/product-search' ) );

// -------------------------------------------------------------------------
// Wrapper attributes — varies by display mode.
// inline-bar: identical to v1.0.0 (class + data attrs only).
// icon-expand: adds sgs-product-search--icon class + data-display="icon"
// (the <details>/<summary> DISCLOSURE — FR-36-10).
// full-screen-overlay: adds sgs-product-search--overlay class +
// data-display="full-screen-overlay" (the <dialog> DIALOG — FR-36-10).
// -------------------------------------------------------------------------
$sgs_ps_common_data = array(
	'data-sgs-product-search'   => '',
	'data-rest'                 => $rest_url,
	'data-no-results'           => $i18n_no_results,
	'data-busy'                 => $i18n_busy,
	'data-out-of-stock'         => $i18n_out_of_stock,
	'data-count-template-one'   => $i18n_count_template_one,
	'data-count-template-other' => $i18n_count_template_other,
	'data-max-results'          => esc_attr( (string) $max_results ),
	'data-max-results-mobile'   => esc_attr( (string) $max_results_mobile ),
);

if ( 'icon-expand' === $display ) {
	$wrapper_attrs = get_block_wrapper_attributes(
		array_merge(
			array(
				'class'        => 'sgs-product-search sgs-product-search--icon ' . $sgs_style_uid,
				'data-display' => 'icon',
			),
			$sgs_ps_common_data
		)
	);
} elseif ( 'full-screen-overlay' === $display ) {
	$wrapper_attrs = get_block_wrapper_attributes(
		array_merge(
			array(
				'class'        => 'sgs-product-search sgs-product-search--overlay ' . $sgs_style_uid,
				'data-display' => 'full-screen-overlay',
			),
			$sgs_ps_common_data
		)
	);
} elseif ( 'command-palette' === $display ) {
	// Same dialog mechanism as full-screen-overlay, distinguished
	// only by the --cmdk modifier class (style.css renders it as a smaller
	// centred ~600px modal with a blurred backdrop, not a full-screen panel).
	$wrapper_attrs = get_block_wrapper_attributes(
		array_merge(
			array(
				'class'        => 'sgs-product-search sgs-product-search--cmdk ' . $sgs_style_uid,
				'data-display' => 'command-palette',
			),
			$sgs_ps_common_data
		)
	);
} else {
	// inline-bar mode — wrapper carries the same classes as v1.0.0 plus the
	// no-inline scoped-styling uid class.
	$wrapper_attrs = get_block_wrapper_attributes(
		array_merge(
			array( 'class' => 'sgs-product-search ' . $sgs_style_uid ),
			$sgs_ps_common_data
		)
	);
}

// -------------------------------------------------------------------------
// Inner form markup — built once, used in both display modes.
//
// The form is identical whether displayed inline or inside a <details> panel.
// Escaping matches the original: esc_attr() on IDs/attrs, esc_html_e() /
// esc_html() on visible text, esc_url() on URLs, esc_attr_e() on aria-label.
// -------------------------------------------------------------------------
ob_start();
?>
	<form
		role="search"
		method="get"
		action="<?php echo esc_url( home_url( '/' ) ); ?>"
		class="sgs-product-search__form"
	>
		<?php /* Visually hidden label — always present for assistive technology. */ ?>
		<label
			id="<?php echo esc_attr( $label_id ); ?>"
			for="<?php echo esc_attr( $input_id ); ?>"
			class="screen-reader-text"
		>
			<?php esc_html_e( 'Search products', 'sgs-blocks' ); ?>
		</label>

		<div class="sgs-product-search__field-wrap">
			<input
				type="search"
				id="<?php echo esc_attr( $input_id ); ?>"
				name="s"
				class="sgs-product-search__input"
				role="combobox"
				aria-expanded="false"
				aria-autocomplete="list"
				aria-controls="<?php echo esc_attr( $list_id ); ?>"
				aria-describedby="<?php echo esc_attr( $status_id ); ?>"
				aria-labelledby="<?php echo esc_attr( $label_id ); ?>"
				autocomplete="off"
				placeholder="<?php echo esc_attr( $placeholder ); ?>"
				value=""
			/>

			<?php /* Hidden field scopes the no-JS form submit to WooCommerce products. */ ?>
			<input type="hidden" name="post_type" value="product" />

			<button
				type="submit"
				class="sgs-product-search__submit<?php echo esc_attr( $sgs_ps_submit_classes ); ?>"
				aria-label="<?php echo esc_attr( $button_label_plain ); ?>"
			>
				<svg
					aria-hidden="true"
					focusable="false"
					width="20"
					height="20"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<circle cx="11" cy="11" r="8"></circle>
					<line x1="21" y1="21" x2="16.65" y2="16.65"></line>
				</svg>
				<span class="screen-reader-text"><?php echo sgs_rich_text_kses( $button_label, false ); ?></span>
			</button>
		</div>

		<?php /* Listbox — hidden by default; view.js populates + reveals it. */ ?>
		<ul
			id="<?php echo esc_attr( $list_id ); ?>"
			class="sgs-product-search__results"
			role="listbox"
			aria-label="<?php esc_attr_e( 'Product suggestions', 'sgs-blocks' ); ?>"
			hidden
		></ul>

		<?php /* Live region — announces result count + error messages to screen readers. */ ?>
		<p
			id="<?php echo esc_attr( $status_id ); ?>"
			class="sgs-product-search__status screen-reader-text"
			role="status"
			aria-live="polite"
			aria-atomic="true"
		></p>
	</form>
<?php
$form_html = ob_get_clean();

// -------------------------------------------------------------------------
// Dialog-mode chrome — trigger button + <dialog>, wired through the shared
// drawer controller (FR-36-20: reuse the ONE nav open/close/focus/inert
// utility rather than hand-rolling a second one, FP-9). The dialog is the
// DIALOG half of FR-36-10's disclosure-vs-dialog swap; icon-expand below is
// the DISCLOSURE half — one attribute (displayMode) selects which pattern
// wraps the SAME $form_html combobox (the spec's "ONE shared combobox
// implementation reused across all display modes" differentiator).
//
// command-palette shares this EXACT block with full-screen-overlay
// — same trigger markup, same <dialog>, same controller.
// Only a dialog modifier class differs (style.css renders --cmdk as a
// smaller centred ~600px modal with a blurred backdrop). Ctrl/Cmd+K
// (view.js) opens it by dispatching a real click on this SAME trigger
// button — no second open/close mechanism is introduced.
// -------------------------------------------------------------------------
$overlay_trigger_html = '';
$overlay_dialog_html  = '';

if ( $sgs_ps_is_dialog_mode ) {
	$overlay_context = array(
		'isOpen'    => false,
		'drawerRef' => $dialog_id,
	);

	$overlay_context_attr = wp_interactivity_data_wp_context( $overlay_context );
	// The button is a drawer opener: the inline controller opens the dialog as soon as the button is painted.
	if ( function_exists( 'sgs_drawer_early_arm' ) ) {
		sgs_drawer_early_arm();
	}

	// command-palette's trigger carries the same aria-label as full-screen-
	// overlay's, plus a spoken keyboard-shortcut hint (Ctrl/Cmd+K), since it
	// is the only mode that ALSO opens via a global keyboard shortcut.
	$trigger_label = 'command-palette' === $display
		? sprintf(
			/* translators: %s: the button's accessible label, e.g. "Search". */
			__( '%s (Ctrl+K)', 'sgs-blocks' ),
			$button_label_plain
		)
		: $button_label_plain;

	$overlay_trigger_html = sprintf(
		'<div class="sgs-product-search__overlay-trigger-wrap" data-wp-interactive="sgs/nav" %1$s>' .
			'<button type="button" class="sgs-product-search__icon-toggle" data-sgs-drawer-toggle aria-expanded="false" data-wp-bind--aria-expanded="state.isOpen" aria-controls="%2$s" aria-label="%3$s">' .
				'<svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>' .
			'</button>' .
		'</div>',
		$overlay_context_attr,
		esc_attr( $dialog_id ),
		esc_attr( $trigger_label )
	);

	// Close chrome — data-sgs-nav-close is wired imperatively by the shared
	// store on open, exactly like sgs/nav-drawer's × (FR-36-6 pattern reuse).
	$close_icon = function_exists( 'sgs_get_lucide_icon' ) ? sgs_get_lucide_icon( 'x' ) : '&times;';
	$close_html = sprintf(
		'<button type="button" class="sgs-product-search__close" data-sgs-nav-close aria-label="%s">%s</button>',
		esc_attr__( 'Close search', 'sgs-blocks' ),
		$close_icon
	);

	// Dialog modifier class — 'command-palette' 'sgs-product-search__dialog--cmdk'.
	$dialog_modifier_class = 'command-palette' === $display ? ' sgs-product-search__dialog--cmdk' : '';

	// The dialog is served closed: a served `open` would paint it over the page until the scripts arrive, and the
	// inline drawer controller would read it as already open. With scripts off, style.css shows it in place, so the
	// form's GET submit still works.
	// The colour custom properties (--sgs-ps-*) are declared in a scoped rule
	// keyed on $sgs_style_uid (see below). view.js REPARENTS this <dialog> to
	// <body> on open (isInsideComponent() containment), which removes it from
	// being a DOM descendant of the block wrapper the properties are declared
	// on — custom properties only inherit through current DOM ancestry, so a
	// reparented dialog would silently lose every colour override. Carrying
	// the uid class directly on the dialog keeps it addressable by the same
	// selector regardless of where in the tree it currently sits.
	$overlay_dialog_html = sprintf(
		'<dialog id="%1$s" class="sgs-product-search__dialog %6$s%5$s" data-sgs-nav-drawer aria-label="%2$s">%3$s<div class="sgs-product-search__dialog-body">%4$s</div></dialog>',
		esc_attr( $dialog_id ),
		esc_attr__( 'Search', 'sgs-blocks' ),
		$close_html,
		$form_html,
		esc_attr( $dialog_modifier_class ),
		esc_attr( $sgs_style_uid )
	);
}

// Result price and out-of-stock text: hover follows the whole result row, both
// under the pointer and as the keyboard selection (.is-active, set by view.js).
foreach ( array(
	'.sgs-product-search__result-price'      => sgs_text_decls(
		$attributes,
		array(
			'base'  => 'resultPriceColour',
			'hover' => 'resultPriceColourHover',
		)
	),
	'.sgs-product-search__result-stock--out' => sgs_text_decls(
		$attributes,
		array(
			'base'  => 'resultStockColour',
			'hover' => 'resultStockColourHover',
		)
	),
) as $sgs_ps_part => $sgs_ps_text ) {
	if ( $sgs_ps_text['normal'] ) {
		$sgs_scoped_css[] = '.' . $sgs_style_uid . ' ' . $sgs_ps_part . '{' . implode( ';', $sgs_ps_text['normal'] ) . '}';
	}
	if ( $sgs_ps_text['hover'] ) {
		$sgs_ps_decls     = implode( ';', $sgs_ps_text['hover'] );
		$sgs_scoped_css[] = sgs_hover_state_rules( $sgs_ps_results_sel . ' [role="option"]', $sgs_ps_decls, ':focus-visible', ' ' . $sgs_ps_part );
		$sgs_scoped_css[] = $sgs_ps_results_sel . ' [role="option"].is-active ' . $sgs_ps_part . '{' . $sgs_ps_decls . '}';
	}
}

// Search icon button. "Open" is the expanded drawer/dialog trigger or the open
// icon-expand disclosure. The doubled class outranks the mode stylesheet rules.
$sgs_ps_toggle_map  = array(
	'base'    => 'iconButtonColourBackground',
	'hover'   => 'iconButtonColourBackgroundHover',
	'current' => 'iconButtonColourBackgroundOpen',
);
$sgs_ps_toggle_fill = sgs_fill_decls( $attributes, $sgs_ps_toggle_map );
$sgs_ps_toggle_text = sgs_text_decls(
	$attributes,
	array(
		'base'    => 'iconButtonColourText',
		'hover'   => 'iconButtonColourTextHover',
		'current' => 'iconButtonColourTextOpen',
	)
);
$sgs_ps_toggle_sel  = '.' . $sgs_style_uid . ' .sgs-product-search__icon-toggle.sgs-product-search__icon-toggle';
$sgs_ps_toggle      = array();
foreach ( array( 'normal', 'current', 'hover' ) as $sgs_ps_state ) {
	$sgs_ps_toggle[ $sgs_ps_state ] = implode( ';', array_merge( $sgs_ps_toggle_fill[ $sgs_ps_state ], $sgs_ps_toggle_text[ $sgs_ps_state ] ) );
}
if ( '' !== $sgs_ps_toggle['normal'] ) {
	$sgs_scoped_css[] = $sgs_ps_toggle_sel . '{' . $sgs_ps_toggle['normal'] . '}';
}
if ( '' !== $sgs_ps_toggle['current'] ) {
	$sgs_scoped_css[] = $sgs_ps_toggle_sel . '[aria-expanded="true"],.' . $sgs_style_uid . ' details[open] > .sgs-product-search__icon-toggle.sgs-product-search__icon-toggle{' . $sgs_ps_toggle['current'] . '}';
}
if ( '' !== $sgs_ps_toggle['hover'] ) {
	$sgs_scoped_css[] = sgs_hover_state_rules( $sgs_ps_toggle_sel, $sgs_ps_toggle['hover'] );
}

// -------------------------------------------------------------------------
// Scrim (Wave 3C U-2, family M-14) — the see-through layer dimming the page
// behind the open dialog. Design: includes/helpers-scrim.php. The open
// selector is `:modal`, which matches only a real showModal() open, never the
// in-place dialog shown when scripts are off.
//
// Per-mode defaults — applied ONLY when the client has set neither
// scrimOpacity nor scrimBlur (block.json ships both attributes empty), so an
// unconfigured instance keeps today's look: overlay 0.5 black, cmdk 0.55
// black + 6px blur (matching the ::backdrop rules style.css used to hardcode
// before this migration). Any client-set tier on either attribute means the
// client is in control — the mode default is not merged in at all.
// -------------------------------------------------------------------------
if ( $sgs_ps_is_dialog_mode ) {
	$sgs_ps_scrim_mode_defaults = array(
		'full-screen-overlay' => array(
			'scrimColour'  => '#000000',
			'scrimOpacity' => array( 'desktop' => 0.5 ),
		),
		'command-palette'     => array(
			'scrimColour'  => '#000000',
			'scrimOpacity' => array( 'desktop' => 0.55 ),
			'scrimBlur'    => array( 'desktop' => '6px' ),
		),
	);

	// Each mode default fills only a setting the client left empty, so a client's
	// own colour, strength or blur always wins, one setting at a time.
	$sgs_ps_scrim_attrs = $attributes;
	foreach ( $sgs_ps_scrim_mode_defaults[ $display ] ?? array() as $sgs_ps_key => $sgs_ps_default ) {
		if ( empty( $attributes[ $sgs_ps_key ] ) ) {
			$sgs_ps_scrim_attrs[ $sgs_ps_key ] = $sgs_ps_default;
		}
	}

	$sgs_ps_scrim_css = sgs_scrim_render(
		$sgs_ps_scrim_attrs,
		$sgs_style_uid,
		array( 'open' => '.' . $sgs_style_uid . ':modal' )
	);
	if ( '' !== $sgs_ps_scrim_css ) {
		$sgs_scoped_css[] = $sgs_ps_scrim_css;
	}
}

// -------------------------------------------------------------------------
// Output — branch by display mode.
// -------------------------------------------------------------------------
?>
<?php if ( $sgs_scoped_css ) : ?>
<style><?php echo wp_strip_all_tags( implode( '', $sgs_scoped_css ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CSS pre-sanitised via sgs_css_length_value() / wp_style_engine_get_styles; wp_strip_all_tags guards </style> breakout. ?></style>
<?php endif; ?>
<div <?php echo $wrapper_attrs; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- assembled from get_block_wrapper_attributes() and esc_* functions. ?>>
<?php if ( 'icon-expand' === $display ) : ?>
	<details class="sgs-product-search__disclosure">
		<summary
			class="sgs-product-search__icon-toggle"
			aria-label="<?php echo esc_attr( $button_label_plain ); ?>"
		>
			<?php /* Search icon — aria-hidden so the aria-label on <summary> is the sole accessible name. */ ?>
			<svg
				aria-hidden="true"
				focusable="false"
				width="20"
				height="20"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<circle cx="11" cy="11" r="8"></circle>
				<line x1="21" y1="21" x2="16.65" y2="16.65"></line>
			</svg>
		</summary>
		<div class="sgs-product-search__panel">
			<?php echo $form_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- $form_html is built entirely from esc_* calls above. ?>
		</div>
	</details>
<?php elseif ( $sgs_ps_is_dialog_mode ) : ?>
	<?php
	echo $overlay_trigger_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from wp_interactivity_data_wp_context() (self-escaping) + esc_* calls above.
	echo $overlay_dialog_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_* calls + the pre-escaped $form_html/$close_html fragments above.
	?>
<?php else : ?>
	<?php echo $form_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- $form_html is built entirely from esc_* calls above. ?>
<?php endif; ?>
</div>
