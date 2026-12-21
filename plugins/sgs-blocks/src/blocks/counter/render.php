<?php
/**
 * Server-side render for sgs/counter.
 *
 * Converts the block from static to dynamic so the converter pipeline's
 * self-closing block comments (`<!-- wp:sgs/counter {attrs} /-->`) produce
 * the expected DOM. Without this file the static save.js HTML never gets
 * rendered for cv2-emitted instances, so the `sgs-counter` root class
 * never reaches the deployed page — breaking pixel-diff selectors.
 *
 * Render is a faithful PHP port of save.js. Existing static instances on
 * already-published posts continue to round-trip via their stored save
 * HTML; only new (cv2-emitted) instances flow through this renderer.
 *
 * NO-INLINE: this block emits zero inline style property declarations.
 * Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js
 * --check.
 *
 * BOX-GROUP: padding / margin / border-radius are box objects. Base =
 * WP-native `style.spacing.*` / `style.border.radius` (scoped via
 * `wp_style_engine_get_styles()`, matching sgs/heading + sgs/button);
 * tiers = `paddingTablet`/`paddingMobile`/`marginTablet`/`marginMobile`/
 * `borderRadiusTablet`/`borderRadiusMobile` object attrs (scoped
 * `@media` 1023/767). Border-width/style/colour stay WP-native scalar
 * (base only, no tiers) — also routed through the style engine.
 *
 * The `numberColour`/`labelColour` SGS scalar attrs and the native
 * `typography` support (fontSize/lineHeight) are scoped to the NUMBER
 * element (`.sgs-counter__number`), matching block.json's declared
 * `selectors.typography` — WP's own `get_block_wrapper_attributes()` would
 * otherwise (incorrectly) inline them onto the outer wrapper.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner block content (unused).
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
$sgs_tor_padding_tiers  = sgs_responsive_normalise_object( $attributes['padding'] ?? null, true );
$sgs_tor_margin_tiers   = sgs_responsive_normalise_object( $attributes['margin'] ?? null, true );
$sgs_tor_padding_desktop = is_array( $sgs_tor_padding_tiers['desktop'] ) ? $sgs_tor_padding_tiers['desktop'] : array();
$sgs_tor_margin_desktop  = is_array( $sgs_tor_margin_tiers['desktop'] ) ? $sgs_tor_margin_tiers['desktop'] : array();

require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/lucide-icons.php';

// ---------------------------------------------------------------------------
// Sanitisers (contract §D) — a CSS-length / CSS-keyword allowlist so an
// object-attr side/corner value or free-text keyword can never break out of
// its declaration.
// ---------------------------------------------------------------------------
$number        = isset( $attributes['number'] ) ? absint( $attributes['number'] ) : 0;
$prefix        = isset( $attributes['prefix'] ) ? (string) $attributes['prefix'] : '';
$suffix        = isset( $attributes['suffix'] ) ? (string) $attributes['suffix'] : '';
$label         = isset( $attributes['label'] ) ? (string) $attributes['label'] : '';
$duration      = isset( $attributes['duration'] ) ? absint( $attributes['duration'] ) : 2000;
$separator     = ! empty( $attributes['separator'] );
$number_colour = $attributes['numberColour'] ?? '';
// D636 — sibling-attribute shape, mirrors sgs/container's shipped
// backgroundOverlayColour/overlayGradient.
$number_colour_gradient = $attributes['numberColourGradient'] ?? '';
$label_colour           = $attributes['labelColour'] ?? '';
$label_colour_gradient  = $attributes['labelColourGradient'] ?? '';
$icon                   = $attributes['icon'] ?? '';
// The counter icon is a Lucide slug; an unknown slug draws no icon element.
$icon_svg               = '' !== $icon ? sgs_get_lucide_icon( preg_replace( '/[^a-z0-9-]/', '', strtolower( (string) $icon ) ) ) : '';
$accent_stroke          = ! empty( $attributes['accentStroke'] );

// Content-hash uid (Pattern A) — stable across fragment-cached renders (same
// attrs -> same id on every request), matching sgs/heading + sgs/button, so
// base+tier scoped rules below target a fixed selector rather than a
// per-request wp_unique_id() counter.
$uid = 'sgs-cnt-' . substr( md5( wp_json_encode( $attributes ) ), 0, 8 );

$root_sel   = '.' . $uid . '.wp-block-sgs-counter';
$number_sel = '.' . $uid . ' .sgs-counter__number';
$label_sel  = '.' . $uid . ' .sgs-counter__label';

require_once dirname( __DIR__, 3 ) . '/includes/helpers-typography.php';
$typo_css = sgs_typography_css_rule( $attributes, 'label', $label_sel, '', false, false, sgs_object_attr_keys( $block ) );

// Guarded declaration — render.php is included per block render, so an unguarded
// top-level function fatals on the 2nd counter on a page ("Cannot redeclare").
if ( ! function_exists( 'sgs_format_counter_number' ) ) {
	/**
	 * Format a number with thousand separators using en-GB locale.
	 *
	 * Parity with save.js formatNumber().
	 *
	 * @param int  $num       The number to format.
	 * @param bool $separator Whether to add thousand separators.
	 * @return string Formatted number string.
	 */
	function sgs_format_counter_number( int $num, bool $separator ): string {
		if ( $separator ) {
			return number_format_i18n( $num );
		}
		return (string) $num;
	}
}

