<?php
/**
 * Server-side render for the SGS Brand Strip block.
 *
 * Two-container architecture (Ryan Mulligan pattern):
 * PHP outputs logos once inside a .sgs-brand-strip__set wrapper marked
 * data-sgs-marquee-set. The shared marquee runtime (src/shared/effects/fx-marquee.js,
 * run by the block's marquee motion effect) measures actual widths at runtime and
 * clones the set the minimum number of times needed for a seamless loop.
 *
 * NO-INLINE: this block emits zero inline style property declarations.
 * Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js
 * --check. Every WP-native styling support (color/spacing/
 * __experimentalBorder) declares `__experimentalSkipSerialization` in
 * block.json, and every value is emitted scoped into the block's OWN
 * `.{uid}` <style> tag via the stable core API `wp_style_engine_get_styles()`
 * (exactly how WP core outputs `layout` support).
 *
 * BOX-GROUP (contract §B): padding/margin/border-radius are WP-native
 * `style.spacing.*` / `style.border.radius` objects (already object-shaped) —
 * emitted scoped, not inline. Tablet/Mobile tiers are SGS custom object attrs
 * (paddingTablet/paddingMobile/marginTablet/marginMobile/borderRadiusTablet/
 * borderRadiusMobile). Border width/style/colour are WP-native `style.border`
 * values (this block declares full __experimentalBorder support, unlike
 * sgs/quote's bespoke scalar attrs) — passed wholesale to the style engine,
 * base only (no tiers, matches the DONE checklist's border-radius-only tier
 * requirement).
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner block content.
 * @var \WP_Block $block      Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

// [D-tier-object-render-fix 2026-09-06]
// Group 1 folded padding/margin into owned tier-object attrs
// {desktop,tablet,mobile}, but this block's own scoped CSS below still
// reads the pre-migration flat shape (a plain box for the base value,
// plus four separate flat attrs for the tablet/mobile overrides --
// block.json no longer declares any of those four). Normalise once,
// into fresh locals only -- every literal reference below has been
// redirected to these instead of writing back into $attributes.
// Fixed 2026-09-06: sgs_responsive_normalise_object() lives in
// helpers-responsive.php, which this file's own render-helpers.php
// require below WOULD load -- but too late, since these two calls run
// before that require executes. A block whose render.php is the first
// SGS block PHP to run in a request (nav-menu in the site header, on
// every page) fatals with "Call to undefined function" before any
// other block's render.php has had a chance to load it. Requiring the
// defining file directly, here, removes the load-order dependency.
require_once dirname( __DIR__, 3 ) . '/includes/helpers-responsive.php';
$sgs_tor_padding_tiers   = sgs_responsive_normalise_object( $attributes['padding'] ?? null, true );
$sgs_tor_margin_tiers    = sgs_responsive_normalise_object( $attributes['margin'] ?? null, true );
$sgs_tor_padding_desktop = is_array( $sgs_tor_padding_tiers['desktop'] ) ? $sgs_tor_padding_tiers['desktop'] : array();
$sgs_tor_margin_desktop  = is_array( $sgs_tor_margin_tiers['desktop'] ) ? $sgs_tor_margin_tiers['desktop'] : array();


require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-motion-effect.php';
require_once __DIR__ . '/product-brands-source.php';
require_once __DIR__ . '/brand-display-render.php';
require_once __DIR__ . '/logo-media.php';
require_once __DIR__ . '/logo-even-size.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-logo-media.php';

// ---------------------------------------------------------------------------
// 1. Security sanitiser (contract §D) — CSS-length sanitiser for box/side
// values (mirrors sgs/label + sgs/quote + sgs/media).
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// 2. Extract attributes with defaults.
// ---------------------------------------------------------------------------

$logos = $attributes['logos'] ?? array();
// Source: 'manual' (default, unchanged) or 'product-brands' — replaces the
// hand-typed repeater with a live WooCommerce `product_brand` taxonomy
// query. Empty array (WooCommerce off / taxonomy missing / no terms) simply
// renders the existing empty state further down — no fatal, no assumption.
$brand_source = isset( $attributes['source'] ) ? sanitize_key( $attributes['source'] ) : 'manual';
if ( 'product-brands' === $brand_source ) {
	$logos = sgs_brand_strip_get_product_brand_logos( $attributes );
}
$brand_display = sgs_brand_strip_resolve_display( $attributes );
// A marquee effect layer on the root makes the strip one marquee row; without it the strip wraps.
$is_marquee           = sgs_motion_root_has_effect( $attributes, 'marquee' );
$image_effect         = $attributes['imageEffect'] ?? 'none';
$max_height           = $attributes['maxHeight'] ?? 180;
$columns_tiers        = sgs_responsive_normalise_object( $attributes['columns'] ?? null );
$columns_desktop      = isset( $columns_tiers['desktop'] ) ? max( 1, absint( $columns_tiers['desktop'] ) ) : 8;
$columns_tablet       = isset( $columns_tiers['tablet'] ) ? max( 1, absint( $columns_tiers['tablet'] ) ) : 4;
$columns_mobile       = isset( $columns_tiers['mobile'] ) ? max( 1, absint( $columns_tiers['mobile'] ) ) : 2;
$show_names           = ! empty( $attributes['showNames'] );
$name_colour          = $attributes['nameColour'] ?? '';
$name_colour_gradient = $attributes['nameColourGradient'] ?? '';
// logoGap and tilePadding are a spacing preset slug ("50") or a custom length ("12px"),
// validated by sgs_css_length_value(); empty or unsafe falls back to the default.
$logo_gap     = sgs_css_length_value( $attributes['logoGap'] ?? '' );
$logo_gap     = '' !== $logo_gap ? $logo_gap : '10px';
$tile_padding = sgs_css_length_value( $attributes['tilePadding'] ?? '' );
$tile_padding = '' !== $tile_padding ? $tile_padding : '0px';
// The tile's shape (circle, none or square) is the `logo` slot's Shape setting, per device; desktop's is the root class.
$tile_shapes = sgs_brand_strip_tile_shapes( $attributes );
$tile_shape  = $tile_shapes['desktop'] ?? 'square';
// Fit (`logoFit`, an item may set its own) is the slot's, printed by the media renderer with each logo.
$tile_bg_colour = $attributes['tileBackgroundColour'] ?? '';
// Raw CSS box-shadow VALUE (or theme shadow-preset slug) from the shared
// ShadowControl builder. A legacy string such as "small"/"medium" (neither a
// raw shadow nor a real theme.json shadow preset slug — those are
// sm/md/lg/glow) falls through sgs_shadow_value() to an unresolvable
// `var(--wp--preset--shadow--small)`, which the browser simply ignores
// (initial box-shadow: none) — graceful degrade, no crash, no deprecation
// needed (D270 no-deprecations policy).
// Shape+colour composed for BOTH states via sgs_shadow_decls() (Wave A1
// ShadowControl redesign) — reads tileShadow/tileShadowColour/tileShadowHover/
// tileShadowColourHover directly from $attributes; tileShadowHover added
// 2026-09-07 so hover can lift/grow/soften, not just recolour (Bean's
// full-symmetry ruling).
$tile_shadow_decls   = sgs_shadow_decls(
	$attributes,
	array(
		'base'         => 'tileShadow',
		'colour'       => 'tileShadowColour',
		'hover'        => 'tileShadowHover',
		'hover_colour' => 'tileShadowColourHover',
	),
	$block->name ?? ''
);
$hover_bg_colour     = $attributes['itemBackgroundColourHover'] ?? '';
// Root-element colour + gradient + hover -- paints the block's OWN
// root `<div>` (see $root_sel below), distinct from tileBackgroundColour (the
// 'tile' element) and the item*Hover attrs above (the 'item' element, the
// nested hover surface). D636 sibling-attribute shape: gradient wins over the
// flat colour when set+valid (sgs_background_paint_decl() / sgs_resolve_text_colour_or_gradient()).
$root_bg_colour            = $attributes['backgroundColour'] ?? '';
$root_bg_colour_gradient   = $attributes['backgroundColourGradient'] ?? '';
$root_bg_hover_colour      = $attributes['backgroundColourHover'] ?? '';
$root_bg_hover_gradient    = $attributes['backgroundColourHoverGradient'] ?? '';
$root_text_colour          = $attributes['textColour'] ?? '';
$root_text_colour_gradient = $attributes['textColourGradient'] ?? '';
$root_text_hover_colour    = $attributes['textColourHover'] ?? '';
$root_text_hover_gradient  = $attributes['textColourHoverGradient'] ?? '';
// Sanitise values.
$allowed_img_effects = array( 'none', 'sepia' );
$safe_image_effect   = in_array( $image_effect, $allowed_img_effects, true ) ? $image_effect : 'none';
// tileShadow sanitisation happens at emission time via sgs_shadow_value()
// (helpers-tokens.php) — it either passes a raw CSS shadow through (normalising
// any embedded functional colour to hex) or resolves a theme shadow-preset slug
// to `var(--wp--preset--shadow--{slug})`; there is no fixed enum to validate
// against any more (see ShadowControl.js).

// ---------------------------------------------------------------------------
// 3. WP-native style groups (skip-serialised in block.json → NOT auto-inlined
// by get_block_wrapper_attributes()). Padding/margin base are already
// object-shaped ({top,right,bottom,left}); border is passed wholesale (this
// block has full native width/style/color/radius support, unlike sgs/quote's
// bespoke scalar borderWidth attr).
// ---------------------------------------------------------------------------

$native_bg      = isset( $attributes['style']['color']['background'] ) ? (string) $attributes['style']['color']['background'] : '';
$preset_bg_slug = isset( $attributes['backgroundColor'] ) ? sanitize_html_class( $attributes['backgroundColor'] ) : '';

$base_padding_obj = array();
if ( ! empty( $sgs_tor_padding_desktop ) ) {
	foreach ( $sgs_tor_padding_desktop as $padding_side => $padding_value ) {
		if ( is_string( $padding_value ) && '' !== $padding_value ) {
			$base_padding_obj[ $padding_side ] = $padding_value;
		}
	}
}
$base_margin_obj = array();
if ( ! empty( $sgs_tor_margin_desktop ) ) {
	foreach ( $sgs_tor_margin_desktop as $margin_side => $margin_value ) {
		if ( is_string( $margin_value ) && '' !== $margin_value ) {
			$base_margin_obj[ $margin_side ] = $margin_value;
		}
	}
}

$padding_tablet_obj = is_array( $sgs_tor_padding_tiers['tablet'] ?? null ) ? $sgs_tor_padding_tiers['tablet'] : array();
$padding_mobile_obj = is_array( $sgs_tor_padding_tiers['mobile'] ?? null ) ? $sgs_tor_padding_tiers['mobile'] : array();
$margin_tablet_obj  = is_array( $sgs_tor_margin_tiers['tablet'] ?? null ) ? $sgs_tor_margin_tiers['tablet'] : array();
$margin_mobile_obj  = is_array( $sgs_tor_margin_tiers['mobile'] ?? null ) ? $sgs_tor_margin_tiers['mobile'] : array();

// ---------------------------------------------------------------------------
// 4. Build wrapper classes. `has-background`/`has-{slug}-background-color`
// re-added manually (skip-serialisation suppresses WP's automatic class
// addition too, not just the inline style — matches sgs/label + sgs/quote).
// ---------------------------------------------------------------------------

$has_background = ( '' !== $native_bg || '' !== $preset_bg_slug );

$classes   = array( 'sgs-brand-strip' );
$classes[] = 'sgs-brand-strip--tile-' . esc_attr( $tile_shape );
if ( 'text' === $brand_display ) {
	// Text-only strip sizes by its text, not the logo tile (style.css).
	$classes[] = 'sgs-brand-strip--text';
}
// Row layout: every brand in a text-style slot, logos capped rather than tiled.
$logo_layout_row = 'row' === ( $attributes['logoLayout'] ?? 'tiles' );
$sgs_bs_item_cap = sgs_brand_strip_item_cap( $attributes );
if ( $logo_layout_row ) {
	$classes[] = 'sgs-brand-strip--layout-row';
}
// Text tiles: each name is drawn as a tile with the tile settings a logo tile takes (style.css). The row layout sizes
// every brand by its content, so it has no tile to draw.
if ( ! empty( $attributes['brandTextTile'] ) && ! $logo_layout_row && 'logos' !== $brand_display ) {
	$classes[] = 'sgs-brand-strip--text-tile';
}
if ( 'none' !== $safe_image_effect ) {
	$classes[] = 'sgs-brand-strip--effect-' . esc_attr( $safe_image_effect );
}
if ( $has_background ) {
	$classes[] = 'has-background';
	if ( '' !== $preset_bg_slug ) {
		$classes[] = 'has-' . $preset_bg_slug . '-background-color';
	}
}

// ---------------------------------------------------------------------------
// 5. Build CSS custom properties (VALUES, not property declarations — allowed
// inline per contract §A). Unchanged from the pre-migration behaviour.
// ---------------------------------------------------------------------------

$css_vars = array_merge(
	array(
		'--sgs-logo-max-height:' . absint( $max_height ) . 'px',
		// Columns-per-device: tile width = strip-width / columns (container-query
		// driven in style.css), capped at the maxHeight-derived size so tiles grow
		// with the strip up to a sensible limit then stop (no giant pixelated logos).
		'--sgs-columns-desktop:' . $columns_desktop,
		'--sgs-columns-tablet:' . $columns_tablet,
		'--sgs-columns-mobile:' . $columns_mobile,
		'--sgs-tile-padding:' . $tile_padding,
	)
);
if ( $logo_layout_row ) {
	$logo_max_width = absint( $attributes['logoMaxWidth'] ?? 0 );
	if ( $logo_max_width > 0 ) {
		$css_vars[] = '--sgs-logo-max-width:' . $logo_max_width . 'px';
	}
	$logo_opacity = isset( $attributes['logoOpacity'] ) && is_numeric( $attributes['logoOpacity'] ) ? max( 0, min( 100, (float) $attributes['logoOpacity'] ) ) : 100;
	if ( $logo_opacity < 100 ) {
		$css_vars[] = '--sgs-logo-opacity:' . rtrim( rtrim( number_format( $logo_opacity / 100, 3, '.', '' ), '0' ), '.' );
	}
}
if ( $hover_bg_colour ) {
	$css_vars[] = '--sgs-tile-hover-bg:' . sgs_colour_value( $hover_bg_colour );
}
// Resting tile background (client tileBackgroundColour control) feeds the
// --sgs-tile-bg hook already consumed by style.css .sgs-brand-strip__item.
// Gradient sibling (2026-09-04): no stable selector of its own to hang a
// direct rule on (--sgs-tile-bg is reused inside the hover fallback chain
// too), so sgs_custom_property_gradient_decls() adds a sibling
// --sgs-tile-bg-gradient var instead; style.css's existing
// background-color:var(--sgs-tile-bg,...) rule gains ONE new sibling line,
// background-image:var(--sgs-tile-bg-gradient,none) — unset composites to
// nothing, so every existing flat-colour instance is byte-identical.
$css_vars = array_merge(
	$css_vars,
	sgs_custom_property_gradient_decls(
		'sgs-tile-bg',
		(string) $tile_bg_colour,
		(string) ( $attributes['tileBackgroundColourGradient'] ?? '' )
	)
);
// Emit ALWAYS so an explicit 0 is honoured and overrides the stylesheet's
// `.sgs-brand-strip { --sgs-logo-gap }` default (a strip with adjacent,
// border-separated tiles needs gap:0). This is the only gap value: the track,
// the set, the tile-size sum, the root max-width and the separators read it.
$css_vars[] = '--sgs-logo-gap:' . $logo_gap;

// ---------------------------------------------------------------------------
// 6. Scoped CSS assembly. uid is a CLASS (this block declares `anchor: true`,
// so an `id` may be present on the wrapper attrs — the scoped selector must
// never collide with it, contract §B3).
// ---------------------------------------------------------------------------

// The text tile setting stays out of the scope hash while off, so a strip that leaves it off keeps the class suffix it had
// before it existed.
$hash_attrs = $attributes;
if ( empty( $hash_attrs['brandTextTile'] ) ) {
	unset( $hash_attrs['brandTextTile'] );
}
$uid      = 'sgs-brandstrip-' . substr( md5( wp_json_encode( $hash_attrs ) ), 0, 8 );
$root_sel = '.' . $uid . '.wp-block-sgs-brand-strip';

// --- Tile border: width, style, colour, gradient ring, hover colour and radius at three devices, through the shared
// assembler. A plain text brand is no tile unless the text tile setting is on, so outside a row the border selector skips
// those items. A row layout draws no frame by default (style.css switches it off), but a tile border someone set paints
// on every item of the row, as in the other layouts, and its corners stay square (the row has no tile shape). The width
// also sizes the tile, so --sgs-tile-border-thickness prints either way. ---
// Outside a row the selector holds two classes (the scope class and the item), one fewer than the stylesheet's tile shape
// rules, so a circle or none shape still outranks the border settings. In a row it holds three, which outranks the
// stylesheet's row rule that switches the frame off.
$tile_scope      = '.' . $uid . ':where(.wp-block-sgs-brand-strip)';
$tile_border_sel = $logo_layout_row
	? $root_sel . ' .sgs-brand-strip__item'
	: ( in_array( 'sgs-brand-strip--text-tile', $classes, true ) ? "{$tile_scope} .sgs-brand-strip__item" : "{$tile_scope} .sgs-brand-strip__item:where(:not(.sgs-brand-strip__item--text))" );
$tile_border     = sgs_border_element_decls(
	sgs_brand_strip_tile_border_attrs( $attributes ),
	'tile',
	$tile_border_sel,
	array(
		'colour' => array(
			'base'           => 'tileBorderColour',
			'hover'          => 'tileBorderColourHover',
			'gradient'       => 'tileBorderColourGradient',
			'hover_gradient' => 'tileBorderColourHoverGradient',
		),
		'radius' => 'tileRadius',
		'facts'  => true,
	)
);
// NB: named "thickness" NOT "border-width" — an inline value containing the
// substring "border-width" is matched by WP core's border-support selector
// `html :where([style*="border-width"]){border-style:solid}`, which then
// paints a phantom 3px currentColor border on this root (D-2026-07-17).
$css_vars[] = '--sgs-tile-border-thickness:' . ( '' !== $tile_border['facts']['edge'] ? $tile_border['facts']['edge'] : '0px' );

$scoped_css = array();

// Per-instance CSS custom-property VALUES → a scoped `.uid{…}` rule in the
// block's own <style> (consolidated to the stylesheet by the SGS CSS registry),
// NOT an inline `style="--var:…"` attribute on the root. Matches the
// fully-migrated blocks (quote, D294 — "everything lives in the scoped <style>")
// and Spec 32's intent that nothing renders inline except the sgsCustomCss
// residual. Declared first so the values are present for the base style.css
// rules that consume them via var(). Values are already sanitised at source
// (absint / esc_attr / sgs_colour_value); the scoped channel (wp_strip_all_tags)
// is NOT subject to safecss_filter_attr, so functional colours survive here.
if ( ! empty( $css_vars ) ) {
	$scoped_css[] = $root_sel . '{' . implode( ';', $css_vars ) . '}';
}

// Tile size cap per device (`maxHeightTablet`, `maxHeightMobile`, px): the same custom property inside the tablet and
// mobile media queries, which the tile cap and the logo box both read. An unset device keeps the one above it, so a
// strip that sets neither prints nothing extra.
$sgs_bs_cap_tiers = array();
foreach ( array( 'tablet' => 'maxHeightTablet', 'mobile' => 'maxHeightMobile' ) as $sgs_bs_cap_tier => $sgs_bs_cap_attr ) {
	if ( isset( $attributes[ $sgs_bs_cap_attr ] ) && is_numeric( $attributes[ $sgs_bs_cap_attr ] ) && (int) $attributes[ $sgs_bs_cap_attr ] > 0 ) {
		$sgs_bs_cap_tiers[ $sgs_bs_cap_tier ] = absint( $attributes[ $sgs_bs_cap_attr ] );
	}
}
if ( $sgs_bs_cap_tiers ) {
	$scoped_css[] = sgs_emit_responsive_css(
		$root_sel,
		array(
			array(
				'value'        => $sgs_bs_cap_tiers,
				'css'          => '--sgs-logo-max-height',
				'unit_default' => 'px',
			),
		)
	);
}

// The tile's border rules print before the tile shape's, so a circle or none shape on a device (same specificity, later
// wins) overrides the corner radius and colour the border settings give.
if ( '' !== $tile_border_sel ) {
	// The corner pattern the assembler prints a radius with; a row keeps square items, so it drops them.
	$tile_radius_pattern = '/^border(?:-(?:top|bottom)-(?:left|right))?-radius:/';
	$tile_border_print   = array();
	foreach ( array( 'base', 'tablet', 'mobile' ) as $tile_border_key ) {
		$tile_border_print[ $tile_border_key ] = $logo_layout_row
			? array_values( array_filter( $tile_border[ $tile_border_key ], static fn( $decl ) => 1 !== preg_match( $tile_radius_pattern, $decl ) ) )
			: $tile_border[ $tile_border_key ];
	}
	if ( $tile_border_print['base'] ) {
		$scoped_css[] = "{$tile_border_sel}{" . implode( ';', $tile_border_print['base'] ) . ';}';
	}
	$scoped_css = array_merge( $scoped_css, $tile_border['rules'] );
	foreach ( array( 'tablet', 'mobile' ) as $tile_border_device ) {
		if ( $tile_border_print[ $tile_border_device ] ) {
			$scoped_css[] = sgs_emit_tier_decls( $tile_border_sel, array( $tile_border_device => $tile_border_print[ $tile_border_device ] ) );
		}
	}
	if ( $tile_border['hover'] ) {
		$scoped_css[] = sgs_hover_state_rules( $tile_border_sel, implode( ';', $tile_border['hover'] ), ':focus-within' );
	}
}
// The tile shape on the tablet and mobile devices where it differs from desktop.
$tile_radius_decls = static fn( array $decls ): array => array_values( array_filter( $decls, static fn( $decl ) => 1 === preg_match( '/^border(?:-(?:top|bottom)-(?:left|right))?-radius:/', $decl ) ) );
$scoped_css[]      = sgs_brand_strip_tile_shape_css(
	$tile_shapes,
	$root_sel,
	array(
		'desktop' => $tile_radius_decls( $tile_border['base'] ),
		'tablet'  => $tile_radius_decls( $tile_border['tablet'] ),
		'mobile'  => $tile_radius_decls( $tile_border['mobile'] ),
	)
);

// --- Base spacing (padding/margin) + native border (width/style/colour/
// radius) + native background colour — all skip-serialised WP supports,
// emitted scoped via the stable core style engine. ---

$base_style_engine_args = array();

$base_spacing = array();
if ( ! empty( $base_padding_obj ) ) {
	$base_spacing['padding'] = $base_padding_obj;
}
if ( ! empty( $base_margin_obj ) ) {
	$base_spacing['margin'] = $base_margin_obj;
}
if ( ! empty( $base_spacing ) ) {
	$base_style_engine_args['spacing'] = $base_spacing;
}

if ( '' !== $native_bg ) {
	$base_style_engine_args['color'] = array( 'background' => $native_bg );
}

if ( ! empty( $base_style_engine_args ) ) {
	$base_scoped_styles = wp_style_engine_get_styles(
		$base_style_engine_args,
		array( 'selector' => $root_sel )
	);
	if ( ! empty( $base_scoped_styles['css'] ) ) {
		$scoped_css[] = $base_scoped_styles['css'];
	}
}

// --- Root background + text colour (client-controlled, SgsColourPanel
// 'rootBackground'/'rootText' rows). Background: gradient (via
// background-image) wins over the flat colour when set+valid
// (sgs_background_paint_decl()). Text: resolved through the same
// gradient-wins-flat rule then painted via sgs_text_colour_decl() -- a
// gradient text value uses background-clip:text, needing the accompanying
// @supports fallback rule for browsers without clip-text support. Mirrors
// sgs/heading's root typography + hover block exactly. ---
$root_decls   = array();
$root_bg_decl = sgs_background_paint_decl( $root_bg_colour, $root_bg_colour_gradient );
if ( '' !== $root_bg_decl ) {
	$root_decls[] = $root_bg_decl;
}
$root_text_effective = sgs_resolve_text_colour_or_gradient( $root_text_colour, $root_text_colour_gradient );
$root_text_decl      = sgs_text_colour_decl( $root_text_effective );
if ( '' !== $root_text_decl ) {
	$root_decls[] = $root_text_decl;
}
if ( $root_decls ) {
	$scoped_css[] = "{$root_sel}{" . implode( ';', $root_decls ) . ';}';
}
$root_text_fallback_rule = sgs_text_colour_gradient_fallback_rule( $root_sel, $root_text_effective );
if ( '' !== $root_text_fallback_rule ) {
	$scoped_css[] = $root_text_fallback_rule;
}

$root_hover_decls   = array();
$root_bg_hover_decl = sgs_background_paint_decl( $root_bg_hover_colour, $root_bg_hover_gradient );
if ( '' !== $root_bg_hover_decl ) {
	$root_hover_decls[] = $root_bg_hover_decl;
}
$root_text_hover_effective = sgs_resolve_text_colour_or_gradient( $root_text_hover_colour, $root_text_hover_gradient );
$root_text_hover_decl      = sgs_text_colour_decl( $root_text_hover_effective );
// A flat hover colour belongs to the tile under the pointer: the strip is a row of independent tiles, so a
// root-level `color` would recolour every tile at once. A gradient (text clip) keeps the root scope.
$tile_text_hover_decl = '';
if ( '' !== $root_text_hover_decl ) {
	if ( false === strpos( $root_text_hover_decl, 'background-clip' ) ) {
		$tile_text_hover_decl = $root_text_hover_decl;
	} else {
		$root_hover_decls[] = $root_text_hover_decl;
	}
}
/*
 * `nameColourHover` is NOT part of the root bucket (fixed 2026-09-05).
 *
 * It used to push a bare `color:` into $root_hover_decls, which is imploded
 * into ONE rule against $root_sel. Two failures, neither of which errored:
 *   1. `$root_text_hover_decl` above is ALSO a `color:` declaration in that
 *      same bucket — two `color:` in one rule block means only the last
 *      survives, so setting both textColourHover and nameColourHover could
 *      never produce two colours.
 *   2. `.sgs-brand-strip__name` sets its OWN explicit resting colour (see
 *      $name_sel below), and an explicit declaration on the element always
 *      beats one inherited from a hovered ancestor — so the root-level hover
 *      never reached the name at all.
 * Emitted below as an ancestor-hover rule on the name's own selector instead,
 * the same shape sgs/testimonial uses for its per-element hover colours.
 */
