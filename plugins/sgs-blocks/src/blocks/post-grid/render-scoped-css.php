<?php
/**
 * Post Grid — scoped CSS assembly (NO-INLINE: no inline style declarations) and the root class list.
 *
 * Partial of render.php, included with a plain require so it shares render.php's
 * local scope (required once per block instance).
 *
 * Reads: $uid, $layout, $attributes, $card_params, $hover_bg, $hover_border, $hover_text_raw, $hover_text_gradient_raw, $extra_attrs.
 * Writes: $post_grid_classes, $responsive_css (printed as the scoped <style>), $extra_attrs (separator data attribute).
 *
 * @package SGS\Blocks
 */


defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/filter-border-attrs.php';
require_once __DIR__ . '/card-radius-vars.php';

// -------------------------------------------------------------------------
// NO-INLINE: this block emits zero inline style property declarations. Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check.
// Read the resolved values from
// $attributes['style'] here and emit them into POST-GRID'S OWN scoped <style>
// (composite caveat: do NOT pass these as wrapper `extra_styles` — that path
// inlines). Base spacing (padding/margin) is a SEPARATE mechanism the wrapper
// already handles scoped internally (reads the block's own `padding` / `margin`
// tier objects) — not duplicated here.
// -------------------------------------------------------------------------
// $uid is computed earlier (before $card_params) — see the comment there.
$root_sel = '.' . $uid . '.wp-block-sgs-post-grid';

$post_grid_classes = array(
	'sgs-post-grid',
	'sgs-post-grid--' . $layout,
	$uid,
);
if ( ! empty( $attributes['keepEmptyColumns'] ) && 'grid' === $layout ) {
	$post_grid_classes[] = 'sgs-post-grid--fixed-columns';
}

$responsive_css = '';

$post_grid_style_engine_args = array();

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
	$post_grid_style_engine_args['color'] = $color_args;
}

if ( ! empty( $post_grid_style_engine_args ) ) {
	$post_grid_scoped_styles = wp_style_engine_get_styles(
		$post_grid_style_engine_args,
		array( 'selector' => $root_sel )
	);
	if ( ! empty( $post_grid_scoped_styles['css'] ) ) {
		$responsive_css .= $post_grid_scoped_styles['css'];
	}
}

// Typography — migrated off WP-native supports.typography onto the shared
// sgs_typography_css_rule() helper (full-replacement track). The
// native support's actual target was .sgs-post-grid__title (block.json used
// to declare selectors.typography for it, not the block root), so this reads
// the 'title'-prefixed attrs and scopes the rule at the same selector the
// native support used.
$responsive_css .= sgs_typography_css_rule( $attributes, 'title', $root_sel . ' .sgs-post-grid__title', '', false, false, sgs_object_attr_keys( $block ) );
// Pagination page buttons (built by Grid_Pagination) and the load-more button
// (Grid_Pagination in the page, rebuilt by view.js after a filter): each has its
// own typography surface; style.css keeps the 0.875rem/600 and 1rem/600
// defaults inside :where() so these scoped rules win.
$responsive_css .= sgs_typography_css_rule( $attributes, 'pageButton', $root_sel . ' .sgs-post-grid__page-btn', '', false, false, sgs_object_attr_keys( $block ) );
$responsive_css .= sgs_typography_css_rule( $attributes, 'loadMore', $root_sel . ' .sgs-post-grid__load-more', '', false, false, sgs_object_attr_keys( $block ) );
$responsive_css .= \SGS\Blocks\Grid_Pagination::colour_css( $root_sel . ' .sgs-post-grid__page-btn', $attributes, 'pageButton', true );
$responsive_css .= \SGS\Blocks\Grid_Pagination::colour_css( $root_sel . ' .sgs-post-grid__load-more', $attributes, 'loadMore' );
// Card text elements (built by \SGS\Blocks\Post_Grid_REST::render_card, and by the editor
// preview): meta line, image badge, plain category label, excerpt, read-more link.
// Each type default in style.css sits in :where() so these scoped rules win.
$responsive_css .= sgs_typography_css_rule( $attributes, 'meta', $root_sel . ' .sgs-post-grid__meta', '', false, false, sgs_object_attr_keys( $block ) );
$responsive_css .= sgs_typography_css_rule( $attributes, 'badge', $root_sel . ' .sgs-post-grid__badge', '', false, false, sgs_object_attr_keys( $block ) );
$responsive_css .= sgs_typography_css_rule( $attributes, 'category', $root_sel . ' .sgs-post-grid__category', '', false, false, sgs_object_attr_keys( $block ) );
$responsive_css .= sgs_typography_css_rule( $attributes, 'excerpt', $root_sel . ' .sgs-post-grid__excerpt', '', false, false, sgs_object_attr_keys( $block ) );
$responsive_css .= sgs_typography_css_rule( $attributes, 'readMore', $root_sel . ' .sgs-post-grid__readmore', '', false, false, sgs_object_attr_keys( $block ) );