$formatted_number = sgs_format_counter_number( $number, $separator );

$scoped_css = array();

// ---------------------------------------------------------------------------
// Number / label custom colour (SGS scalar attrs) — scoped, NOT inline.
// ---------------------------------------------------------------------------
// D636 — sibling gradient attribute wins when set+valid.
$number_colour_effective = sgs_resolve_text_colour_or_gradient( $number_colour, $number_colour_gradient );
if ( '' !== $number_colour_effective ) {
	$number_colour_decl = sgs_text_colour_decl( $number_colour_effective );
	if ( '' !== $number_colour_decl ) {
		$scoped_css[] = "{$number_sel}{{$number_colour_decl};}";
	}
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule( $number_sel, $number_colour_effective );
}

$number_colour_hover = $attributes['numberColourHover'] ?? '';
$number_colour_gradient_hover = $attributes['numberColourHoverGradient'] ?? '';
$number_colour_effective_hover = sgs_resolve_text_colour_or_gradient( $number_colour_hover, $number_colour_gradient_hover );
if ( '' !== $number_colour_effective_hover ) {
	$number_colour_effective_hover_decl = sgs_text_colour_decl( $number_colour_effective_hover );
	if ( '' !== $number_colour_effective_hover_decl ) {
		$scoped_css[] = sgs_hover_state_rules( $number_sel, $number_colour_effective_hover_decl );
	}
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule( $number_sel . ':hover', $number_colour_effective_hover );
}

$label_colour_effective = sgs_resolve_text_colour_or_gradient( $label_colour, $label_colour_gradient );
if ( '' !== $label_colour_effective ) {
	$label_colour_decl = sgs_text_colour_decl( $label_colour_effective );
	if ( '' !== $label_colour_decl ) {
		$scoped_css[] = "{$label_sel}{{$label_colour_decl};}";
	}
	// MANDATORY companion, not optional: a gradient reaches the browser as
	// background-clip:text, and without this @supports fallback a browser
	// lacking that support gets a bare `color:` holding a gradient string,
	// which it drops silently. No-op for a flat colour.
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule( $label_sel, $label_colour_effective );
}

$label_colour_hover = $attributes['labelColourHover'] ?? '';
$label_colour_gradient_hover = $attributes['labelColourHoverGradient'] ?? '';
$label_colour_effective_hover = sgs_resolve_text_colour_or_gradient( $label_colour_hover, $label_colour_gradient_hover );
if ( '' !== $label_colour_effective_hover ) {
	$label_colour_effective_hover_decl = sgs_text_colour_decl( $label_colour_effective_hover );
	if ( '' !== $label_colour_effective_hover_decl ) {
		$scoped_css[] = sgs_hover_state_rules( $label_sel, $label_colour_effective_hover_decl );
	}
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule( $label_sel . ':hover', $label_colour_effective_hover );
}

// ---------------------------------------------------------------------------
// Native `typography` support (fontSize/lineHeight) — skip-serialised in
// block.json, scoped to selectors.typography (".sgs-counter__number"), NOT
// the wrapper. `textAlign` is class-based (`has-text-align-*`, applied by WP
// core automatically) — no scoped rule needed for it.
// ---------------------------------------------------------------------------