if ( '' !== $tile_text_hover_decl ) {
	$scoped_css[] = sgs_hover_state_rules( "{$root_sel} .sgs-brand-strip__item", $tile_text_hover_decl, ':focus-within' );
}
if ( $root_hover_decls ) {
	$scoped_css[] = sgs_hover_state_rules( $root_sel, implode( ';', $root_hover_decls ), ':focus-within' );
	// Focus fallback selector matches the guarded-hover-rule shape so the
	// `@supports not (background-clip:text)` fallback still targets both states.
	$root_hover_sel                = "{$root_sel}:hover,{$root_sel}:has(:focus-visible)";
	$root_text_hover_fallback_rule = sgs_text_colour_gradient_fallback_rule( $root_hover_sel, $root_text_hover_effective );
	if ( '' !== $root_text_hover_fallback_rule ) {
		$scoped_css[] = $root_text_hover_fallback_rule;
	}
}

// --- Tile shadow (ShadowControl builder, via sgs_shadow_decls()). Accepts either a
// raw CSS box-shadow string (the builder's normal output — colour normalised to
// hex so it survives `safecss_filter_attr()`-style stripping even though this
// channel isn't subject to it) or a bare theme shadow-preset slug picked from the
// preset row (sm/md/lg/glow), resolved to `var(--wp--preset--shadow--{slug})`.
// Scoped, real `box-shadow` PROPERTY declaration — never inline (Spec 32).
// Hover SHAPE (tileShadowHover) composes with hover colour (falling back to the
// resting shape/colour when either is unset) — see sgs_shadow_decls() docblock. ---
if ( $tile_shadow_decls['normal'] ) {
	$scoped_css[] = "{$root_sel} .sgs-brand-strip__item{" . implode( ';', $tile_shadow_decls['normal'] ) . ';}';
}
if ( $tile_shadow_decls['hover'] ) {
	$scoped_css[] = sgs_hover_state_rules( "{$root_sel} .sgs-brand-strip__item", implode( ';', $tile_shadow_decls['hover'] ), ':focus-within' );
}