// Skip-serialised `color` support also stops WP auto-adding the standard
// has-*-color / has-*-background-color classes onto the wrapper — re-add them
// manually (mirrors sgs/hero, sgs/quote) so preset palette colours still
// resolve visually.
$post_grid_preset_text_slug = isset( $attributes['textColor'] ) ? sanitize_html_class( $attributes['textColor'] ) : '';
$post_grid_preset_bg_slug   = isset( $attributes['backgroundColor'] ) ? sanitize_html_class( $attributes['backgroundColor'] ) : '';
if ( '' !== $post_grid_preset_text_slug ) {
	$post_grid_classes[] = 'has-text-color';
	$post_grid_classes[] = 'has-' . $post_grid_preset_text_slug . '-color';
}
if ( '' !== $post_grid_preset_bg_slug ) {
	$post_grid_classes[] = 'has-background';
	$post_grid_classes[] = 'has-' . $post_grid_preset_bg_slug . '-background-color';
}

// FR-32-4 as amended: the per-instance card custom-property VALUES used
// to ride inline on EVERY card root (class-post-grid-rest.php). They are
// per-block-instance, not per-card, so they emit once here as a scoped
// descendant rule. Being a descendant selector on the block root, it also
// styles cards injected later by view.js AJAX pagination — those land inside
// `.sgs-post-grid__inner`, still within the root, and CSS applies to DOM added
// after the stylesheet was parsed. Built by the same helper the card renderer
// documents, so the two cannot drift apart.
$responsive_css .= $root_sel . ' .sgs-post-grid__card{' . \SGS\Blocks\Post_Grid_REST::card_vars_decls( $card_params ) . '}';

// The carousel row's scrollbar (includes/helpers-scrollbar.php): hidden unless the block chooses otherwise.
if ( 'carousel' === $layout ) {
	$responsive_css .= sgs_scrollbar_css( $root_sel . ' .sgs-post-grid__inner', sgs_scrollbar_style( $attributes['scrollbarStyle'] ?? null, 'hidden' ) );
}

// cardRadius: the custom properties every card, card image and list-card corner read (style.css declares the 8px default
// on the block root), per device and per corner (card-radius-vars.php). Rules on the root, so the later AJAX-injected cards
// pick them up too. Unset prints nothing.
$responsive_css .= sgs_emit_tier_decls( $root_sel, sgs_post_grid_card_radius_vars( $attributes['cardRadius'] ?? '' ) );

// Filter chips: the resting and active background, text colour, minimum height and weight ride custom properties on the
// block root so style.css keeps owning hover/focus (an unset property prints nothing, so the stylesheet default stays
// today's look). The chips' border is the assembler's, below.
$post_grid_filter_vars = '';
$post_grid_filter_val = sgs_colour_value( (string) ( $attributes['filterBackground'] ?? '' ) );
if ( '' !== $post_grid_filter_val ) {
	$post_grid_filter_vars .= '--sgs-pg-filter-bg:' . $post_grid_filter_val . ';';
}
$post_grid_filter_val = sgs_colour_value( (string) ( $attributes['filterTextColour'] ?? '' ) );
if ( '' !== $post_grid_filter_val ) {
	$post_grid_filter_vars .= '--sgs-pg-filter-text:' . $post_grid_filter_val . ';';
}
$post_grid_filter_val = sgs_colour_value( (string) ( $attributes['filterActiveBackground'] ?? '' ) );
if ( '' !== $post_grid_filter_val ) {
	$post_grid_filter_vars .= '--sgs-pg-filter-active-bg:' . $post_grid_filter_val . ';';
}
$post_grid_filter_val = sgs_colour_value( (string) ( $attributes['filterActiveTextColour'] ?? '' ) );
if ( '' !== $post_grid_filter_val ) {
	$post_grid_filter_vars .= '--sgs-pg-filter-active-text:' . $post_grid_filter_val . ';';
}
$post_grid_filter_val = sgs_css_length_value( $attributes['filterMinHeight'] ?? '' );
if ( '' !== $post_grid_filter_val ) {
	$post_grid_filter_vars .= '--sgs-pg-filter-min-h:' . $post_grid_filter_val . ';';
}
$post_grid_filter_weight = (int) ( $attributes['filterFontWeight'] ?? 0 );
if ( $post_grid_filter_weight >= 100 && $post_grid_filter_weight <= 900 ) {
	$post_grid_filter_vars .= '--sgs-pg-filter-weight:' . $post_grid_filter_weight . ';';
}
if ( '' !== $post_grid_filter_vars ) {
	$responsive_css .= $root_sel . '{' . $post_grid_filter_vars . '}';
}

