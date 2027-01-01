<?php
/**
 * Server-side render for the SGS Testimonial Slider block.
 *
 * Slides are sgs/testimonial InnerBlocks (FR-22-6). The render iterates
 * $block->inner_blocks, renders each child via $inner_block->render(), and
 * wraps it in the existing .sgs-testimonial-slider__slide container so
 * view.js (which queries '.sgs-testimonial-slider__slide') and style.css
 * work unchanged.
 *
 * Dots and arrows are derived from count( $block->inner_blocks ) so the
 * navigation count is always in sync with the actual number of testimonials.
 *
 * Schema.org Review JSON-LD is rebuilt from each inner block's stored
 * attributes (read from $inner_block->parsed_block['attrs']) so structured
 * data is preserved without requiring the scalar testimonials array.
 *
 * NO-INLINE: this block emits zero inline style property declarations.
 * Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check.
 * The block's own color + typography values are emitted into THIS BLOCK'S
 * OWN scoped `.{uid}` <style> (composite caveat — mirrors sgs/hero — these do
 * NOT ride through the shared wrapper's `extra_styles`, which would inline
 * them). Base spacing/border-radius/max-width are the wrapper's own
 * scoped mechanism. The transition CSS custom-property VALUES ($css_vars
 * below) ride the wrapper's `extra_styles`.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner block content (unused — we iterate inner_blocks directly).
 * @var \WP_Block $block      Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/class-sgs-container-wrapper.php';
require_once dirname( __DIR__, 3 ) . '/includes/lucide-icons.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-motion-pause.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-motion-easing.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-carousel-arrows.php';

// CSS-keyword sanitiser — for free-text attrs concatenated into raw CSS
// declarations (textTransform / fontWeight / fontStyle / border-style) —
// letters + hyphen only. Mirrors sgs/hero's proven sanitiser.
// CSS length/unit sanitiser — for free-text length values (letterSpacing,
// border width/radius) concatenated into raw CSS declarations.
// ── Attribute extraction ───────────────────────────────────────────────────
$autoplay       = $attributes['autoplay'] ?? false;
$autoplay_speed = $attributes['autoplaySpeed'] ?? 5000;
$show_dots      = $attributes['showDots'] ?? true;
$show_arrows    = $attributes['showArrows'] ?? true;
// slidesVisible is a TIER OBJECT; a saved scalar reads as the desktop count. Tablet inherits desktop, mobile is one
// slide, unless the tier is set.
$slides_tiers   = sgs_responsive_normalise_object( $attributes['slidesVisible'] ?? 1 );
$slides_visible = max( 1, absint( $slides_tiers['desktop'] ?? 1 ) );
$slides_tablet  = absint( $slides_tiers['tablet'] ?? 0 );
$slides_mobile  = absint( $slides_tiers['mobile'] ?? 0 );
$loops          = (bool) ( $attributes['loopCarousel'] ?? true );
// NOTE: cardStyle is not read here — the slide wrapper is positioning-only
// (no card-in-a-card). It flows to child sgs/testimonial blocks
// as `sgs/testimonialVariant` via block.json `providesContext`, resolved in
// sgs/testimonial's own render.php ($block->context), not by this parent.
// backgroundColourHover is read by sgs_fill_decls() directly (below) — no
// local variable needed. textColourHover is read here: it feeds the
// gradient-resolve calc below, not the combined hover-decls array (see the
// comment further down).
$hover_text_colour   = $attributes['textColourHover'] ?? '';
// transitionDuration/transitionEasing are read directly by sgs_transition_vars()
// below — no local variable needed here.

/*
 * Drag momentum — BLOCK-PRIVATE, deliberately NOT the shared Tier G roster.
 * This carousel is `overflow: hidden` with a transform-based clone-loop
 * driven by `--sgs-slider-offset`, so it is never a genuine native
 * `overflow-x: auto|scroll` element — the shared runtime's
 * `isNativeHorizontalScroller()` check cannot attach to it.
 *
 * The working mechanism is this block's OWN: the pointer-drag in view.js
 * plus its private InertiaPlugin momentum layer, which imports the plugin
 * dynamically and only for an instance that opted in — so a page with the
 * toggle off still fetches zero bytes of GSAP. The marker below is
 * block-private grammar (`data-sgs-slider-momentum`), read only by this
 * block's view.js, and is invisible to the shared registry's `data-sgs-fx`
 * sniff by construction.
 */