// --- Logo-name caption typography (shared TypographyControls contract,
// prefix 'name') -- replaces the pre-existing fixed 0.8125rem style.css
// default with a client-facing, per-tier control (base/tablet/mobile size,
// weight). Emitted only when the caption is shown (an element that never
// renders should not carry emitted CSS). ---
if ( $show_names && function_exists( 'sgs_typography_css_rule' ) ) {
	$name_typography_css = sgs_typography_css_rule( $attributes, 'name', "{$root_sel} .sgs-brand-strip__name", '', false, false, sgs_object_attr_keys( $block ) );
	if ( '' !== $name_typography_css ) {
		$scoped_css[] = $name_typography_css;
	}
	// D636 text-colour gradient sibling — the gradient wins over the flat
	// colour when set+valid (sgs_resolve_text_colour_or_gradient()), painted
	// via sgs_text_colour_decl() (color:X for flat, background-clip:text for
	// a gradient) with the mandatory @supports fallback rule for browsers
	// without clip-text support. The caption paints no background of its own
	// (style.css .sgs-brand-strip__name), so background-clip:text is safe here.
	$name_text_effective = sgs_resolve_text_colour_or_gradient( $name_colour, $name_colour_gradient );
	$name_text_decl      = sgs_text_colour_decl( $name_text_effective );
	if ( '' !== $name_text_decl ) {
		$name_sel     = "{$root_sel} .sgs-brand-strip__name";
		$scoped_css[] = "{$name_sel}{" . $name_text_decl . ';}';
		// Ancestor-hover twin for nameColourHover — see the note at the root
		// hover bucket above for why it cannot live there. `:has(:focus-visible)`
		// matches the root bucket's own keyboard-equivalent state.
		if ( '' !== ( $attributes['nameColourHover'] ?? '' ) ) {
			$scoped_css[] = "{$root_sel}:hover .sgs-brand-strip__name,"
				. "{$root_sel}:has(:focus-visible) .sgs-brand-strip__name"
				. '{color:' . sgs_colour_value( $attributes['nameColourHover'] ) . ';}';
		}
		$name_text_fallback_rule = sgs_text_colour_gradient_fallback_rule( $name_sel, $name_text_effective );
		if ( '' !== $name_text_fallback_rule ) {
			$scoped_css[] = $name_text_fallback_rule;
		}
	}
}