// A chip's fill and text under the pointer. Empty keeps the stylesheet's primary fill; a set value leaves the active chip in its own
// colours, which the second rule states again.
$post_grid_filter_hovers = array(
	'filterBackgroundHover' => array( 'background-color', 'var(--sgs-pg-filter-active-bg,var(--wp--preset--color--primary,#1a3a5c))' ),
	'filterTextColourHover' => array( 'color', 'var(--sgs-pg-filter-active-text,var(--wp--preset--color--primary-text,var(--wp--preset--color--text-inverse,#fff)))' ),
);
foreach ( $post_grid_filter_hovers as $post_grid_filter_key => list( $post_grid_filter_prop, $post_grid_filter_own ) ) {
	$post_grid_filter_val = sgs_colour_value( (string) ( $attributes[ $post_grid_filter_key ] ?? '' ) );
	if ( '' !== $post_grid_filter_val ) {
		$responsive_css .= $root_sel . ' .sgs-post-grid__filter:hover{' . $post_grid_filter_prop . ':' . $post_grid_filter_val . '}';
		$responsive_css .= $root_sel . ' .sgs-post-grid__filter--active:hover,' . $root_sel . ' .sgs-post-grid__filter[aria-pressed="true"]:hover{' . $post_grid_filter_prop . ':' . $post_grid_filter_own . '}';
	}
}

// The chips' border, resting and active, through the shared border assembler (a width saved as one length is read as a box
// in filter-border-attrs.php). The active rule names the active selector so it keeps beating the resting one, as the
// stylesheet's own active rule did.
$post_grid_filter_attrs = sgs_post_grid_filter_border_attrs( $attributes );
$post_grid_filter_sel        = $root_sel . ' .sgs-post-grid__filter';
$post_grid_filter_active_sel = $post_grid_filter_sel . '--active,' . $post_grid_filter_sel . '[aria-pressed="true"]';
$post_grid_filter_borders    = array(
	array(
		sgs_border_element_decls(
			$post_grid_filter_attrs,
			'filter',
			$post_grid_filter_sel,
			array(
				'colour' => array(
					'base'  => 'filterBorderColour',
					'hover' => 'filterBorderColourHover',
				),
				'radius' => false,
			)
		),
		$post_grid_filter_sel,
	),
	array(
		sgs_border_element_decls(
			$post_grid_filter_attrs,
			'filterActive',
			$post_grid_filter_active_sel,
			array(
				'colour' => array( 'base' => 'filterActiveBorderColour' ),
				'radius' => false,
			)
		),
		$post_grid_filter_active_sel,
	),
);
foreach ( $post_grid_filter_borders as list( $post_grid_filter_border, $post_grid_filter_border_sel ) ) {
	if ( $post_grid_filter_border['base'] ) {
		$responsive_css .= $post_grid_filter_border_sel . '{' . implode( ';', $post_grid_filter_border['base'] ) . ';}';
	}
	$responsive_css .= implode( '', $post_grid_filter_border['rules'] );
	if ( $post_grid_filter_border['tablet'] ) {
		$responsive_css .= sgs_emit_tier_decls( $post_grid_filter_border_sel, array( 'tablet' => $post_grid_filter_border['tablet'] ) );
	}
	if ( $post_grid_filter_border['mobile'] ) {
		$responsive_css .= sgs_emit_tier_decls( $post_grid_filter_border_sel, array( 'mobile' => $post_grid_filter_border['mobile'] ) );
	}
	if ( $post_grid_filter_border['hover'] ) {
		$responsive_css .= sgs_hover_state_rules( $post_grid_filter_border_sel, implode( ';', $post_grid_filter_border['hover'] ), ':focus-visible' );
	}
}