$drag_to_scroll = (bool) ( $attributes['dragToScroll'] ?? false );

$track_momentum_attr = $drag_to_scroll ? ' data-sgs-slider-momentum="true"' : '';

// Derive total slide count from actual inner blocks.
$inner_blocks       = $block->inner_blocks ?? array();
$total_testimonials = count( $inner_blocks );

// ── Wrapper classes + CSS vars ─────────────────────────────────────────────
$classes = array(
	'sgs-testimonial-slider',
);

// ── Scoped-style uid (NO-INLINE contract — Spec 32) ─────────────────────────
// Own uid, independent of the wrapper's internal responsive-CSS uid — used to
// scope THIS BLOCK'S color/typography <style> below (mirrors sgs/hero). This
// is a CLASS (contract §B3-style scoping) — the root also carries the WP
// `anchor` id, so the scoped hook must never collide with it.
$uid      = 'sgs-testimonial-slider-' . substr( md5( wp_json_encode( $attributes ) . ( $block->parsed_block['attrs']['anchor'] ?? '' ) ), 0, 8 );
$root_sel = '.' . $uid . '.wp-block-sgs-testimonial-slider';
$classes[] = $uid;

// NO-INLINE: this block emits zero inline style property declarations.
// Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check.
// Read the resolved values from $attributes['style'] here and emit them into
// THIS BLOCK'S OWN scoped <style> (composite caveat — do NOT pass these as
// wrapper `extra_styles`, that path inlines). Base spacing/border-radius/
// max-width is a SEPARATE mechanism the wrapper already handles scoped
// internally — not duplicated here.
$slider_scoped_css = '';

// Text colour (flat-or-gradient, base + hover) — block-private, on the SAME
// root selector as the background paint below.
//
// ⛔ NOT sgs_text_decls()/sgs_emit_state_colour_css() — that pair is
// text-decls-NAIVE: sgs_text_decls() resolves flat-vs-gradient via
// sgs_resolve_text_colour_or_gradient() but then feeds the result through
// sgs_colour_value() unconditionally, which expects a slug/hex, not a full
// gradient() function string, so a gradient emits
// `color:var(--wp--preset--color--linear-gradient90degff...)` — garbage, not
// a working gradient. The correct pattern (used by sgs/pricing-table's
// ctaColour, sgs/modal's closeColourText, sgs/google-reviews) is
// sgs_resolve_text_colour_or_gradient() -> sgs_text_colour_decl() ->
// sgs_text_colour_gradient_fallback_rule(), used below.
$slider_text_normal_resolved = sgs_resolve_text_colour_or_gradient(
	(string) ( $attributes['textColour'] ?? '' ),
	(string) ( $attributes['textColourGradient'] ?? '' )
);
if ( '' !== $slider_text_normal_resolved ) {
	$slider_text_normal_decl = sgs_text_colour_decl( $slider_text_normal_resolved );
	if ( '' !== $slider_text_normal_decl ) {
		$slider_scoped_css .= $root_sel . '{' . $slider_text_normal_decl . '}';
	}
	$slider_scoped_css .= sgs_text_colour_gradient_fallback_rule( $root_sel, $slider_text_normal_resolved );
}

$slider_text_hover_resolved = sgs_resolve_text_colour_or_gradient(
	$hover_text_colour,
	(string) ( $attributes['textColourHoverGradient'] ?? '' )
);
if ( '' !== $slider_text_hover_resolved ) {
	$slider_text_hover_decl = sgs_text_colour_decl( $slider_text_hover_resolved );
	if ( '' !== $slider_text_hover_decl ) {
		$slider_scoped_css .= sgs_hover_state_rules( $root_sel, $slider_text_hover_decl, ':focus-visible' );
	}
	if ( $slider_text_hover_resolved !== $slider_text_normal_resolved ) {
		$slider_scoped_css .= sgs_hover_media_wrap(
			sgs_text_colour_gradient_fallback_rule( SGS_HOVER_NOT_TOUCH . ' ' . $root_sel . ':hover', $slider_text_hover_resolved )
		) . sgs_text_colour_gradient_fallback_rule( $root_sel . ':focus-visible', $slider_text_hover_resolved );
	}
}