// --- Brand-text fallback typography/colour (Display: Text only / Logo, else
// text) — emitted only when the element can render (mirrors the caption
// block's own "never emit CSS for an element that never renders" rule).
// Helper lives in brand-display-render.php (see its own header for why). ---
// The row layout also reads the slot's width floor and divider from here.
if ( 'logos' !== $brand_display || $logo_layout_row ) {
	$scoped_css = array_merge( $scoped_css, sgs_brand_strip_text_style_css( $attributes, $root_sel ) );
}

// Border (width, style, colour, gradient ring, radius at three tiers) through
// the shared assembler.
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
// The base border rule comes before the tier rules so a tablet or mobile
// radius (same specificity) wins inside its media query.
if ( $border['base'] ) {
	$scoped_css[] = "{$root_sel}{" . implode( ';', $border['base'] ) . ';}';
}
if ( $border['hover'] ) {
	$scoped_css[] = sgs_hover_state_rules( $root_sel, implode( ';', $border['hover'] ), ':focus-within' );
}

// --- Responsive padding/margin tiers — box objects, hand-built shorthand,
// scoped @media on the SAME selector (contract §B2: tablet max-width:1023.98px,
// mobile max-width:767.98px). ---
$padding_tab_val = sgs_box_object_longhands( $padding_tablet_obj, 'padding' );
$padding_mob_val = sgs_box_object_longhands( $padding_mobile_obj, 'padding' );
$margin_tab_val  = sgs_box_object_longhands( $margin_tablet_obj, 'margin' );
$margin_mob_val  = sgs_box_object_longhands( $margin_mobile_obj, 'margin' );

