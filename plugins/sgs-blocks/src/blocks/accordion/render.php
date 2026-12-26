<?php
/**
 * Accordion — server-side render.
 *
 * WS-4 composite wrapper: wraps accordion items via SGS_Container_Wrapper (layout kind).
 * data-allow-multiple + data-default-open are passed via extra_attrs so view.js selectors
 * continue to work without modification.
 * Optionally feeds its questions to the page's one FAQPage JSON-LD (the footer emitter in includes/product-faq-schema.php).
 *
 * NO-INLINE: this block emits zero inline style property declarations.
 * Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js
 * --check. The resolved values are read from $attributes['style'] here and
 * emitted into ACCORDION'S OWN scoped `.{uid}` <style> tag (composite caveat
 * — matches sgs/hero: does NOT ride through the wrapper's `extra_styles`,
 * which would inline). Base padding/margin/border-radius stay the wrapper's
 * own scoped mechanism; paddingTablet/paddingMobile/marginTablet/
 * marginMobile object attrs are read + emitted by the wrapper for every
 * kind, so no duplicate handling here.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Rendered inner blocks (accordion items).
 * @var \WP_Block $block      Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/class-sgs-container-wrapper.php';
require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';


$style         = $attributes['accordionStyle'] ?? 'bordered';
$icon_position = $attributes['iconPosition'] ?? 'right';
$allow_multi   = ! empty( $attributes['allowMultiple'] );
$default_open  = (int) ( $attributes['defaultOpen'] ?? -1 );
$faq_schema    = ! empty( $attributes['faqSchema'] );

// Unique scoped-CSS hook. CLASS (not id) — matches the container/hero/quote
// convention; the root also carries the WP `anchor` id (ToC target).
$filter_on = ! empty( $attributes['filterEnabled'] );

// With the filter off its settings carry no meaning, so they stay out of the scope hash and the class suffix is the one the accordion had before the filter existed.
$hash_attrs = $attributes;
if ( ! $filter_on ) {
	foreach ( array_keys( $hash_attrs ) as $hash_key ) {
		if ( 0 === strpos( (string) $hash_key, 'filter' ) ) {
			unset( $hash_attrs[ $hash_key ] );
		}
	}
}
// The item look settings stay out of the hash while unset, so an accordion that sets none keeps its class suffix.
foreach ( array( 'itemBackgroundOpen', 'itemShadow', 'itemShadowColour', 'itemShadowOpen', 'itemShadowOpenColour' ) as $hash_key ) {
	if ( isset( $hash_attrs[ $hash_key ] ) && '' === $hash_attrs[ $hash_key ] ) {
		unset( $hash_attrs[ $hash_key ] );
	}
}
// The filter band settings stay out of the hash while unset (empty, false, or the default solid style), for the same reason.
foreach ( array( 'filterBandBackground', 'filterBandPadding', 'filterBandBorderWidth', 'filterBandBorderStyle', 'filterBandBorderColour', 'filterBandFullWidth' ) as $hash_key ) {
	if ( isset( $hash_attrs[ $hash_key ] ) && ( empty( $hash_attrs[ $hash_key ] ) || 'solid' === $hash_attrs[ $hash_key ] ) ) {
		unset( $hash_attrs[ $hash_key ] );
	}
}
// The answer slide and item fade timings stay out of the hash while unset, for the same reason.
foreach ( array( 'panelDuration', 'panelEasing', 'panelEasingCustom', 'itemTransitionDuration', 'itemTransitionEasing', 'itemTransitionEasingCustom' ) as $hash_key ) {
	if ( isset( $hash_attrs[ $hash_key ] ) && ( '' === $hash_attrs[ $hash_key ] || 0 === $hash_attrs[ $hash_key ] ) ) {
		unset( $hash_attrs[ $hash_key ] );
	}
}
// The item category line and item heading settings stay out of the hash while unset, for the same reason.
foreach ( array_keys( $hash_attrs ) as $hash_key ) {
	if ( preg_match( '/^(categoryEyebrow|itemTitle)/', (string) $hash_key ) && in_array( $hash_attrs[ $hash_key ], array( '', false, array(), null ), true ) ) {
		unset( $hash_attrs[ $hash_key ] );
	}
}
$uid      = 'sgs-accordion-' . substr( md5( wp_json_encode( $hash_attrs ) . ( $block->parsed_block['attrs']['anchor'] ?? '' ) ), 0, 8 );
$root_sel = '.' . $uid . '.wp-block-sgs-accordion';

// ── WP-native color / typography / border supports — no-inline contract (§A). ──
$responsive_css = '';

$style_engine_args = array();

$color_args = array();
if ( isset( $attributes['style']['color']['text'] ) && '' !== $attributes['style']['color']['text'] ) {
	$color_args['text'] = (string) $attributes['style']['color']['text'];
}
if ( isset( $attributes['style']['color']['background'] ) && '' !== $attributes['style']['color']['background'] ) {
	$color_args['background'] = (string) $attributes['style']['color']['background'];
}
if ( isset( $attributes['style']['color']['gradient'] ) && '' !== $attributes['style']['color']['gradient'] ) {
	$color_args['gradient'] = (string) $attributes['style']['color']['gradient'];
}
if ( ! empty( $color_args ) ) {
	$style_engine_args['color'] = $color_args;
}

// Border WIDTH / STYLE / COLOUR / RADIUS are block-private attrs, emitted through
// the shared assembler below, not through native supports.

if ( ! empty( $style_engine_args ) ) {
	$scoped_styles = wp_style_engine_get_styles(
		$style_engine_args,
		array( 'selector' => $root_sel )
	);
	if ( ! empty( $scoped_styles['css'] ) ) {
		$responsive_css .= $scoped_styles['css'];
	}
}

// Border (width, style, colour, gradient ring, radius at three tiers) through
// the shared assembler; the base rule prints before the tier rules.
$border = sgs_border_element_decls(
	$attributes,
	'',
	$root_sel,
	array(
		'colour' => array(
			'base'           => 'borderColour',
			'hover'          => 'borderColourHover',
			'gradient'       => 'borderColourGradient',
			'hover_gradient' => 'borderColourHoverGradient',
		),
	)
);
if ( $border['base'] ) {
	$responsive_css .= $root_sel . '{' . implode( ';', $border['base'] ) . ';}';
}
if ( $border['hover'] ) {
	$responsive_css .= sgs_hover_state_rules( $root_sel, implode( ';', $border['hover'] ), ':focus-within' );
}
$responsive_css .= implode( '', $border['rules'] );
if ( $border['tablet'] ) {
	$responsive_css .= sgs_emit_tier_decls( $root_sel, array( 'tablet' => $border['tablet'] ) );
}
if ( $border['mobile'] ) {
	$responsive_css .= sgs_emit_tier_decls( $root_sel, array( 'mobile' => $border['mobile'] ) );
}

// Typography — root prefix '', shared TypographyControls/sgs_typography_css_rule()
// mechanism. Text indent follows core's convention: every paragraph that
// follows another paragraph inside the accordion.
$responsive_css .= sgs_typography_css_rule( $attributes, '', $root_sel, $root_sel . ' :is(p, .wp-block-sgs-text) + :is(p, .wp-block-sgs-text)', false, false, sgs_object_attr_keys( $block ) );

// Every item's category line and heading text, from the accordion's own settings (the items print the elements).
// Unset members print nothing, so style.css's line and the inherited heading font stay.
$responsive_css .= sgs_text_states_css( $root_sel . ' .sgs-accordion-item__eyebrow', $attributes, array( 'base' => 'categoryEyebrowColour' ) );
$responsive_css .= sgs_typography_css_rule( $attributes, 'categoryEyebrow', $root_sel . ' .sgs-accordion-item__eyebrow', '', false, false, sgs_object_attr_keys( $block ) );
$responsive_css .= sgs_typography_css_rule( $attributes, 'itemTitle', $root_sel . ' .sgs-accordion-item__title', '', false, false, sgs_object_attr_keys( $block ) );

// Answer slide timing: the same `::details-content` transition style.css declares, with the block's own speed and
// curve; an unset one keeps the theme token. Reduced motion still wins (style.css forces 0.01ms with !important).
$panel_ms   = sgs_flat_duration_ms( $attributes['panelDuration'] ?? null, 0 );
$panel_ease = '' === (string) ( $attributes['panelEasing'] ?? '' )
	? ''
	: sgs_motion_easing_css( (string) $attributes['panelEasing'], (string) ( $attributes['panelEasingCustom'] ?? '' ), '' );
if ( $panel_ms > 0 || '' !== $panel_ease ) {
	$panel_time = ( $panel_ms > 0 ? $panel_ms . 'ms' : 'var(--wp--custom--duration--medium, 300ms)' );
	$panel_ease = '' !== $panel_ease ? $panel_ease : 'var(--wp--custom--easing--default, cubic-bezier(0.4, 0, 0.2, 1))';
	$responsive_css .= '@supports (interpolate-size: allow-keywords){@supports selector(::details-content){'
		. $root_sel . ' .sgs-accordion-item::details-content{transition:block-size ' . $panel_time . ' ' . $panel_ease
		. ',content-visibility ' . $panel_time . ' allow-discrete;}}}';
}

// Item fade: each item's background, shadow and border change over this time when it opens or closes. Unset
// prints nothing (they change at once), and a visitor who asks for reduced motion keeps that.
$fade_ms = sgs_flat_duration_ms( $attributes['itemTransitionDuration'] ?? null, 0 );
if ( $fade_ms > 0 ) {
	$fade_curve = sgs_motion_easing_css( (string) ( $attributes['itemTransitionEasing'] ?? '' ), (string) ( $attributes['itemTransitionEasingCustom'] ?? '' ), '' );
	$fade_time  = $fade_ms . 'ms ' . ( '' !== $fade_curve ? $fade_curve : 'var(--wp--custom--easing--default, cubic-bezier(0.4, 0, 0.2, 1))' );

	$responsive_css .= '@media (prefers-reduced-motion: no-preference){' . $root_sel . ' .sgs-accordion-item{transition:background-color ' . $fade_time
		. ',box-shadow ' . $fade_time . ',border-color ' . $fade_time . ';}}';
}

// ─── Inner HTML = $content (the accordion items) ────────────────────────────
// The accordion wrapper classes travel via extra_classes; the toggle attrs
// that view.js reads (data-allow-multiple / data-default-open) travel via
// extra_attrs so they are emitted on the OUTER wrapper by the helper.
$extra_classes = array(
	'sgs-accordion',
	'sgs-accordion--' . esc_attr( $style ),
	'sgs-accordion--icon-' . esc_attr( $icon_position ),
	$uid,
);

// A gap parts the items, so the bordered look leaves each its own corners and edge (style.css joins them without one).
$base_gap = $attributes['gap'] ?? '';
$base_gap = (string) ( is_array( $base_gap ) ? ( $base_gap['desktop'] ?? '' ) : $base_gap );
if ( 'bordered' === $style && '' !== $base_gap && ! preg_match( '/^0(?:\.0+)?(?:px|em|rem|%)?$/', $base_gap ) ) {
	$extra_classes[] = 'sgs-accordion--spaced';
}

// Skip-serialised `color` support also stops WP auto-adding the standard
// has-*-color / has-*-background-color classes onto the wrapper — re-add them
// manually (mirrors sgs/hero + sgs/quote) so preset palette colours resolve.
$preset_text_slug = isset( $attributes['textColor'] ) ? sanitize_html_class( $attributes['textColor'] ) : '';
$preset_bg_slug   = isset( $attributes['backgroundColor'] ) ? sanitize_html_class( $attributes['backgroundColor'] ) : '';
if ( '' !== $preset_text_slug ) {
	$extra_classes[] = 'has-text-color';
	$extra_classes[] = 'has-' . $preset_text_slug . '-color';
}
if ( '' !== $preset_bg_slug ) {
	$extra_classes[] = 'has-background';
	$extra_classes[] = 'has-' . $preset_bg_slug . '-background-color';
}

$extra_attrs = array(
	'data-allow-multiple' => $allow_multi ? 'true' : 'false',
	'data-default-open'   => (string) $default_open,
);
if ( ! empty( $attributes['scrollToOpened'] ) ) {
	$extra_attrs['data-scroll-to-opened'] = 'true';
	$scroll_gap                           = sgs_css_length_value( $attributes['scrollToOpenedGap'] ?? '' );
	if ( '' !== $scroll_gap ) {
		$extra_attrs['data-scroll-gap'] = $scroll_gap;
	}
}

// The filter bar, its scoped CSS and its assets, only with the filter on (includes/accordion-filter.php).
if ( $filter_on ) {
	require_once dirname( __DIR__, 3 ) . '/includes/accordion-filter.php';
	$extra_attrs['data-filter'] = 'true';
	$responsive_css            .= sgs_accordion_filter_css( $attributes, $root_sel );
	$content                    = sgs_accordion_filter_bar_html(
		$attributes,
		sgs_accordion_filter_categories( $block->inner_blocks ),
		count( $block->inner_blocks ),
		$uid
	) . $content . sgs_accordion_filter_empty_html( $attributes );
	sgs_accordion_filter_enqueue();
}

// The item named by `defaultOpen` is printed open (includes/accordion-default-open.php), so it is open from the first frame.
require_once dirname( __DIR__, 3 ) . '/includes/accordion-default-open.php';
$content = sgs_accordion_open_default_item( $content, $default_open );

// Own scoped <style> (composite caveat — printed BEFORE the wrapper call, which
// emits its own separate <style id="{uid}"> for the layers it owns: base
// spacing/border-radius/max-width/contentWidth/band/grid — same uid, two tags,
// matches the hero precedent).
if ( $responsive_css ) {
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_strip_all_tags() applied below; $responsive_css built from pre-sanitised values only.
	printf( '<style id="%s">%s</style>', esc_attr( $uid ), wp_strip_all_tags( $responsive_css ) );
}

// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped
// The wrapper hashes the attributes into its own class too, so it gets the same filter-free set while the filter is off.
echo SGS_Container_Wrapper::render(
	$hash_attrs,
	$block,
	$content,
	'layout',
	array(
		'tag'           => 'div',
		'extra_classes' => $extra_classes,
		'extra_attrs'   => $extra_attrs,
	)
);
// phpcs:enable WordPress.Security.EscapeOutput.OutputNotEscaped

// ─── FAQ Schema JSON-LD ───────────────────────────────────────────────────────
// Prints nothing here: each question goes to the page's one FAQ collector (includes/product-faq-schema.php), which
// emits a single FAQPage in the footer for every FAQ accordion and sgs/product-faq block on the page.
if ( $faq_schema && ! empty( $block->inner_blocks ) ) {
	require_once dirname( __DIR__, 3 ) . '/includes/product-faq-schema.php';

	foreach ( $block->inner_blocks as $inner_block ) {
		if ( 'sgs/accordion-item' !== $inner_block->name ) {
			continue;
		}

		$question = isset( $inner_block->attributes['title'] )
			? wp_strip_all_tags( $inner_block->attributes['title'] )
			: '';

		if ( empty( $question ) ) {
			continue;
		}

		// Render the item's inner blocks to get the answer HTML.
		$answer_html = '';
		if ( ! empty( $inner_block->inner_blocks ) ) {
			foreach ( $inner_block->inner_blocks as $answer_block ) {
				$answer_html .= ( new WP_Block( $answer_block->parsed_block ) )->render();
			}
		}

		$answer_html = trim( $answer_html );
		if ( empty( $answer_html ) ) {
			continue;
		}

		// The page collector keeps one entry per question and hooks the footer emitter once.
		sgs_faq_collect_item( $question, wp_strip_all_tags( $answer_html ) );
	}
}