// Background (colour + gradient, resting + hover) — painted on a `::after`
// layer, never the root itself, so the text colour/gradient above
// (background-clip:text on the SAME $root_sel) cannot clip or overwrite it
// (both use background-image). Mirrors sgs/info-box. The border
// gradient's masked ring (below) owns `::before` on this same root, so
// `::after` is free.
//
// supports.color.gradients is off so core renders no gradient panel competing
// with the SGS colour panel; the gradient control is the block-private
// backgroundColourGradient exposed through fillRow().
$slider_bg_decls = sgs_fill_decls(
	$attributes,
	array(
		'base'           => 'backgroundColour',
		'hover'          => 'backgroundColourHover',
		'gradient'       => 'backgroundColourGradient',
		'hover_gradient' => 'backgroundColourHoverGradient',
	)
);
$slider_scoped_css .= sgs_block_background_layer_css(
	$root_sel,
	$slider_bg_decls['normal'][0] ?? '',
	$slider_bg_decls['hover'][0] ?? ''
);

// (border width/style/colour are block-private attrs, emitted below)

// Typography — root prefix '', shared TypographyControls/sgs_typography_css_rule()
// mechanism. The block itself renders no direct text node (the quote text
// belongs to the child sgs/testimonial InnerBlocks), so this scopes to the
// root element (block.json `selectors.typography` targets the root too).
// letterSpacing/textTransform/textAlign are honest gaps the shared helper
// doesn't cover (matches sgs/accordion's wrapper element).
$slider_scoped_css .= sgs_typography_css_rule( $attributes, '', $root_sel, '', false, false, sgs_object_attr_keys( $block ) );

// Skip-serialised `color` support also stops WP auto-adding the standard
// has-*-color / has-*-background-color classes onto the wrapper — re-add them
// manually (mirrors sgs/hero + sgs/quote) so preset palette colours still
// resolve visually.
$slider_preset_text_slug = isset( $attributes['textColor'] ) ? sanitize_html_class( $attributes['textColor'] ) : '';
$slider_preset_bg_slug   = isset( $attributes['backgroundColor'] ) ? sanitize_html_class( $attributes['backgroundColor'] ) : '';
if ( '' !== $slider_preset_text_slug ) {
	$classes[] = 'has-text-color';
	$classes[] = 'has-' . $slider_preset_text_slug . '-color';
}
if ( '' !== $slider_preset_bg_slug ) {
	$classes[] = 'has-background';
	$classes[] = 'has-' . $slider_preset_bg_slug . '-background-color';
}

// ── Own CSS vars — carried as extra_styles into the wrapper helper ─────────
// SGS_Container_Wrapper merges these with any container-level style declarations
// (gap, align/maxWidth/contentWidth, etc.) before calling get_block_wrapper_attributes().
$css_vars = sgs_transition_vars( $attributes );

// Hover colours emit as a scoped `.{uid}.sgs-testimonial-slider:hover{…}` rule

// ── Root border (width, style, colour, gradient ring, hover paint, radius at
// three tiers) through the shared assembler; its hover colour joins the hover
// declarations below. ──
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
	$slider_scoped_css .= $root_sel . '{' . implode( ';', $border['base'] ) . ';}';
}
$slider_scoped_css .= implode( '', $border['rules'] );
if ( $border['tablet'] ) {
	$slider_scoped_css .= sgs_emit_tier_decls( $root_sel, array( 'tablet' => $border['tablet'] ) );
}
if ( $border['mobile'] ) {
	$slider_scoped_css .= sgs_emit_tier_decls( $root_sel, array( 'mobile' => $border['mobile'] ) );
}

