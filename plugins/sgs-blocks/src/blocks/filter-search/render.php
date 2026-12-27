<?php
/**
 * Server-side render for sgs/filter-search.
 *
 * Two modes (attributes.searchMode) — full rationale for each in the
 * relevant branch below and in resolve-taxonomy-terms.php's own docblock:
 * - 'attribute-chips' (default): a type-to-find input narrowing the options
 *   of the core filter block it sits in (an attribute filter by attributeId,
 *   or a taxonomy filter such as brand by taxonomy). Auto-shown only once the
 *   taxonomy has ≥$threshold terms (default 16, the Baymard Institute
 *   type-to-find threshold).
 * - 'taxonomy-terms': the block owns the whole list — a searchable, tickable
 *   list of a chosen taxonomy's terms, usable standalone in a filter panel.
 *   Term links are plain server-built URLs (No-JS) using WooCommerce's own
 *   `filter_{param}` query-string contract; view.js only narrows the visible
 *   list by typed text — client-side, fine up to roughly 200 terms.
 *
 * Visibility scoping: get_terms( hide_empty=true ) counts only terms
 * attached to a published product, so draft-only terms are excluded.
 *
 * NO-INLINE: this block emits zero inline style property declarations. Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check. `margin`
 * is a block-private object attr, emitted scoped via wp_style_engine_get_styles()
 * into this block's own `.{uid}` <style> tag; tablet/mobile tiers are scoped
 *
 * @media(max-width:1023.98px)/767.98px on the same selector.
 *
 * @var array     $attributes Block attributes.
 * @var string    $content    InnerBlocks HTML (unused — no InnerBlocks).
 * @var \WP_Block $block      Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once __DIR__ . '/resolve-taxonomy-terms.php';
require_once __DIR__ . '/resolve-chip-taxonomy.php';

// ---------------------------------------------------------------------------
// Security sanitisers (contract §D) — a CSS-length sanitiser for box/side
// values (mirrors sgs/label + sgs/heading + sgs/container).
// ---------------------------------------------------------------------------

$search_mode = $attributes['searchMode'] ?? 'attribute-chips';
if ( ! in_array( $search_mode, array( 'attribute-chips', 'taxonomy-terms' ), true ) ) {
	$search_mode = 'attribute-chips';
}

$threshold = max( 2, absint( $attributes['threshold'] ?? 16 ) );

// Placeholder: use operator-supplied value, else an i18n default.
$placeholder = ! empty( $attributes['placeholder'] )
	? $attributes['placeholder']
	: __( 'Type to filter…', 'sgs-blocks' );

// i18n template strings passed as data-attributes so view.js stays
// translation-correct without hardcoding English in the JS module.
/* translators: %1$d = count of shown options, %2$d = total options */
$shown_template = __( '%1$d of %2$d options shown', 'sgs-blocks' );
$none_text      = __( 'No matching options', 'sgs-blocks' );

$terms_markup = ''; // Only populated in taxonomy-terms mode; empty string elsewhere.

if ( 'taxonomy-terms' === $search_mode ) {

	// All taxonomy-terms resolution + markup building lives in
	// resolve-taxonomy-terms.php (kept out of this file to stay under the
	// 300-line PHP file limit).
	$resolved = sgs_filter_search_resolve_taxonomy_terms( $attributes );

	if ( null === $resolved ) {
		return;
	}

	$total           = $resolved['total'];
	$attribute_label = $resolved['attribute_label'];
	$terms_markup    = $resolved['terms_markup'];

} else {

	// Attribute-chips mode: the options come from the core filter block this
	// sits in — an attribute filter (attributeId) or a taxonomy filter such
	// as brand (taxonomy). Resolution lives in resolve-chip-taxonomy.php.
	$resolved = sgs_filter_search_resolve_chip_taxonomy( $attributes );

	// Nothing chosen yet, or below the threshold — render nothing.
	if ( null === $resolved || $resolved['total'] < $threshold ) {
		return;
	}

	$total           = $resolved['total'];
	$attribute_label = $resolved['attribute_label'];
}

// Unique ID for aria wiring — stable per request/instance.
$uid = wp_unique_id( 'sgs-filter-search-' );

// The search input only earns its place once there's enough to search
// through. In taxonomy-terms mode the term list still renders below the
// threshold — only the input itself is gated.
$show_input = $total >= $threshold;

// ---------------------------------------------------------------------------
// Scoped CSS assembly (contract §A). $style_uid is a CLASS — mirrors the
// sgs/heading/sgs/label/sgs/container scoped pattern. Kept distinct from
// $uid above (wp_unique_id, used for the input/label/status ARIA wiring).
// ---------------------------------------------------------------------------