$typography_args = array();
if ( isset( $attributes['style']['typography']['fontSize'] ) && '' !== $attributes['style']['typography']['fontSize'] ) {
	$typography_args['fontSize'] = $attributes['style']['typography']['fontSize'];
}
if ( isset( $attributes['style']['typography']['lineHeight'] ) && '' !== $attributes['style']['typography']['lineHeight'] ) {
	$typography_args['lineHeight'] = $attributes['style']['typography']['lineHeight'];
}
if ( ! empty( $typography_args ) ) {
	$native_typo_styles = wp_style_engine_get_styles(
		array( 'typography' => $typography_args ),
		array( 'selector' => $number_sel )
	);
	if ( ! empty( $native_typo_styles['css'] ) ) {
		$scoped_css[] = $native_typo_styles['css'];
	}
}

// ---------------------------------------------------------------------------
// Native `color` / `spacing` / `__experimentalBorder` supports (root-scoped)
// — all skip-serialised in block.json; $attributes['style'] is still
// populated by the editor, so emit scoped via the stable core style engine
// (mirrors sgs/heading + sgs/button exactly).
// ---------------------------------------------------------------------------
$style_color_text     = isset( $attributes['style']['color']['text'] ) ? (string) $attributes['style']['color']['text'] : '';
$style_color_bg       = isset( $attributes['style']['color']['background'] ) ? (string) $attributes['style']['color']['background'] : '';
$style_color_gradient = isset( $attributes['style']['color']['gradient'] ) ? (string) $attributes['style']['color']['gradient'] : '';
$preset_text_slug     = isset( $attributes['textColor'] ) ? sanitize_html_class( $attributes['textColor'] ) : '';
$preset_bg_slug       = isset( $attributes['backgroundColor'] ) ? sanitize_html_class( $attributes['backgroundColor'] ) : '';

$base_padding_obj = array();
if ( ! empty( $sgs_tor_padding_desktop ) ) {
	foreach ( $sgs_tor_padding_desktop as $spacing_side => $spacing_value ) {
		if ( is_string( $spacing_value ) && '' !== $spacing_value ) {
			$base_padding_obj[ $spacing_side ] = $spacing_value;
		}
	}
}
$base_margin_obj = array();
if ( ! empty( $sgs_tor_margin_desktop ) ) {
	foreach ( $sgs_tor_margin_desktop as $spacing_side => $spacing_value ) {
		if ( is_string( $spacing_value ) && '' !== $spacing_value ) {
			$base_margin_obj[ $spacing_side ] = $spacing_value;
		}
	}
}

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