// (assembled below, appended to $slider_scoped_css), NOT as inline
// `--sgs-hover-*` VALUES. An inline `--var` (a) leaves a `style` attribute on
// the root and (b) breaks a `[style*="--sgs-hover-*"]`
// presence-selector gate the moment the value is scoped (Spec 32 FR-32-4).
// A per-instance `:hover` rule
// beats the base rule and applies only when the operator set a hover colour —
// variant-safe, so no resting-value fallback is needed (mirrors sgs/info-box).
//
// Background/text hover colours are NOT in this array — they are emitted
// above by sgs_block_background_layer_css()/sgs_text_colour_decl() (background
// on its own `::after` layer; text alongside its base state), so building
// them here too would duplicate the same declarations on the same selector.
$slider_hover_decls = array();
$slider_hover_decls = array_merge( $slider_hover_decls, $border['hover'] );
if ( $slider_hover_decls ) {
	// Via the ONE shared hover-colour helper — also emits the `:focus-visible`
	// twin a keyboard user needs.
	$slider_scoped_css .= sgs_emit_state_colour_css( $root_sel, array(), $slider_hover_decls );
}

// ── Own extra attrs — carousel data-* + ARIA region attrs ─────────────────
// view.js queries .sgs-testimonial-slider[data-autoplay] / [data-speed] /
// [data-slides] on the OUTER wrapper. These must ride through extra_attrs so
// they are present on the element that get_block_wrapper_attributes() emits.
// role/aria-roledescription/aria-label ride the same array so the wrapper
// helper owns the tag.
$slider_extra_attrs = array(
	'data-autoplay'        => $autoplay ? 'true' : 'false',
	'data-speed'           => (string) absint( $autoplay_speed ),
	'data-slides'          => (string) absint( $slides_visible ),
	'role'                 => 'region',
	'aria-roledescription' => 'carousel',
	'aria-label'           => esc_attr__( 'Customer Testimonials', 'sgs-blocks' ),
);
// The change animation: view.js reads these from the root when a slide change should fade the new cards in.
if ( 'fade-up' === ( $attributes['changeTransition'] ?? 'slide' ) ) {
	$slider_extra_attrs['data-change']          = 'fade-up';
	$slider_extra_attrs['data-change-distance'] = (string) (float) ( $attributes['changeDistance'] ?? 26 );
	$slider_extra_attrs['data-change-duration'] = (string) absint( $attributes['changeDuration'] ?? 520 );
	$slider_extra_attrs['data-change-easing']   = sgs_motion_easing_css( (string) ( $attributes['changeEasing'] ?? 'drafts' ), '', 'ease' );
}
if ( ! $loops ) {
	$slider_extra_attrs['data-loop'] = 'false';
}
// view.js sizes its loop padding to the largest visible count of any device.
if ( $slides_tablet > 0 ) {
	$slider_extra_attrs['data-slides-tablet'] = (string) $slides_tablet;
}
if ( $slides_mobile > 0 ) {
	$slider_extra_attrs['data-slides-mobile'] = (string) $slides_mobile;
}