// The image frame's ratio per device (imageRatio) and a fixed frame height per device (imageHeight), which wins over
// the ratio, then the picture's own rules (Spec 49: fit, focal point, radius, shape), printed once for every card.
// Descendant rules on the block root, so cards that view.js pages in later take them too.
$responsive_css .= \SGS\Blocks\Post_Grid_Media::frame_css( $attributes, $root_sel . ' .sgs-post-grid__image' );
$responsive_css .= \SGS\Blocks\Post_Grid_Media::media_css( $uid, $card_params['imageMedia'] );

// categoryPadding / categoryRadius: padding (per device) and corner radius of the plain category
// label. The label's painted background (categoryBadgeBgColour, the ::after layer below) takes
// border-radius:inherit and fills the label's padding box, so both settings shape the painted pill.
$post_grid_category_sel   = $root_sel . ' .sgs-post-grid__category';
$post_grid_category_tiers = sgs_responsive_normalise_object( $attributes['categoryPadding'] ?? null, true );
$post_grid_category_pad   = array(
	''                         => $post_grid_category_tiers['desktop'],
	SGS_Breakpoints::media( 'tablet' ) => $post_grid_category_tiers['tablet'],
	SGS_Breakpoints::media( 'mobile' )  => $post_grid_category_tiers['mobile'],
);
foreach ( $post_grid_category_pad as $post_grid_category_media => $post_grid_category_box ) {
	$post_grid_category_decls = sgs_box_object_longhands( is_array( $post_grid_category_box ) ? $post_grid_category_box : array(), 'padding' );
	if ( null === $post_grid_category_decls ) {
		continue;
	}
	$post_grid_category_rule = $post_grid_category_sel . '{' . $post_grid_category_decls . ';}';
	$responsive_css         .= '' === $post_grid_category_media ? $post_grid_category_rule : $post_grid_category_media . '{' . $post_grid_category_rule . '}';
}
// The corner radius (one length, or per corner and per device) comes out of the shared border assembler.
$post_grid_category_border = sgs_border_element_decls(
	$attributes,
	'category',
	$post_grid_category_sel,
	array( 'radius' => 'categoryRadius' )
);
if ( $post_grid_category_border['base'] ) {
	$responsive_css .= $post_grid_category_sel . '{' . implode( ';', $post_grid_category_border['base'] ) . ';}';
}
if ( $post_grid_category_border['tablet'] ) {
	$responsive_css .= sgs_emit_tier_decls( $post_grid_category_sel, array( 'tablet' => $post_grid_category_border['tablet'] ) );
}
if ( $post_grid_category_border['mobile'] ) {
	$responsive_css .= sgs_emit_tier_decls( $post_grid_category_sel, array( 'mobile' => $post_grid_category_border['mobile'] ) );
}

// contentPadding / metaMargin / titleMargin / excerptMargin / readMoreMargin / filterPadding: per-device
// boxes (same shape and emitter as categoryPadding above) on the card text area, its parts and the filter
// chips. A descendant rule on the block root, so cards that view.js pages in later take it too. An unset
// side keeps the stylesheet's own value.
$post_grid_box_targets = array(
	'contentPadding' => array( $root_sel . ' .sgs-post-grid__content', 'padding' ),
	'metaMargin'     => array( $root_sel . ' .sgs-post-grid__content > .sgs-post-grid__meta,' . $root_sel . ' .sgs-post-grid__meta-row', 'margin' ),
	'titleMargin'    => array( $root_sel . ' .sgs-post-grid__title', 'margin' ),
	'excerptMargin'  => array( $root_sel . ' .sgs-post-grid__excerpt', 'margin' ),
	'readMoreMargin' => array( $root_sel . ' .sgs-post-grid__readmore', 'margin' ),
	'filterPadding'  => array( $root_sel . ' .sgs-post-grid__filter', 'padding' ),
);
foreach ( $post_grid_box_targets as $post_grid_box_attr => $post_grid_box_target ) {
	$responsive_css .= sgs_emit_responsive_css(
		$post_grid_box_target[0],
		array(
			array(
				'value'        => $attributes[ $post_grid_box_attr ] ?? null,
				'css'          => $post_grid_box_target[1],
				'box'          => true,
				'unit_default' => 'px',
			),
		)
	);
}