$tablet_decls = array();
if ( null !== $padding_tab_val ) {
	$tablet_decls[] = "{$padding_tab_val}";
}
if ( null !== $margin_tab_val ) {
	$tablet_decls[] = "{$margin_tab_val}";
}
$tablet_decls = array_merge( $tablet_decls, $border['tablet'] );
if ( $tablet_decls ) {
	$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( 'tablet' => $tablet_decls ) );
}

$mobile_decls = array();
if ( null !== $padding_mob_val ) {
	$mobile_decls[] = "{$padding_mob_val}";
}
if ( null !== $margin_mob_val ) {
	$mobile_decls[] = "{$margin_mob_val}";
}
$mobile_decls = array_merge( $mobile_decls, $border['mobile'] );
if ( $mobile_decls ) {
	$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( 'mobile' => $mobile_decls ) );
}

// ---------------------------------------------------------------------------
// 7. Build the root element's classes + attributes. NO 'style' key at all — the
// per-instance custom-property VALUES are emitted as a scoped `.uid{…}` rule in
// the block's <style> above (consolidated to the stylesheet), and every native
// support (color/spacing/border) skip-serialises (block.json), so the root
// carries ZERO inline style attribute (Spec 32 intent: nothing inline).
// ---------------------------------------------------------------------------