// ── Track style ────────────────────────────────────────────────────────────
// Scoped rule (not an inline `style=` attr) — this block's own `<style>`
// mechanism ($slider_scoped_css / $root_sel, built above) already exists, so
// the track's --sgs-slides-visible value rides that channel instead of a
// literal `style=` attribute on the __track element.
$slider_scoped_css .= $root_sel . ' .sgs-testimonial-slider__track{--sgs-slides-visible:' . absint( $slides_visible ) . '}';
// Tablet and mobile counts print only when set. The stylesheet's phone rule reads --sgs-slides-visible-mobile (one slide
// when absent), so the mobile count rides that name.
$slider_scoped_css .= sgs_emit_tier_decls(
	$root_sel . ' .sgs-testimonial-slider__track',
	array(
		'tablet' => $slides_tablet > 0 ? array( '--sgs-slides-visible:' . $slides_tablet ) : array(),
		'mobile' => $slides_mobile > 0 ? array( '--sgs-slides-visible-mobile:' . $slides_mobile ) : array(),
	)
);
// The track clips to hide the slides outside the window. In a row with `loopCarousel` off (no loop copies), at a width where
// every slide fits, none is outside it, so the track does not clip and a tilted card, a hover lift or a shadow is drawn whole.
// The widths are the ones the counts above apply to: tablet inherits desktop, a phone shows one unless set.
$slider_shown_at = array(
	'desktop'     => $slides_visible,
	'tablet-only' => $slides_tablet > 0 ? $slides_tablet : $slides_visible,
	'mobile'      => $slides_mobile > 0 ? $slides_mobile : 1,
);
foreach ( $slider_shown_at as $range => $shown ) {
	if ( ! $loops && $total_testimonials <= $shown ) {
		$slider_scoped_css .= SGS_Breakpoints::media( $range ) . '{' . $root_sel . ' .sgs-testimonial-slider__track{overflow:visible}}';
	}
}
// The peek: a length per device taken off the width the visible cards share, so the next card shows at the edge.
if ( isset( $attributes['slidePeek'] ) && is_array( $attributes['slidePeek'] ) ) {
	$slider_scoped_css .= sgs_emit_responsive_css(
		$root_sel . ' .sgs-testimonial-slider__track',
		array(
			array(
				'value'     => $attributes['slidePeek'],
				'css'       => '--sgs-slide-peek',
				'transform' => 'sgs_css_length_value',
			),
		)
	);
}
// The space between slides: a real `gap` on the slide list (which lays the slides out) plus --sgs-slide-gap on the track, which the slide
// flex-basis calc read (falling back to the spacing preset), so the cards still fill the track exactly.
if ( isset( $attributes['slideGap'] ) && is_array( $attributes['slideGap'] ) ) {
	$slider_scoped_css .= sgs_emit_responsive_css(
		$root_sel . ' .sgs-testimonial-slider__track',
		array(
			array(
				'value'     => $attributes['slideGap'],
				'css'       => '--sgs-slide-gap',
				'transform' => 'sgs_css_length_value',
			),
		)
	);
	$slider_scoped_css .= sgs_emit_responsive_css(
		$root_sel . ' .sgs-testimonial-slider__list',
		array(
			array(
				'value'     => $attributes['slideGap'],
				'css'       => 'gap',
				'transform' => 'sgs_css_length_value',
			),
		)
	);
}
// The space between each side arrow and the track, on the row that holds them. Empty leaves the stylesheet's preset.
if ( isset( $attributes['arrowGap'] ) && is_array( $attributes['arrowGap'] ) ) {
	$slider_scoped_css .= sgs_emit_responsive_css(
		$root_sel . ' .sgs-testimonial-slider__stage',
		array(
			array(
				'value'     => $attributes['arrowGap'],
				'css'       => 'column-gap',
				'transform' => 'sgs_css_length_value',
			),
		)
	);
}
// The bleed: room around the track inside its own clip, so a tilted card, a hover lift or an offset shadow is not cut off
// by the track's overflow. A real padding on the track and an equal negative margin, so the cards do not move.
if ( isset( $attributes['slideBleed'] ) && is_array( $attributes['slideBleed'] ) ) {
	$slider_scoped_css .= sgs_emit_responsive_css(
		$root_sel . ' .sgs-testimonial-slider__track',
		array(
			array(
				'value'     => $attributes['slideBleed'],
				'css'       => 'padding',
				'transform' => 'sgs_css_single_length_value',
			),
			array(
				'value'     => $attributes['slideBleed'],
				'css'       => 'margin',
				'transform' => 'sgs_css_negated_length_value',
			),
		)
	);
}
// The arrows and the pause button (the button kit, prefix `arrow`) and the dots (the carousel dots kit, prefix `dot`): rules only for a
// look setting that is set, so a slider with none set prints what it always did.
$slider_scoped_css .= sgs_carousel_controls_css(
	$attributes,
	$root_sel,
	array(
		'arrows'     => array( '.sgs-testimonial-slider__arrow', '.sgs-testimonial-slider__pause' ),
		'dots'       => '.sgs-testimonial-slider__dots',
		'dot'        => '.sgs-testimonial-slider__dot',
		'active'     => '.sgs-testimonial-slider__dot--active',
		'dot_pseudo' => '::before',
	)
);
// The arrows row's distance above the track (header placement only), printed through the shared carousel arrows helper: a slider
// that keeps its arrows beside the track prints none.
$slider_scoped_css .= sgs_carousel_arrows_header_css( $attributes, $root_sel );
$track_style_attr   = '';

// ── Unique prefix for slide/dot IDs ────────────────────────────────────────
$slider_prefix = wp_unique_id( 'sgs-slider-' );