// readMorePin: per-device bottom-pinning of the read more link. Pinned makes the card a flex column
// (not the list layout, whose card is a grid), the text area a column that fills it, the excerpt take
// the spare height and the link a full-width row at the card's foot (also when there is no excerpt); inline hands each back to normal flow.
$post_grid_pin_map = static function ( string $pinned, string $inline ): callable {
	return static function ( $raw ) use ( $pinned, $inline ): string {
		if ( 'pinned' === $raw ) {
			return $pinned;
		}
		return 'inline' === $raw ? $inline : '';
	};
};
$post_grid_pin_value = $attributes['readMorePin'] ?? null;
if ( is_array( $post_grid_pin_value ) && array() !== $post_grid_pin_value ) {
	$post_grid_pin_targets = array(
		$root_sel . ':not(.sgs-post-grid--list) .sgs-post-grid__card' => array(
			array( 'display', 'flex', 'block' ),
			array( 'flex-direction', 'column', 'row' ),
		),
		$root_sel . ':not(.sgs-post-grid--list) .sgs-post-grid__content' => array(
			array( 'display', 'flex', 'block' ),
			array( 'flex-direction', 'column', 'row' ),
			array( 'flex', '1 1 auto', '0 1 auto' ),
		),
		$root_sel . ':not(.sgs-post-grid--list) .sgs-post-grid__excerpt' => array(
			array( 'flex', '1 1 auto', '0 1 auto' ),
		),
		$root_sel . ':not(.sgs-post-grid--list) .sgs-post-grid__readmore' => array(
			array( 'align-self', 'stretch', 'auto' ),
		),
		// Zero specificity, so a saved readMoreMargin (a plain class rule) still wins over the pin's top margin.
		':where(' . $root_sel . ':not(.sgs-post-grid--list) .sgs-post-grid__readmore)' => array(
			array( 'margin-top', 'auto', '0' ),
		),
	);
	foreach ( $post_grid_pin_targets as $post_grid_pin_sel => $post_grid_pin_decls ) {
		$post_grid_pin_specs = array();
		foreach ( $post_grid_pin_decls as $post_grid_pin_decl ) {
			$post_grid_pin_specs[] = array(
				'value'     => $post_grid_pin_value,
				'css'       => $post_grid_pin_decl[0],
				'transform' => $post_grid_pin_map( $post_grid_pin_decl[1], $post_grid_pin_decl[2] ),
			);
		}
		$responsive_css .= sgs_emit_responsive_css( $post_grid_pin_sel, $post_grid_pin_specs );
	}
}

// categoryBadgeBgColour background layer — moved to ::after so the
// categoryBadgeColour text-colour gradient can use background-clip:text on the
// same element. This MUST run before the text-colour trio loop below.
$badge_bg_paint_decl = sgs_background_paint_decl( $card_params['categoryBadgeBgColour'], $attributes['categoryBadgeBgColourGradient'] ?? '' );
if ( '' !== $badge_bg_paint_decl ) {
	$responsive_css .= sgs_block_background_layer_css( $root_sel . ' .sgs-post-grid__badge,' . $root_sel . ' .sgs-post-grid__category', $badge_bg_paint_decl );
}