$color_args = array();
if ( '' !== $style_color_text ) {
	$color_args['text'] = $style_color_text;
}
if ( '' !== $style_color_bg ) {
	$color_args['background'] = $style_color_bg;
}
if ( '' !== $style_color_gradient ) {
	$color_args['gradient'] = $style_color_gradient;
}
if ( ! empty( $color_args ) ) {
	$base_style_engine_args['color'] = $color_args;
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

// ---------------------------------------------------------------------------
// Responsive padding/margin/border-radius tiers — box objects, longhands for
// the set sides and corners only, scoped @media on the root selector (tablet <=1023px, mobile
// <=767px) — mirrors sgs/heading + sgs/button exactly.
// ---------------------------------------------------------------------------
$padding_tablet_obj       = is_array( $sgs_tor_padding_tiers['tablet'] ?? null ) ? $sgs_tor_padding_tiers['tablet'] : array();
$padding_mobile_obj       = is_array( $sgs_tor_padding_tiers['mobile'] ?? null ) ? $sgs_tor_padding_tiers['mobile'] : array();
$margin_tablet_obj        = is_array( $sgs_tor_margin_tiers['tablet'] ?? null ) ? $sgs_tor_margin_tiers['tablet'] : array();
$margin_mobile_obj        = is_array( $sgs_tor_margin_tiers['mobile'] ?? null ) ? $sgs_tor_margin_tiers['mobile'] : array();

// Border (width, style, colour, gradient ring, radius at three tiers) through
// the shared assembler.
$border = sgs_border_element_decls(
	$attributes,
	'',
	$root_sel,
	array(
		'colour' => array(
			'base'           => 'borderColour',
			'gradient'       => 'borderColourGradient',
			'hover'          => 'borderColourHover',
			'hover_gradient' => 'borderColourHoverGradient',
		),
	)
);

// The base border rule comes before the tier rules so a tablet or mobile
// radius (same specificity) wins inside its media query.
if ( $border['base'] ) {
	$scoped_css[] = "{$root_sel}{" . implode( ';', $border['base'] ) . ';}';
}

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

// Number typography (size, weight, family, line height, letter spacing) through the shared helper, after the native
// size and line height above so the group wins where both are set; every unset attribute prints nothing.
$number_typo_css = sgs_typography_css_rule( $attributes, 'number', $number_sel, '', false, false, sgs_object_attr_keys( $block ) );
if ( '' !== $number_typo_css ) {
	$scoped_css[] = $number_typo_css;
}

// Label typography (shared TypographyControls helper — already scoped).
if ( '' !== $typo_css ) {
	$scoped_css[] = $typo_css;
}

// ---------------------------------------------------------------------------
// Wrapper class + attributes — BEM root + uid + optional modifier + preset
// colour classes. No 'style' key passed — the root carries ZERO inline
// property declarations; everything is in the scoped <style> above.
// ---------------------------------------------------------------------------
$wrapper_classes = array( 'sgs-counter', $uid );
if ( $accent_stroke ) {
	$wrapper_classes[] = 'sgs-counter--accent-stroke';
}
// Preset colour slugs — the `color` support is skip-serialised, so re-add the
// standard has-* classes manually (they set the colour from the theme palette).
if ( '' !== $preset_text_slug ) {
	$wrapper_classes[] = 'has-text-color';
	$wrapper_classes[] = 'has-' . $preset_text_slug . '-color';
}
if ( '' !== $preset_bg_slug ) {
	$wrapper_classes[] = 'has-background';
	$wrapper_classes[] = 'has-' . $preset_bg_slug . '-background-color';
}

$wrapper_args  = array(
	'class' => implode( ' ', $wrapper_classes ),
);
$wrapper_attrs = get_block_wrapper_attributes( $wrapper_args );

// Full text for SR only (parity with save.js fullText).
$full_text = $prefix . $formatted_number . $suffix . ' ' . $label;

?>
<?php
// ── Border rules: the gradient ring and the explicit `none` override. ──
$scoped_css = array_merge( $scoped_css, $border['rules'] );
if ( $border['hover'] ) {
	$scoped_css[] = sgs_hover_state_rules( $root_sel, implode( ';', $border['hover'] ), ':focus-within' );
}
?>
<?php if ( $scoped_css ) : ?>
	<?php
	// wp_strip_all_tags (NOT esc_html) blocks a </style> breakout while leaving
	// CSS combinators like `>` intact (contract §D — matches SGS_Container_Wrapper
	// + sgs/heading). Every value reaching $scoped_css is pre-sanitised
	// (sgs_css_length_value() / sgs_css_keyword_sanitise() / wp_style_engine_get_styles /
	// sgs_colour_value / sgs_typography_css_rule), so no un-sanitised value
	// survives here.
	?>
<style><?php echo wp_strip_all_tags( implode( '', $scoped_css ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CSS pre-sanitised; wp_strip_all_tags guards </style> ?></style>
<?php endif; ?>
<div <?php echo $wrapper_attrs; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<?php if ( '' !== $icon_svg ) : ?>
		<span class="sgs-counter__icon" aria-hidden="true"><?php echo $icon_svg; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sgs_get_lucide_icon() returns a bundled SVG. ?></span>
	<?php endif; ?>
	<span class="sgs-sr-only"><?php echo esc_html( $full_text ); ?></span>
	<span class="sgs-counter__number" data-target="<?php echo esc_attr( (string) $number ); ?>" data-duration="<?php echo esc_attr( (string) $duration ); ?>" data-separator="<?php echo esc_attr( $separator ? 'true' : 'false' ); ?>"<?php echo $prefix ? ' data-prefix="' . esc_attr( $prefix ) . '"' : ''; ?><?php echo $suffix ? ' data-suffix="' . esc_attr( $suffix ) . '"' : ''; ?> aria-hidden="true">
	<?php
		echo esc_html( $prefix . $formatted_number . $suffix );
	?>
	</span>
	<p class="sgs-counter__label" aria-hidden="true"><?php echo sgs_rich_text_kses( $label, true, 'body' ); ?></p>
</div>
<?php