// ── Build slides from InnerBlocks ──────────────────────────────────────────
// Each sgs/testimonial child is rendered by its own render.php (which echoes
// its card shell + $content). We wrap it in .sgs-testimonial-slider__slide
// so view.js querySelectorAll('.sgs-testimonial-slider__slide') still finds it,
// and CSS scroll-snap / flex-sizing rules continue to apply unchanged.
$slides_html  = '';
$schema_items = array();
$slide_index  = 1;

foreach ( $inner_blocks as $inner_block ) {
	// Render the child block — this calls sgs/testimonial's render.php.
	$child_html = $inner_block->render();

	// WCAG 2.2: role="group" + aria-roledescription="slide" + aria-label="N of Total"
	// gives carousel slides a clear semantic identity for screen readers.
	/* translators: 1: current slide number, 2: total number of slides */
	$slide_label = esc_attr( sprintf( __( '%1$d of %2$d', 'sgs-blocks' ), $slide_index, $total_testimonials ) );
	$slide_id    = esc_attr( $slider_prefix ) . '-slide-' . $slide_index;

	$slides_html .= sprintf(
		'<div id="%s" class="sgs-testimonial-slider__slide" role="group" aria-roledescription="slide" aria-label="%s">%s</div>',
		$slide_id,
		$slide_label,
		$child_html // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by WP block API.
	);

	// ── Collect Schema.org data from inner block attrs ─────────────────────
	// $inner_block->parsed_block['attrs'] holds the stored block comment JSON.
	// These attrs are present on every stored inner block.
	$child_attrs  = $inner_block->parsed_block['attrs'] ?? array();
	$child_name   = wp_strip_all_tags( $child_attrs['name'] ?? '' );
	$child_quote  = wp_strip_all_tags( $child_attrs['quote'] ?? '' );
	$child_rating = isset( $child_attrs['ratingStars'] ) ? (float) $child_attrs['ratingStars'] : 0;

	if ( '' !== trim( $child_name ) && '' !== trim( $child_quote ) ) {
		$review = array(
			'@type'      => 'Review',
			'reviewBody' => trim( $child_quote ),
			'author'     => array(
				'@type' => 'Person',
				'name'  => trim( $child_name ),
			),
		);
		if ( $child_rating > 0 ) {
			$review['reviewRating'] = array(
				'@type'       => 'Rating',
				'ratingValue' => $child_rating,
				'bestRating'  => 5,
			);
		}
		$schema_items[] = $review;
	}

	++$slide_index;
}

// ── Arrows — always rendered when showArrows is enabled, regardless of count
// (nav must show and rotate even when total === slidesVisible, e.g. 4 cards,
// 3 visible).
$arrow_prev_html = '';
$arrow_next_html = '';
if ( $show_arrows && $total_testimonials > 0 ) {
	// Chevron SVGs from the shared Lucide icon library (same mechanism used by
	// sgs/accordion-item + sgs/nav-drawer). The SVG is trusted static markup
	// from sgs_get_lucide_icon() (mirrors the escaping pattern used elsewhere
	// in this codebase for the same helper).
	// An unknown slug falls back to the chevron.
	$arrow_prev_slug = sanitize_key( (string) ( $attributes['arrowIconPrev'] ?? 'chevron-left' ) );
	$arrow_next_slug = sanitize_key( (string) ( $attributes['arrowIconNext'] ?? 'chevron-right' ) );
	$arrow_prev_icon = function_exists( 'sgs_get_lucide_icon' ) ? ( sgs_get_lucide_icon( $arrow_prev_slug ) ?: sgs_get_lucide_icon( 'chevron-left' ) ) : '';
	$arrow_next_icon = function_exists( 'sgs_get_lucide_icon' ) ? ( sgs_get_lucide_icon( $arrow_next_slug ) ?: sgs_get_lucide_icon( 'chevron-right' ) ) : '';

	$arrow_prev_html = '<button class="sgs-testimonial-slider__arrow sgs-testimonial-slider__arrow--prev" aria-label="' . esc_attr__( 'Previous testimonial', 'sgs-blocks' ) . '" type="button"><span class="sgs-testimonial-slider__arrow-icon" aria-hidden="true">' . $arrow_prev_icon . '</span></button>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted static SVG from sgs_get_lucide_icon().
	$arrow_next_html = '<button class="sgs-testimonial-slider__arrow sgs-testimonial-slider__arrow--next" aria-label="' . esc_attr__( 'Next testimonial', 'sgs-blocks' ) . '" type="button"><span class="sgs-testimonial-slider__arrow-icon" aria-hidden="true">' . $arrow_next_icon . '</span></button>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted static SVG from sgs_get_lucide_icon().
}