// (778879732 rollout, Phase 3) — titleColour/excerptColour/metaColour/
// readMoreColour gradient siblings. Emitted as DIRECT declarations at the real
// card element selectors (not the --sgs-pg-* custom-property chain above,
// which cannot carry a gradient), scoped under $root_sel so the same
// descendant-selector rule also styles cards injected later by view.js AJAX
// pagination. Mirrors sgs/counter's numberColour/labelColour pattern.
//
// categoryBadgeColour joins this same loop (2026-09-05, colour-conformance
// closeout): the value is BLOCK-LEVEL, identical for every card in this grid
// (card_params is built once above from $attributes, not per-post), NOT
// per-post data — the badge paints a static operator-chosen colour, not a
// value derived from the post's own category term. It still rides the
// --sgs-pg-badge-colour custom property too (\SGS\Blocks\Post_Grid_REST::card_vars_decls(),
// consumed by style.css's `.sgs-post-grid__badge`/`.sgs-post-grid__category`
// fallback rules) — that legacy custom-property chain is harmless dead weight
// now (categoryBadgeBgColour still legitimately needs it, a fill/
// background-color value, not a text/color one), because this loop's
// $root_sel-scoped rule out-specifies the bare-class style.css default
// unconditionally (same "own scoped rule beats the compiled stylesheet"
// mechanism documented for sgs/option-picker — no new mechanism needed here
// either). categoryBadgeColour drives TWO mutually-exclusive elements
// depending on cardStyle (badge pill for card/overlay, plain inline label for
// flat/minimal — class-post-grid-rest.php render_card() lines ~440/480), so
// the selector is comma-joined to both, mirroring sgs/pricing-table's
// title_sel dual-alias-selector pattern.
$post_grid_text_rows = array(
	'titleColour'         => $root_sel . ' .sgs-post-grid__title a',
	'excerptColour'       => $root_sel . ' .sgs-post-grid__excerpt',
	'metaColour'          => $root_sel . ' .sgs-post-grid__meta',
	'categoryBadgeColour' => $root_sel . ' .sgs-post-grid__badge,' . $root_sel . ' .sgs-post-grid__category',
	'readMoreColour'      => $root_sel . ' .sgs-post-grid__readmore',
);
foreach ( $post_grid_text_rows as $post_grid_attr => $post_grid_sel ) {
	$post_grid_flat      = $card_params[ $post_grid_attr ] ?? '';
	$post_grid_gradient  = $attributes[ $post_grid_attr . 'Gradient' ] ?? '';
	$post_grid_effective = sgs_resolve_text_colour_or_gradient( $post_grid_flat, $post_grid_gradient );
	if ( '' === $post_grid_effective ) {
		continue;
	}
	$post_grid_decl = sgs_text_colour_decl( $post_grid_effective );
	if ( '' !== $post_grid_decl ) {
		$responsive_css .= $post_grid_sel . '{' . $post_grid_decl . ';}';
	}
	$responsive_css .= sgs_text_colour_gradient_fallback_rule( $post_grid_sel, $post_grid_effective );
}

// categoryBadgeColourHover (colour-conformance text-colour trio closeout,
// 2026-09-07) — category badge text colour on :hover/:focus-within, with
// optional gradient sibling. Emitted as a separate descendant rule for the
// same comma-joined selector as the base categoryBadgeColour (both
// .sgs-post-grid__badge and .sgs-post-grid__category are mutually-exclusive
// per cardStyle). This is a standalone section separate from the trio loop
// because it targets the CARD's :hover, not a text-element's direct :hover —
// render.php's own comment at line 609-611 calls this an 'ancestor-hover shape'.
if ( '' !== ( $attributes['categoryBadgeColourHover'] ?? '' ) ) {
	$badge_hover_colour = sgs_colour_value( $attributes['categoryBadgeColourHover'] );
	$responsive_css .= sgs_emit_state_colour_css(
		$root_sel . ' .sgs-post-grid__badge,' . $root_sel . ' .sgs-post-grid__category',
		array(),
		array( 'color:' . $badge_hover_colour )
	);
}

// Hover colour shifts (background/text/border) — per-instance scoped rules via
// sgs_emit_state_colour_css(), same as sgs/info-box.
// Bean-locked: no hardcoded fallback colour — an unset hover colour renders NO
// hover change at all.
$post_grid_card_sel = $root_sel . ' .sgs-post-grid__card';

// Background: card/overlay/flat/minimal all use the same --sgs-hover-bg override
// value, so one rule covers every card style.
if ( $hover_bg ) {
	$responsive_css .= sgs_emit_state_colour_css( $post_grid_card_sel, array(), array( 'background-color:' . $hover_bg ) );
}

// Image fill: the image frame and the no-image placeholder, hovering with the card.
$image_fill = sgs_fill_decls(
	$attributes,
	array(
		'base'  => 'imageBackgroundColour',
		'hover' => 'imageBackgroundColourHover',
	)
);
if ( $image_fill['normal'] ) {
	$responsive_css .= $root_sel . ' .sgs-post-grid__image,' . $root_sel . ' .sgs-post-grid__image-placeholder{' . implode( ';', $image_fill['normal'] ) . ';}';
}
if ( $image_fill['hover'] ) {
	foreach ( array( ' .sgs-post-grid__image', ' .sgs-post-grid__image-placeholder' ) as $image_part ) {
		$responsive_css .= sgs_hover_state_rules( $post_grid_card_sel, implode( ';', $image_fill['hover'] ), ':focus-within', $image_part );
	}
}