// Lines between the brands: the shared Separators setting. A static strip wraps, so it
// takes the flow path (the root carries the marker the runtime fallback looks for). A
// marquee strip is one row of cloned sets, so its items draw the line, one after every
// item: the clones copy the lines, and the seam between two sets stays continuous.
$sgs_bs_sep_raw    = $attributes['separators'] ?? array();
$sgs_bs_sep_axes   = $is_marquee ? array( 'column' ) : array( 'row', 'column' );
// What the block offers comes from block.json. A marquee strip is one row, so it narrows the axes, and it
// draws its trailing edge itself (edges 'end', set below), so it overrides the declared `edges: false`.
$sgs_bs_sep_declared = sgs_separators_caps( 'sgs/brand-strip' );
$sgs_bs_sep_caps     = array_merge(
	$sgs_bs_sep_declared,
	array(
		'axes'  => array_values( array_intersect( $sgs_bs_sep_declared['axes'], $sgs_bs_sep_axes ) ),
		'edges' => $is_marquee,
	)
);
$sgs_bs_sep_active = sgs_separators_active( sgs_separators_normalise( $sgs_bs_sep_raw, $sgs_bs_sep_caps ) );
$sgs_bs_sep_flow   = $sgs_bs_sep_active && ! $is_marquee;
if ( $sgs_bs_sep_active && $is_marquee ) {
	$scoped_css[] = sgs_separators_css(
		array_merge( (array) $sgs_bs_sep_raw, array( 'edges' => 'end' ) ),
		array(
			'list'      => $root_sel . ' .sgs-brand-strip__set',
			'layout'    => 'line',
			'item'      => $root_sel . ' .sgs-brand-strip__set > *',
			'direction' => 'row',
			'gap_expr'  => array( 'column' => 'var(--sgs-logo-gap)' ),
		),
		$sgs_bs_sep_caps
	);
} elseif ( $sgs_bs_sep_flow ) {
	$scoped_css[] = sgs_separators_css(
		$sgs_bs_sep_raw,
		array(
			'list'   => $root_sel . ' .sgs-brand-strip__set',
			'layout' => 'flow',
		),
		$sgs_bs_sep_caps
	);
}