// ── Dots — always rendered when showDots is enabled, regardless of count. A looping slider has one per testimonial; one
// that stops at the end has one per position the narrowest view can rest at, and view.js hides those a wider view cannot.
$dot_total = $loops
	? $total_testimonials
	: max( 1, $total_testimonials - min( $slides_visible, $slides_tablet ? $slides_tablet : $slides_visible, max( 1, $slides_mobile ) ) + 1 );
$dots_html = '';
if ( $show_dots && $total_testimonials > 0 ) {
	$dots_html = '<div class="sgs-testimonial-slider__dots" role="group" aria-label="' . esc_attr__( 'Testimonial navigation', 'sgs-blocks' ) . '">';
	for ( $d = 1; $d <= $dot_total; $d++ ) {
		$is_first    = ( 1 === $d );
		$this_dot_id = esc_attr( $slider_prefix ) . '-dot-' . $d;
		$controls_id = esc_attr( $slider_prefix ) . '-slide-' . $d;
		$dots_html  .= sprintf(
			'<button id="%s" class="sgs-testimonial-slider__dot%s" aria-current="%s" aria-controls="%s" aria-label="%s" type="button"></button>',
			$this_dot_id,
			$is_first ? ' sgs-testimonial-slider__dot--active' : '',
			$is_first ? 'true' : 'false',
			$controls_id,
			/* translators: 1: slide number, 2: total slides */
			esc_attr( sprintf( __( 'Go to testimonial %1$d of %2$d', 'sgs-blocks' ), $d, $total_testimonials ) )
		);
	}
	$dots_html .= '</div>';
}

// ── Pause / play button (WCAG 2.2.2) — the shared control, an option
// (pauseButton, off by default), printed when autoplay is on and there is more
// than one slide to move to. Rendered hidden; view.js shows it once autoplay
// runs (never under reduced motion).
$pause_html = '';
if ( $autoplay && ! empty( $attributes['pauseButton'] ) && $total_testimonials > 1 ) {
	$pause_html = sgs_motion_pause_button(
		array(
			'block'     => 'sgs-testimonial-slider',
			'label'     => __( 'Pause testimonials', 'sgs-blocks' ),
			'placement' => 'inline',
		)
	);
}

// ── Controls bar (dots + pause button) — rendered when it holds one of them: its top margin would draw on an empty box.
$controls_html = '';
if ( '' !== $dots_html . $pause_html ) {
	$controls_html = '<div class="sgs-testimonial-slider__controls">' . $dots_html . $pause_html . '</div>';
}

// The Gap setting is the space between the cards and the dots / pause row beneath them; the outer box lays nothing out, so a gap
// printed on it does nothing.
if ( '' !== $dots_html . $pause_html && isset( $attributes['gap'] ) && is_array( $attributes['gap'] ) ) {
	$slider_scoped_css .= sgs_emit_responsive_css(
		$root_sel . ' .sgs-testimonial-slider__controls',
		array(
			array(
				'value'     => $attributes['gap'],
				'css'       => 'margin-top',
				'transform' => 'sgs_css_length_value',
			),
		)
	);
}


// ── Schema.org Review JSON-LD ──────────────────────────────────────────────
// Rebuilt from inner block attrs above. If $total_testimonials is 0
// (block has no inner blocks yet — e.g. freshly inserted), no schema emitted.
$schema_html = '';
if ( ! empty( $schema_items ) ) {
	$schema_html = sprintf(
		'<script type="application/ld+json">%s</script>',
		// One shared encoder (FR-30-9): JSON_UNESCAPED_SLASHES disabled PHP's default
		// `\/` guard with no JSON_HEX_TAG to replace it, so a `</script>` in any
		// testimonial quote or attribution could close this tag. Sgs_Schema adds
		// JSON_HEX_TAG.
		\SGS\Blocks\Sgs_Schema::encode_jsonld( $schema_items )
	);
}