// Border: card/overlay/flat all set `border-color` on hover (their fallbacks
// differed — transparent vs the theme border colour — but the override value
// was always the same --sgs-hover-border, so those three collapse into one
// rule). The `minimal` card style is genuinely different: it has no side
// border at rest, only a 2px TOP accent border, so it must keep setting
// `border-top-color` on its own — that is a real property difference, not
// just a fallback difference, so it cannot collapse with the other three.
// Each device's own colour or box of sides prints in that device's query; the minimal card takes the top side's.
foreach ( $hover_border as $hover_border_tier => $hover_border_value ) {
	$hover_border_top = sgs_colour_value( (string) ( is_array( $hover_border_value ) ? ( $hover_border_value['top'] ?? '' ) : $hover_border_value ) );
	$hover_border_css = sgs_emit_state_colour_css( $post_grid_card_sel . ':not(.sgs-post-grid__card--minimal)', array(), sgs_border_colour_decls( $hover_border_value ) )
		. sgs_emit_state_colour_css( $post_grid_card_sel . '.sgs-post-grid__card--minimal', array(), '' !== $hover_border_top ? array( 'border-top-color:' . $hover_border_top ) : array() );
	$responsive_css  .= '' === $hover_border_css || 'desktop' === $hover_border_tier ? $hover_border_css : SGS_Breakpoints::media( $hover_border_tier ) . '{' . $hover_border_css . '}';
}

// Text: NOT routed through sgs_emit_state_colour_css() — that helper's fixed
// template only supports "this selector's own :hover" (it appends `:hover`
// directly onto $selector). This text-hover CSS is the OPPOSITE shape:
// hovering the CARD changes the colour of four DESCENDANT elements (title
// link / excerpt / meta / read-more), each of which already carries its own
// explicit resting `color` declaration — an explicit declaration on an
// element always beats an inherited value regardless of specificity, so
// setting `color` on the card itself would not reach them.
// sgs_hover_state_rules()'s `$suffix` parameter exists for exactly this
// ancestor-hover shape — it lands AFTER the pseudo-class, giving
// `{card}:hover {target}` — so this still goes through the ONE shared
// touch-safe hover mechanism (helpers-hover-state.php) rather than
// hand-rolling a `:hover` rule. The keyboard-focus twin is `:has(:focus-visible)`
// (sgs_hover_state_rules() maps `:focus-within` to it), since the element that
// receives focus (the read-more link) is a descendant, not the card itself.
//
// Flat-or-gradient ("text" builder) — sgs_resolve_text_colour_or_gradient()
// picks textColourHoverGradient when set + valid, leaving the flat
// textColourHover value untouched. sgs_text_colour_decl() emits a plain
// `color:` declaration for a flat colour, or the background-clip:text trio of
// declarations for a gradient. sgs_text_colour_gradient_fallback_rule() is the
// MANDATORY companion @supports fallback for browsers without
// background-clip:text (a no-op for a flat colour) — emitted only once the
// value is known to be a gradient, real declarations only, no hardcoded
// fallback colour, emitted only when the operator has actually set a hover
// text colour or gradient.
$hover_text_effective = sgs_resolve_text_colour_or_gradient( $hover_text_raw, $hover_text_gradient_raw );
// Each part's own hover colour wins over the shared text hover colour, which fills a part that has none.
$post_grid_hover_text_targets = array(
	'titleColourHover'    => ' .sgs-post-grid__title a',
	'excerptColourHover'  => ' .sgs-post-grid__excerpt',
	'metaColourHover'     => ' .sgs-post-grid__meta',
	'readMoreColourHover' => ' .sgs-post-grid__readmore',
);
foreach ( $post_grid_hover_text_targets as $post_grid_hover_attr => $post_grid_hover_text_target ) {
	$post_grid_part_hover = sgs_resolve_text_colour_or_gradient( (string) ( $attributes[ $post_grid_hover_attr ] ?? '' ), '' );
	$post_grid_effective  = '' !== $post_grid_part_hover ? $post_grid_part_hover : $hover_text_effective;
	$hover_text_decl      = sgs_text_colour_decl( $post_grid_effective );
	if ( ! $hover_text_decl ) {
		continue;
	}
	$responsive_css .= sgs_hover_state_rules( $post_grid_card_sel, $hover_text_decl, ':focus-within', $post_grid_hover_text_target );

	// Companion rule — one call per target, matching sgs_hover_state_rules()
	// above (a comma-joined selector list here is safe: unlike
	// sgs_hover_state_rules(), sgs_text_colour_gradient_fallback_rule() takes
	// $selector as an opaque string and never appends a pseudo-class to it).
	$responsive_css .= sgs_text_colour_gradient_fallback_rule(
		$post_grid_card_sel . ':hover' . $post_grid_hover_text_target . ',' . $post_grid_card_sel . ':has(:focus-visible)' . $post_grid_hover_text_target,
		$post_grid_effective
	);
}