$wrapper_attributes = get_block_wrapper_attributes(
	array_merge(
		array(
			'class' => implode( ' ', array_merge( $classes, array( $uid ), $sgs_bs_sep_flow ? array( sgs_separators_marker_class() ) : array() ) ),
		),
		$sgs_bs_sep_flow ? array( 'data-sgs-sep-list' => '.sgs-brand-strip__set' ) : array()
	)
);

/*
 * Build logo items HTML (single set — JS handles cloning at runtime).
 * Each logo entry is `{ source, alt, decorative, fit, focal, name, linkUrl, ... }`; its picture prints through the shared
 * media renderer (logo-media.php).
 */
$logos_html  = '';
$sgs_bs_slot = sgs_media_item_slot_for( $block, 'logo' );
// Even visual size (row layout, off by default): each logo's px width from its box area (logo-even-size.php). The widest one
// is the image's `sizes` cap, so the browser picks a file big enough for the largest logo rather than the Max height.
$sgs_bs_even = array(
	'css' => '',
	'cap' => 0,
);
if ( $logo_layout_row && ! empty( $attributes['logoEvenSize'] ) && ! empty( $logos ) ) {
	$sgs_bs_even = sgs_brand_strip_even_size( (array) $logos, $attributes, $root_sel );
	if ( '' !== $sgs_bs_even['css'] ) {
		$scoped_css[] = $sgs_bs_even['css'];
	}
}
if ( ! empty( $logos ) ) {
	$logo_index       = 0;
	$sgs_bs_media_idx = 0;
	foreach ( $logos as $bs_index => $logo ) {
		// Each item's own settings (source, alt, fit, focal point) sit on the item, keyed by its stable `_key`
		// (src/utils/generateItemKey.js), never by array index or `:nth-child`.
		$bs_item_key = sgs_brand_strip_item_key( (array) $logo, $bs_index );
		$media       = sgs_brand_strip_item_file( (array) $logo );

		$logo_name = isset( $logo['name'] ) ? sanitize_text_field( (string) $logo['name'] ) : '';

		// Display: 'logos' (default, unchanged) skips an item with no image —
		// exactly the pre-existing behaviour. 'text' forces every item to the
		// text fallback; 'logo-else-text' uses the image when present and
		// falls back to the brand name otherwise (the Product-brands source
		// commonly has terms with no thumbnail set). Helper lives in
		// brand-display-render.php.
		$bs_text_mode = sgs_brand_strip_is_text_item( $brand_display, $media );

		if ( ! $bs_text_mode && ( null === $media || empty( $media['url'] ) ) ) {
			continue;
		}
		if ( $bs_text_mode && '' === $logo_name ) {
			// Nothing to show — no image and no name to fall back to.
			continue;
		}

		// Text-mode tiles never also show the separate "logo name" caption
		// (showNames) — the brand name IS the visible content already, so a
		// caption underneath would repeat it.
		$has_caption     = $show_names && '' !== $logo_name && ! $bs_text_mode;
		$logo_decorative = ! empty( $logo['decorative'] );

		if ( $bs_text_mode ) {
			$logo_html = '<span class="sgs-brand-strip__brand-text">' . esc_html( $logo_name ) . '</span>';
		} else {
			// A decorative logo (an editorial choice, WCAG 2.1 AA 1.1.1) or one named by an on-screen caption is hidden from
			// assistive technology, so the name is announced once.
			$logo_out  = sgs_brand_strip_render_logo( (array) $logo, $sgs_bs_media_idx, $attributes, $sgs_bs_slot, $uid, $logo_decorative || $has_caption, array( 'desktop' => $columns_desktop, 'tablet' => $columns_tablet, 'mobile' => $columns_mobile ), $sgs_bs_even['cap'] > 0 ? $sgs_bs_even['cap'] : $sgs_bs_item_cap );
			$logo_html = $logo_out['html'];
			if ( '' === $logo_html ) {
				// The renderer refused the file (for example a URL with no attachment and no size, FR-49-16): in
				// logo-else-text the brand name stands in, as it does for an item with no file at all.
				if ( 'logo-else-text' !== $brand_display || '' === $logo_name ) {
					continue;
				}
				$bs_text_mode = true;
				$has_caption  = false;
				$logo_html    = '<span class="sgs-brand-strip__brand-text">' . esc_html( $logo_name ) . '</span>';
			} else {
				$scoped_css[] = $logo_out['css'];
				++$sgs_bs_media_idx;
			}
		}

		$name_id = $has_caption ? $uid . '-name-' . $logo_index : '';
		// Text-mode tiles get an extra modifier class so style.css can lay
		// them out as an auto-width label instead of the fixed-size logo
		// square (see the `--text` rule in style.css).
		$bs_item_class = 'sgs-brand-strip__item' . ( $bs_text_mode ? ' sgs-brand-strip__item--text' : '' );

		// Shared SgsLinkControl object shape { url, opensInNewTab, rel } (Spec 35
		// Task 2) resolved via the shared sgs_link_attributes() render helper —
		// mirrors sgs/icon's own link handling rather than hand-rolling target/rel
		// again here. linkUrl/linkTarget/linkRel are the existing per-item storage
		// keys (unchanged), so no per-item data is stranded by the editor swap.
		$link_attrs_str = sgs_link_attributes(
			array(
				'url'           => $logo['linkUrl'] ?? '',
				'opensInNewTab' => isset( $logo['linkTarget'] ) && '_blank' === $logo['linkTarget'],
				'rel'           => $logo['linkRel'] ?? '',
				'source'        => $logo['linkUrlSource'] ?? '',
			)
		);
		if ( '' !== $link_attrs_str ) {
			if ( '' !== $name_id ) {
				$link_attrs_str .= ' aria-labelledby="' . esc_attr( $name_id ) . '"';
			}
			$logo_html = '<a' . $link_attrs_str . '>' . $logo_html . '</a>';
		}

		if ( $has_caption ) {
			$logos_html .= '<div class="sgs-brand-strip__tile">';
			$logos_html .= '<div class="' . esc_attr( $bs_item_class ) . '" data-logo-key="' . esc_attr( $bs_item_key ) . '">' . $logo_html . '</div>';
			$logos_html .= '<span id="' . esc_attr( $name_id ) . '" class="sgs-brand-strip__name">' . esc_html( $logo_name ) . '</span>';
			$logos_html .= '</div>';
		} else {
			$logos_html .= '<div class="' . esc_attr( $bs_item_class ) . '" data-logo-key="' . esc_attr( $bs_item_key ) . '">';
			$logos_html .= $logo_html;
			$logos_html .= '</div>';
		}

		++$logo_index;
	}
}