/*
 * ── Output ─────────────────────────────────────────────────────────────────
 * WCAG 2.2 AA — carousel pattern (ARIA 1.2):
 * - Outer wrapper: role="region" + aria-roledescription="carousel" + aria-label
 * - Track: aria-live="polite" announces slide changes to screen readers
 * - Slides: role="group" + aria-label="N of Total" (view.js updates on transition)
 *
 * Layout structure (non-split):
 *   .sgs-testimonial-slider  (outer wrapper)
 *     .sgs-testimonial-slider__arrows  (header placement only: [prev] [next], placed above the track)
 *     .sgs-testimonial-slider__stage  (flex row: [prev] [track] [next])
 *       .sgs-testimonial-slider__arrow--prev
 *       .sgs-testimonial-slider__track
 *       .sgs-testimonial-slider__arrow--next
 *     .sgs-testimonial-slider__controls  (below row: dots + pause button)
 *       .sgs-testimonial-slider__dots
 *
 * Arrows flank the track as flex siblings — they never overlap card content — unless the header placement lifts them into the
 * arrows row above the track.
 * Controls bar sits beneath the full-width card row, centred.
 */
// Header placement: the two arrows are one row before the stage (the carousel package's `.sgs-carousel-arrows` places it above the track), so the stage
// holds the track alone; with the arrows off there is no row (includes/helpers-carousel-arrows.php).
$arrows          = sgs_carousel_arrows_row( $attributes, $arrow_prev_html, $arrow_next_html, 'sgs-testimonial-slider__arrows' );
$arrows_row      = $arrows['row'];
$arrow_prev_html = $arrows['prev'];
$arrow_next_html = $arrows['next'];
$slider_inner = sprintf(
	'%s<div class="sgs-testimonial-slider__stage">%s<div class="sgs-testimonial-slider__track" aria-live="polite" tabindex="0"%s%s>%s</div>%s</div>%s',
	$arrows_row,
	$arrow_prev_html,
	$track_style_attr,
	$track_momentum_attr,
	$slides_html,
	$arrow_next_html,
	$controls_html
);

// ── Build $inner_html for the wrapper helper ───────────────────────────────
// The slider inner IS the interior. $schema_html is appended outside the region
// tag (same as before) — it is a <script type="application/ld+json"> which must
// not be inside a landmark.
$carousel_inner = $slider_inner;

// ── Own scoped <style> (no-inline contract §A) ──────────────────────────────
// $slider_scoped_css holds this block's color/typography/border output (built
// above via wp_style_engine_get_styles, all pre-sanitised). wp_strip_all_tags
// (NOT esc_html) blocks a Contributor CSS-injection payload from smuggling a
// closing </style> while leaving `>` combinators intact — mirrors sgs/hero.
$slider_style_tag = '';
if ( $slider_scoped_css ) {
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_strip_all_tags() applied below; $slider_scoped_css built from pre-sanitised values only.
	$slider_style_tag = sprintf( '<style id="%s">%s</style>', esc_attr( $uid ), wp_strip_all_tags( $slider_scoped_css ) );
}

// ── WS-4 wrapper via SGS_Container_Wrapper ─────────────────────────────────
// tag='div' — WCAG carousel region is a <div>; the __stage/__track structure
// is preserved in $carousel_inner. CSS vars (transition, hover) ride in
// extra_styles (custom-property VALUES only — allowed inline per §A). Carousel
// data-* + ARIA region attributes ride in extra_attrs. $schema_html is appended
// after the wrapper element (outside the landmark).
// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped -- HTML built with esc_* helpers throughout; $schema_html uses wp_json_encode; $slider_style_tag pre-sanitised above.
echo $slider_style_tag . SGS_Container_Wrapper::render(
	$attributes,
	$block,
	$carousel_inner,
	'layout',
	array(
		'tag'           => 'div',
		'extra_classes' => $classes,
		'extra_styles'  => $css_vars,
		'extra_attrs'   => $slider_extra_attrs,
	)
) . $schema_html;
// phpcs:enable WordPress.Security.EscapeOutput.OutputNotEscaped