// Output responsive CSS if needed. wp_strip_all_tags (NOT esc_html) blocks a
// </style> breakout while leaving CSS combinators like `>` intact (contract
// §D — matches SGS_Container_Wrapper + sgs/hero + sgs/quote + sgs/button).

// ── Border (width, style, colour, gradient ring, none override, radius at
// three tiers) through the shared assembler. The base rule prints before the
// tier rules so a tablet or mobile radius (same specificity) wins in its query.
$border = sgs_border_element_decls(
	$attributes,
	'',
	$root_sel,
	array(
		'colour' => array(
			'base'     => 'borderColour',
			'gradient' => 'borderColourGradient',
		),
	)
);
if ( $border['base'] ) {
	$responsive_css .= $root_sel . '{' . implode( ';', $border['base'] ) . ';}';
}
if ( $border['tablet'] ) {
	$responsive_css .= sgs_emit_tier_decls( $root_sel, array( 'tablet' => $border['tablet'] ) );
}
if ( $border['mobile'] ) {
	$responsive_css .= sgs_emit_tier_decls( $root_sel, array( 'mobile' => $border['mobile'] ) );
}
$responsive_css .= implode( '', $border['rules'] );

// Lines between the grid layout's cards: the shared Separators setting
// (includes/helpers-separators.php), flow path. The grid belongs to `__inner`, not the
// wrapper (the wrapper sees no `layout`, see below), so the block names that list and
// marks its own root for the runtime fallback. List, masonry and carousel draw none.
if ( 'grid' === $layout ) {
	$sgs_pg_sep_css = sgs_separators_css(
		$attributes['separators'] ?? array(),
		array(
			'list'   => $root_sel . ' > .sgs-post-grid__inner',
			'layout' => 'flow',
			'gap'    => is_array( $attributes['gap'] ?? null ) ? $attributes['gap'] : array(),
		),
		sgs_separators_caps( 'sgs/post-grid' )
	);
	if ( '' !== $sgs_pg_sep_css ) {
		$responsive_css                    .= $sgs_pg_sep_css;
		$sgs_pg_sep_root                    = sgs_separators_root_attrs( '> .sgs-post-grid__inner' );
		$post_grid_classes[]                = $sgs_pg_sep_root['class'];
		$extra_attrs['data-sgs-sep-list']   = '> .sgs-post-grid__inner';
	}
}

// The carousel's arrows and pause button (the button kit, prefix `arrow`) and dots (the carousel dots kit, prefix `dot`), printed
// by the one shared emitter (includes/helpers-carousel-dots.php): rules only for a look setting that is set, so a carousel with
// none set prints what it always did.
if ( 'carousel' === $layout ) {
	$responsive_css .= sgs_carousel_controls_css(
		$attributes,
		$root_sel,
		array(
			'arrows' => array( '.sgs-post-grid__carousel-prev', '.sgs-post-grid__carousel-next', '.sgs-post-grid__pause' ),
			'dots'   => '.sgs-post-grid__carousel-dots',
			'dot'    => '.sgs-post-grid__dot',
			'active' => '.sgs-post-grid__dot--active',
		)
	);
	$responsive_css .= sgs_carousel_arrows_header_css( $attributes, $root_sel );
}

// Every value reaching $responsive_css is pre-sanitised (sgs_css_length_value() /
// sgs_css_keyword_sanitise() / wp_style_engine_get_styles), so no un-sanitised value
// survives to here.
if ( $responsive_css ) {
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_strip_all_tags() applied below; $responsive_css built from pre-sanitised values only.
	printf( '<style id="%s">%s</style>', esc_attr( $uid ), wp_strip_all_tags( $responsive_css ) );
}