$style_uid = 'sgs-fs-' . substr( md5( wp_json_encode( $attributes ) ), 0, 8 );
$root_sel  = '.' . $style_uid . '.wp-block-sgs-filter-search';

$scoped_css = array();

// Text colour, emitted as a custom property on the root selector (falls back
// to style.css's default when unset).
$input_css = '';
if ( ! empty( $attributes['textColour'] ?? '' ) ) {
	$input_css .= '--sgs-filter-search-text:' . sgs_colour_value( (string) $attributes['textColour'] ) . ';';
}
if ( ! empty( $input_css ) ) {
	$scoped_css[] = "{$root_sel}{" . $input_css . '}';
}

// Hover state for text colour (flat colour only; no gradient — exempted per
// Task 1, colour-conformance FILL closeout).
if ( ! empty( $attributes['textColourHover'] ?? '' ) ) {
	$scoped_css[] = sgs_hover_state_rules(
		$root_sel,
		'--sgs-filter-search-text-hover:' . sgs_colour_value( (string) $attributes['textColourHover'] ) . ';'
	);
}

// --- Input border colour — base + hover, flat-or-gradient, one owned rule
// (.claude/rules/colour-emission.md "Colour EMISSION helpers" decision table row 4). Targets the
// input element directly (css_element='input' per block_attributes DB),
// out-specifying style.css's `border: 1px solid var(...)` shorthand at
// (0,2,0) vs (0,1,0). ---
$input_border = sgs_border_element_decls(
	$attributes,
	'input',
	"{$root_sel} .sgs-filter-search__input",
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
if ( $input_border['base'] ) {
	$scoped_css[] = "{$root_sel} .sgs-filter-search__input{" . implode( ';', $input_border['base'] ) . ';}';
}
if ( $input_border['hover'] ) {
	$scoped_css[] = sgs_hover_state_rules( "{$root_sel} .sgs-filter-search__input", implode( ';', $input_border['hover'] ), ':focus-within' );
}
$scoped_css = array_merge( $scoped_css, $input_border['rules'] );
if ( $input_border['tablet'] ) {
	$scoped_css[] = sgs_emit_tier_decls( "{$root_sel} .sgs-filter-search__input", array( 'tablet' => $input_border['tablet'] ) );
}
if ( $input_border['mobile'] ) {
	$scoped_css[] = sgs_emit_tier_decls( "{$root_sel} .sgs-filter-search__input", array( 'mobile' => $input_border['mobile'] ) );
}

// The search box's fill, and the term list's tick box, tick mark and count. The tick box and its count belong to the
// term's row, so pointing at (or focusing) the row shows their hover colours. Ticked rows take the Current colours, and
// the resting colours are limited to unticked rows so they never paint over the ticked look.
$scoped_css[] = sgs_fill_states_css(
	"{$root_sel} .sgs-filter-search__input",
	$attributes,
	array(
		'base'  => 'inputBackgroundColour',
		'hover' => 'inputBackgroundColourHover',
	)
);

$sgs_fs_link     = "{$root_sel} .sgs-filter-search__term-link";
$sgs_fs_unticked = $sgs_fs_link . ':not([aria-pressed="true"])';
$sgs_fs_ticked   = $sgs_fs_link . '[aria-pressed="true"]';

$sgs_fs_check = sgs_fill_decls(
	$attributes,
	array(
		'base'    => 'termCheckBackgroundColour',
		'hover'   => 'termCheckBackgroundColourHover',
		'current' => 'termCheckBackgroundColourCurrent',
	)
);
$sgs_fs_check_ring = array(
	'colour' => array(
		'base'  => 'termCheckBorderColour',
		'hover' => 'termCheckBorderColourHover',
	),
);
$sgs_fs_tick_ring  = array(
	'colour' => array( 'base' => 'termCheckBorderColourCurrent' ),
);
$sgs_fs_check_edge = sgs_border_element_decls( array_intersect_key( $attributes, array_flip( $sgs_fs_check_ring['colour'] ) ), '', $sgs_fs_unticked, $sgs_fs_check_ring );
$sgs_fs_tick_edge  = sgs_border_element_decls( array_intersect_key( $attributes, array_flip( $sgs_fs_tick_ring['colour'] ) ), '', $sgs_fs_ticked, $sgs_fs_tick_ring );
$sgs_fs_check['normal']  = array_merge( $sgs_fs_check['normal'], $sgs_fs_check_edge['base'] );
$sgs_fs_check['hover']   = array_merge( $sgs_fs_check['hover'], $sgs_fs_check_edge['hover'] );
$sgs_fs_check['current'] = array_merge( $sgs_fs_check['current'], $sgs_fs_tick_edge['base'] );
if ( $sgs_fs_check['normal'] ) {
	$scoped_css[] = "{$sgs_fs_unticked} .sgs-filter-search__term-check{" . implode( ';', $sgs_fs_check['normal'] ) . '}';
}
if ( $sgs_fs_check['current'] ) {
	$scoped_css[] = "{$sgs_fs_ticked} .sgs-filter-search__term-check{" . implode( ';', $sgs_fs_check['current'] ) . '}';
}
if ( $sgs_fs_check['hover'] ) {
	$scoped_css[] = sgs_hover_state_rules( $sgs_fs_unticked, implode( ';', $sgs_fs_check['hover'] ), ':focus-visible', ' .sgs-filter-search__term-check' );
}

// The tick mark is drawn with the box's ::after border and shows on ticked rows only.
$sgs_fs_mark_ring = array(
	'colour' => array(
		'base'  => 'termCheckMarkColour',
		'hover' => 'termCheckMarkColourHover',
	),
);
$sgs_fs_mark_edge = sgs_border_element_decls( array_intersect_key( $attributes, array_flip( $sgs_fs_mark_ring['colour'] ) ), '', $sgs_fs_ticked, $sgs_fs_mark_ring );
if ( $sgs_fs_mark_edge['base'] ) {
	$scoped_css[] = "{$sgs_fs_ticked} .sgs-filter-search__term-check::after{" . implode( ';', $sgs_fs_mark_edge['base'] ) . '}';
}
if ( $sgs_fs_mark_edge['hover'] ) {
	$scoped_css[] = sgs_hover_state_rules( $sgs_fs_ticked, implode( ';', $sgs_fs_mark_edge['hover'] ), ':focus-visible', ' .sgs-filter-search__term-check::after' );
}

$sgs_fs_count = sgs_text_decls(
	$attributes,
	array(
		'base'  => 'termCountColour',
		'hover' => 'termCountColourHover',
	)
);
if ( $sgs_fs_count['normal'] ) {
	$scoped_css[] = "{$root_sel} .sgs-filter-search__term-count{" . implode( ';', $sgs_fs_count['normal'] ) . '}';
}
if ( $sgs_fs_count['hover'] ) {
	$scoped_css[] = sgs_hover_state_rules( $sgs_fs_link, implode( ';', $sgs_fs_count['hover'] ), ':focus-visible', ' .sgs-filter-search__term-count' );
}

// The input's minimum height, per device. A set height is the height, even below the stylesheet's 44px.
$sgs_fs_heights = array();
foreach ( sgs_responsive_normalise_object( $attributes['inputMinHeight'] ?? null ) as $sgs_fs_tier => $sgs_fs_raw ) {
	$sgs_fs_height = is_numeric( $sgs_fs_raw ) ? (string) (float) $sgs_fs_raw . 'px' : sgs_css_single_length_value( (string) $sgs_fs_raw );
	if ( '' !== $sgs_fs_height ) {
		$sgs_fs_heights[ $sgs_fs_tier ] = array( '--sgs-filter-search-min-height:' . $sgs_fs_height );
	}
}
$scoped_css[] = sgs_emit_tier_decls( "{$root_sel} .sgs-filter-search__input", $sgs_fs_heights );

// Search input text: font, size and weight of the typed text and the placeholder. Unset prints nothing (the stylesheet's
// `font: inherit` stands).
$scoped_css[] = sgs_typography_css_rule( $attributes, 'input', "{$root_sel} .sgs-filter-search__input", '', false, false, sgs_object_attr_keys( $block ) );

// Base margin — `margin` is a single block-owned TIER-of-BOXES envelope attr
// {desktop,tablet,mobile} (folded 2026-09-11 from the wrong 3-sibling shape
// margin/marginTablet/marginMobile), read once via
// sgs_responsive_normalise_object() and emitted scoped via the stable core
// style engine (mirrors sgs/star-rating's already-shipped margin migration).
$sgs_fs_margin_tiers = sgs_responsive_normalise_object( $attributes['margin'] ?? null, true );
$base_margin_obj     = array();
$margin_raw          = is_array( $sgs_fs_margin_tiers['desktop'] ?? null ) ? $sgs_fs_margin_tiers['desktop'] : array();
if ( ! empty( $margin_raw ) ) {
	foreach ( $margin_raw as $margin_side => $margin_value ) {
		if ( is_string( $margin_value ) && '' !== $margin_value ) {
			$base_margin_obj[ $margin_side ] = $margin_value;
		}
	}
}
if ( ! empty( $base_margin_obj ) ) {
	$base_scoped_styles = wp_style_engine_get_styles(
		array( 'spacing' => array( 'margin' => $base_margin_obj ) ),
		array( 'selector' => $root_sel )
	);
	if ( ! empty( $base_scoped_styles['css'] ) ) {
		$scoped_css[] = $base_scoped_styles['css'];
	}
}

// Responsive margin tiers — hand-built shorthand, scoped @media on the same
// selector (contract §B2: tablet max-width:1023.98px, mobile max-width:767.98px).
$margin_tablet_obj = is_array( $sgs_fs_margin_tiers['tablet'] ?? null ) ? $sgs_fs_margin_tiers['tablet'] : array();
$margin_mobile_obj = is_array( $sgs_fs_margin_tiers['mobile'] ?? null ) ? $sgs_fs_margin_tiers['mobile'] : array();

$margin_tab_val = sgs_box_object_longhands( $margin_tablet_obj, 'margin' );
$margin_mob_val = sgs_box_object_longhands( $margin_mobile_obj, 'margin' );

if ( null !== $margin_tab_val ) {
	$scoped_css[] = SGS_Breakpoints::media( 'tablet' ) . '{' . "{$root_sel}{{$margin_tab_val};}}";
}
if ( null !== $margin_mob_val ) {
	$scoped_css[] = SGS_Breakpoints::media( 'mobile' ) . '{' . "{$root_sel}{{$margin_mob_val};}}";
}

$is_terms_mode = ( 'taxonomy-terms' === $search_mode );

$wrapper_attrs = get_block_wrapper_attributes(
	array(
		'class'                       => 'sgs-filter-search ' . $style_uid,
		'data-sgs-filter-search'      => '',
		'data-sgs-filter-search-mode' => $is_terms_mode ? 'terms' : 'chips',
	)
);

// A helper that has nothing to print returns '' (an unset input typography): an empty <style></style> is never printed.
$scoped_css = array_filter( $scoped_css, static fn( $rule ): bool => '' !== trim( (string) $rule ) );

?>
<?php if ( $scoped_css ) : ?>
<style><?php echo wp_strip_all_tags( implode( '', $scoped_css ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CSS pre-sanitised; wp_strip_all_tags guards </style> breakout. ?></style>
<?php endif; ?>
<div <?php echo $wrapper_attrs; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() is safe. ?>>

	<?php if ( $show_input ) : ?>

		<?php // Visually-hidden label — associates with the input for screen readers. ?>
	<label for="<?php echo esc_attr( $uid ); ?>" class="screen-reader-text">
		<?php
		echo esc_html(
			sprintf(
				/* translators: %s is the attribute name, e.g. "Flavour" */
				__( 'Search %s options', 'sgs-blocks' ),
				$attribute_label
			)
		);
		?>
	</label>

	<input
		type="search"
		id="<?php echo esc_attr( $uid ); ?>"
		class="sgs-filter-search__input"
		placeholder="<?php echo esc_attr( $placeholder ); ?>"
		autocomplete="off"
		aria-describedby="<?php echo esc_attr( $uid . '-status' ); ?>"
	/>

		<?php // Aria-live region — announces the narrowed count to screen readers. ?>
	<p
		id="<?php echo esc_attr( $uid . '-status' ); ?>"
		class="sgs-filter-search__status screen-reader-text"
		role="status"
		aria-live="polite"
		data-total="<?php echo esc_attr( (string) $total ); ?>"
		data-shown-template="<?php echo esc_attr( $shown_template ); ?>"
		data-none-text="<?php echo esc_attr( $none_text ); ?>"
	></p>

		<?php // Visible "no matching options" message — hidden by default; view.js shows it. ?>
	<p class="sgs-filter-search__empty" hidden>
		<?php echo esc_html__( 'No matching options', 'sgs-blocks' ); ?>
	</p>

	<?php endif; ?>

	<?php if ( $is_terms_mode ) : ?>
		<?php echo $terms_markup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every value inside $terms_markup was esc_html()/esc_attr()/esc_url()'d when it was built above; this is pre-escaped markup, not raw user input. ?>
	<?php endif; ?>

</div>