// ---------------------------------------------------------------------------
// 8. Output. wp_strip_all_tags (NOT esc_html) blocks a </style> breakout while
// leaving CSS combinators like `>` intact (contract §D). Every value reaching

// ── Border rules: the gradient ring and the explicit `none` override. ──
$scoped_css = array_merge( $scoped_css, $border['rules'] );

// --- Optional title, printed before the track inside the root. An empty or
// tag-only value (an empty <br> saved by an editor) renders nothing and emits
// no CSS. The title stays outside .sgs-brand-strip__track, the marquee lane the
// shared runtime clones, and the root width the tile-size sum reads is unchanged.
$bs_title_html  = '';
$bs_title_value = (string) ( $attributes['title'] ?? '' );
if ( '' !== trim( wp_strip_all_tags( $bs_title_value ) ) ) {
	$bs_title_html = '<p class="sgs-brand-strip__title">' . sgs_rich_text_kses( $bs_title_value ) . '</p>';
	$bs_title_sel  = "{$root_sel} .sgs-brand-strip__title";
	$scoped_css[]  = sgs_text_states_css(
		$bs_title_sel,
		$attributes,
		array(
			'base'           => 'titleColour',
			'hover'          => 'titleColourHover',
			'gradient'       => 'titleColourGradient',
			'hover_gradient' => 'titleColourHoverGradient',
		)
	);
	$scoped_css[]  = sgs_typography_css_rule( $attributes, 'title', $bs_title_sel, '', false, false, sgs_object_attr_keys( $block ) );
}

// $scoped_css is pre-sanitised (sgs_css_length_value() / wp_style_engine_get_styles),
// so no un-sanitised value survives here. Single set inside track; the shared
// marquee runtime clones it as needed for the loop.
// ---------------------------------------------------------------------------

$scoped_css = array_filter( $scoped_css, 'strlen' );
if ( $scoped_css ) :
	?>
<style><?php echo wp_strip_all_tags( implode( '', $scoped_css ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CSS pre-sanitised; wp_strip_all_tags guards </style> ?></style>
	<?php
endif;

printf(
	'<div %1$s>%3$s<div class="sgs-brand-strip__track"><div class="sgs-brand-strip__set" data-sgs-marquee-set>%2$s</div></div></div>',
	$wrapper_attributes, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	$logos_html, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built entirely from the media renderer, which escapes its own output.
	$bs_title_html // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_kses_post() on the title text.
);
