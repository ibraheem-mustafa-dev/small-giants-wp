<?php
/**
 * Shared typography CSS emitter — the server-side companion to the
 * TypographyControls editor component (src/components/TypographyControls.js).
 *
 * One helper, one shape, every block (Bean FP-13, 2026-06-11). Reads the
 * canonical number+unit+responsive attribute set for a given prefix and returns
 * a scoped CSS rule string (base + tablet + mobile media queries) covering
 * font-size / font-weight / font-style / line-height. Only set properties are
 * emitted, so an unset value falls through to the element's CSS default.
 *
 * Attribute shape (prefix '' shown; prefix 'label' → labelFontSize etc.):
 *   fontSize        number   (e.g. 18)        — desktop
 *   fontSizeUnit    string   (px|em|rem|vw|vh)
 *   fontSizeTablet  number
 *   fontSizeMobile  number
 *   fontFamily      string   (a theme preset slug, e.g. 'heading', or a raw
 *                            font-family list, e.g. 'Montserrat, sans-serif') —
 *                            no responsive tiers; TypographyControls' picker
 *                            stores a preset's slug (typography-preview.js::
 *                            fontFamilyStoredValue).
 *   fontWeight      string   (100–900 | '')
 *   fontStyle       string   (normal|italic | '')
 *   lineHeight      number   (e.g. 1.5)
 *   lineHeightUnit  string   (em|rem|px | '')  — unitless when empty
 *
 * BACK-COMPAT: if the modern numeric `{prefix}FontSize` is unset/empty but a
 * legacy STRING `{prefix}FontSize` value is present (the pre-2026-06-11 token/
 * raw-CSS shape), it is honoured verbatim via sgs_font_size_value() so existing
 * content does not lose its size. New numeric values always win.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_typography_members' ) ) {
	/**
	 * The attributes of some members of a typography group only, for a part whose other members (its size, or a family)
	 * another rule already prints. Used by `sgs_typography_css_rule()` when its `$members` names a subset.
	 *
	 * @param array    $attributes Block attributes.
	 * @param string   $prefix     The group's attribute prefix.
	 * @param string[] $members    Member names, for example `LineHeight`; a member's unit travels with it.
	 * @return array The subset of `$attributes`.
	 */
	function sgs_typography_members( array $attributes, string $prefix, array $members ): array {
		$units = array(
			'LineHeight'    => 'LineHeightUnit',
			'LetterSpacing' => 'LetterSpacingUnit',
		);
		$own   = array();
		foreach ( $members as $member ) {
			foreach ( array_filter( array( $member, $units[ $member ] ?? '' ) ) as $name ) {
				$key = sgs_typography_attr( $prefix, $name );
				if ( isset( $attributes[ $key ] ) ) {
					$own[ $key ] = $attributes[ $key ];
				}
			}
		}
		return $own;
	}
}

require_once __DIR__ . '/helpers-tokens.php';
require_once __DIR__ . '/helpers-responsive.php';
// sgs_css_length_value() — sanitises the text-indent length below. This file
// declares its own dependencies explicitly rather than relying on
// render-helpers.php's load order, matching the two requires above.
require_once __DIR__ . '/helpers-css-safety.php';
// sgs_hover_state_rules() — the touch-safe hover pair sgs_link_colour_css()
// below builds its hover state from.
require_once __DIR__ . '/helpers-hover-state.php';
// sgs_link_underline_css() — how the links sgs_link_colour_css() colours are
// underlined; loaded here so every caller of one has the other.
require_once __DIR__ . '/helpers-link-underline.php';
require_once __DIR__ . '/helpers-text-shadow.php';

if ( ! function_exists( 'sgs_typography_attr' ) ) {
	/**
	 * Build a prefixed attribute key. '' + 'FontSize' → 'fontSize';
	 * 'label' + 'FontSize' → 'labelFontSize'.
	 *
	 * @param string $prefix Attribute prefix.
	 * @param string $base   PascalCase base.
	 * @return string Attribute key.
	 */
	function sgs_typography_attr( $prefix, $base ) {
		return '' !== $prefix ? $prefix . $base : lcfirst( $base );
	}
}

if ( ! function_exists( 'sgs_font_family_sanitise' ) ) {
	/**
	 * Sanitise a font-family value for safe CSS interpolation.
	 *
	 * The stored value is a theme.json `typography.fontFamilies` preset SLUG
	 * (TypographyControls' picker stores one: typography-preview.js::
	 * fontFamilyStoredValue) or a raw CSS font-family list (e.g.
	 * `"Montserrat, sans-serif"`, from older saves or hand-written trees). It is still
	 * attacker-reachable through the editor (an operator could hand-author an
	 * undeclared value, or a future control could accept free text), so it is
	 * allowlist-sanitised rather than trusted. `sgs_css_keyword_sanitise()`
	 * (helpers-box.php) is too narrow — a font-family LIST needs commas,
	 * spaces and quotes for multi-word names ("Open Sans", sans-serif) which
	 * that helper strips. This allowlist matches the one already proven live
	 * in quote/render.php's `$ff_safe` and product-card/render.php's
	 * `$sgs_title_ff_safe` workarounds, now consolidated to one definition.
	 *
	 * A bare theme font preset slug ("body", "heading") becomes its preset
	 * variable, so the value follows the site's own font choice.
	 *
	 * @param mixed $value Raw font-family value.
	 * @return string Sanitised font-family (may be '').
	 */
	function sgs_font_family_sanitise( $value ): string {
		// A custom-property reference is already resolved: keep it, or refuse it whole.
		if ( 1 === preg_match( '/^\s*var\(/i', (string) $value ) ) {
			return sgs_resolved_css_value( $value );
		}
		$clean = preg_replace( '/[^a-zA-Z0-9 ,"\'\-]/', '', (string) $value );
		if ( preg_match( '/^[a-z0-9-]+$/', $clean ) && in_array( $clean, sgs_font_family_preset_slugs(), true ) ) {
			return 'var(--wp--preset--font-family--' . $clean . ')';
		}
		return $clean;
	}
}

if ( ! function_exists( 'sgs_font_family_preset_slugs' ) ) {
	/**
	 * Slugs of every font-family preset the site defines (theme, custom and
	 * default origins), cached per request.
	 *
	 * @return string[] Preset slugs.
	 */
	function sgs_font_family_preset_slugs(): array {
		static $slugs = null;
		if ( null !== $slugs ) {
			return $slugs;
		}
		$slugs    = array();
		$families = function_exists( 'wp_get_global_settings' ) ? wp_get_global_settings( array( 'typography', 'fontFamilies' ) ) : array();
		foreach ( (array) $families as $origin ) {
			foreach ( (array) $origin as $family ) {
				if ( is_array( $family ) && ! empty( $family['slug'] ) ) {
					$slugs[] = (string) $family['slug'];
				}
			}
		}
		return $slugs;
	}
}

if ( ! function_exists( 'sgs_object_attr_keys' ) ) {
	/**
	 * The attribute keys a block declares as `type: object` in its block.json.
	 *
	 * The explicit `$tiered_keys` argument of sgs_typography_css_rule(): the schema decides which keys are per-breakpoint
	 * objects, never the shape of a stored value.
	 *
	 * @param object|string|null $block The rendering WP_Block, or the block name (`sgs/x`) from a helper function that has no
	 *                                  block instance, or null.
	 * @return string[] Attribute keys.
	 */
	function sgs_object_attr_keys( $block ): array {
		if ( is_string( $block ) ) {
			$type  = class_exists( 'WP_Block_Type_Registry' ) ? WP_Block_Type_Registry::get_instance()->get_registered( $block ) : null;
			$attrs = ( $type && is_array( $type->attributes ) ) ? $type->attributes : array();
		} else {
			$attrs = ( is_object( $block ) && isset( $block->block_type->attributes ) && is_array( $block->block_type->attributes ) )
				? $block->block_type->attributes
				: array();
		}
		$keys  = array();
		foreach ( $attrs as $key => $spec ) {
			if ( is_array( $spec ) && 'object' === ( $spec['type'] ?? '' ) ) {
				$keys[] = (string) $key;
			}
		}
		return $keys;
	}
}

if ( ! function_exists( 'sgs_text_align_tier_css' ) ) {
	/**
	 * Scoped CSS for a block's own per-breakpoint text alignment: `text-align` plus the custom property
	 * `--sgs-text-justify`, which places a flex row (a notice message: icon and text) the way the surrounding text is aligned,
	 * because text-align alone cannot move a flex item. A descendant reads it through `justify-content:
	 * var(--sgs-text-justify, normal)` (`notice-message/style.css`).
	 *
	 * @param string $selector Scoped selector.
	 * @param mixed  $value    The `{desktop, tablet, mobile}` attribute object.
	 * @param array  $opts     Options for `sgs_emit_responsive_css()` (`container => true` for a block in a narrow column).
	 * @param bool   $with_text_align False when the caller's typography rule already prints `text-align` and only the property is needed.
	 * @return string CSS, or '' when nothing is set.
	 */
	function sgs_text_align_tier_css( string $selector, $value, array $opts = array(), bool $with_text_align = true ): string {
		$aligns = array( 'left', 'center', 'right', 'justify', 'start', 'end' );
		$flex   = array(
			'left'    => 'normal',
			'start'   => 'normal',
			'justify' => 'normal',
			'center'  => 'center',
			'right'   => 'end',
			'end'     => 'end',
		);
		$object = is_array( $value ) ? $value : array();
		$specs  = array();
		if ( $with_text_align ) {
			$specs[] = array(
				'value'     => $object,
				'css'       => 'text-align',
				'transform' => static function ( $raw ) use ( $aligns ) {
					return ( is_string( $raw ) && in_array( $raw, $aligns, true ) ) ? $raw : '';
				},
			);
		}
		return sgs_emit_responsive_css(
			$selector,
			array_merge(
				$specs,
				array(
				array(
					'value'     => $object,
					'css'       => '--sgs-text-justify',
					'transform' => static function ( $raw ) use ( $flex ) {
						return ( is_string( $raw ) && isset( $flex[ $raw ] ) ) ? $flex[ $raw ] : '';
					},
				),
				)
			),
			$opts
		);
	}
}

if ( ! function_exists( 'sgs_typography_css_rule' ) ) {
	/**
	 * Build a scoped typography CSS rule string (base + responsive) for one
	 * element. The caller wraps the return value in a single <style> tag.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $prefix     Attribute prefix ('' | 'label' | 'title' | …).
	 * @param string $selector   Fully-formed, already-safe CSS selector
	 *                           (e.g. ".sgs-trust-bar__label" scoped by a uid).
	 * @param string $indent_sibling_selector Optional. Fully-formed, already-safe
	 *   ADJACENT-SIBLING selector that `text-indent` alone is emitted against —
	 *   see the text-indent block below for why it cannot be derived from
	 *   $selector. Pass '' (the default) and `{prefix}TextIndent` is NOT emitted
	 *   at all, deliberately: approximating the sibling semantic onto the root
	 *   selector would indent EVERY paragraph including the first, which is a
	 *   different feature, not a near-enough version of this one.
	 * @param bool   $inherit_font_family_when_blank Optional, default false.
	 *   WordPress's own `showFontFamily` picker labels its unset option
	 *   "Default" and documents it as "whatever the theme decides"
	 *   (TypographyControls.js SGS_TYPOGRAPHY_DEFAULT_LABEL comment,
	 *   2026-09-06 spec) — for most callers that IS the correct behaviour:
	 *   an unset font-family on a real heading tag (h1-h6) is SUPPOSED to
	 *   pick up theme.json's `styles.elements.heading` preset, because the
	 *   caller genuinely wants "use the site's heading font by default"
	 *   (e.g. sgs/heading itself). Leave this false for that case — the
	 *   default preserves every existing caller's behaviour unchanged.
	 *
	 *   Set true ONLY when the caller has made the OPPOSITE, per-attribute
	 *   design decision that a blank value must inherit the BODY font even
	 *   though the element renders as a real heading tag — e.g.
	 *   product-card's `titleFontFamily`, block.json-documented: "Empty =
	 *   inherit the theme's default (body) font — the draft's title has no
	 *   explicit font-family, so it inherits the draft's body font (Inter)
	 *   rather than the block's own Fraunces heading font." Without this,
	 *   a blank value stays SILENT (no font-family declaration at all) on
	 *   the block's own scoped rule, so theme.json's un-scoped
	 *   `h1,h2,h3,h4,h5,h6{font-family:...}` global-styles rule wins by
	 *   being the only rule that sets the property — even though the
	 *   scoped class selector has higher specificity, a rule that never
	 *   contests a property cannot beat one that does. Confirmed live on
	 *   the product-card title (`<h3>`): computed font-family resolved to
	 *   the heading preset instead of the draft's body font.
	 * @param bool   $inherit_font_size_when_blank Optional, default false.
	 *   The font-size sibling of $inherit_font_family_when_blank above —
	 *   same shape, same rationale, for the same class of caller: a flat
	 *   scalar attribute rendering as a real UI/button element (not a
	 *   heading tag governed by theme.json's own font-size presets) whose
	 *   UA default (e.g. a `<button>`'s ~13.3px) must be actively contested
	 *   rather than left silent. Set true ONLY when the caller has made
	 *   that per-attribute decision — e.g. nav-menu's `burgerFontSize`
	 *   (Spec 36 §14 Wave 2 J1): an unset value must inherit the ancestor's
	 *   real font-size (the theme's body-copy rule on every real page),
	 *   never a hardcoded px literal that could drift from a given
	 *   client's theme. Leave false for every existing caller — this is
	 *   additive/backward-compatible, default preserves current behaviour.
	 * @param string[] $tiered_keys Full attribute keys (for example `textAlign`, `titleTextAlign`) the caller declares as
	 *   `{desktop, tablet, mobile}` objects, from `sgs_object_attr_keys( $block )`. A key listed here is emitted per
	 *   breakpoint through `sgs_emit_responsive_css()`; a key not listed is emitted as the scalar it is declared as. The
	 *   emitter never decides by the shape of the stored value (FW-F, footer framework batch).
	 * @param array    $responsive_opts Options for `sgs_emit_responsive_css()` (`container => true` for blocks that sit in a
	 *   narrow column).
	 * @param string[] $members When given, only these members print (with their units), for a part whose other members another
	 *   rule already prints.
	 * @return string CSS text (no <style> wrapper); '' when nothing is set.
	 */
	function sgs_typography_css_rule( array $attributes, $prefix, $selector, $indent_sibling_selector = '', $inherit_font_family_when_blank = false, $inherit_font_size_when_blank = false, array $tiered_keys = array(), array $responsive_opts = array(), array $members = array() ) {
		if ( $members ) {
			$attributes = sgs_typography_members( $attributes, (string) $prefix, $members );
		}
		$k_size        = sgs_typography_attr( $prefix, 'FontSize' );
		$k_size_unit   = sgs_typography_attr( $prefix, 'FontSizeUnit' );
		$k_family      = sgs_typography_attr( $prefix, 'FontFamily' );
		$k_weight      = sgs_typography_attr( $prefix, 'FontWeight' );
		$k_style       = sgs_typography_attr( $prefix, 'FontStyle' );
		$k_transform   = sgs_typography_attr( $prefix, 'TextTransform' );
		$k_decoration  = sgs_typography_attr( $prefix, 'TextDecoration' );
		$k_line        = sgs_typography_attr( $prefix, 'LineHeight' );
		$k_line_unit   = sgs_typography_attr( $prefix, 'LineHeightUnit' );
		$k_letter      = sgs_typography_attr( $prefix, 'LetterSpacing' );
		$k_letter_unit = sgs_typography_attr( $prefix, 'LetterSpacingUnit' );
		$k_align       = sgs_typography_attr( $prefix, 'TextAlign' );
		$k_wrap        = sgs_typography_attr( $prefix, 'TextWrap' );
		$k_columns     = sgs_typography_attr( $prefix, 'TextColumns' );
		$k_indent      = sgs_typography_attr( $prefix, 'TextIndent' );
		$k_writing     = sgs_typography_attr( $prefix, 'WritingMode' );
		$k_stroke      = sgs_typography_attr( $prefix, 'TextStrokeWidth' );
		$k_stroke_col  = sgs_typography_attr( $prefix, 'TextStrokeColour' );
		$k_stroke_hov  = sgs_typography_attr( $prefix, 'TextStrokeColourHover' );
		$k_numeric     = sgs_typography_attr( $prefix, 'FontVariantNumeric' );
		$k_shadow      = sgs_typography_attr( $prefix, 'TextShadow' );
		$k_shadow_col  = sgs_typography_attr( $prefix, 'TextShadowColour' );
		$k_shadow_hov  = sgs_typography_attr( $prefix, 'TextShadowColourHover' );

		// Numeric responsive families (font-size / line-height / letter-spacing) may
		// each be stored EITHER as the modern {desktop,tablet,mobile} OBJECT (Spec 35
		// tier-object migration) or the LEGACY flat {prop}/{prop}Tablet/{prop}Mobile
		// trio — depending on how far that individual property has migrated on this
		// block (migration runs property-by-property, not block-by-block, so e.g.
		// sgs/label has an object fontSize but a still-flat lineHeight/letterSpacing).
		// Route each property independently to the matching emitter; never assume the
		// whole prefix migrated together.
		$size_unit_set = isset( $attributes[ $k_size_unit ] ) && '' !== $attributes[ $k_size_unit ];
		$size_unit     = $size_unit_set ? sgs_responsive_sanitise_unit( $attributes[ $k_size_unit ] ) : 'px';

		// 'normal' is the Automatic line height: the font's own, one keyword for every device, whatever number is held.
		$line_unit_raw = isset( $attributes[ $k_line_unit ] ) ? (string) $attributes[ $k_line_unit ] : '';
		$line_natural  = 'normal' === $line_unit_raw;
		$line_unit     = ( '' === $line_unit_raw || 'unitless' === $line_unit_raw )
			? ''
			: sgs_responsive_sanitise_unit( $line_unit_raw );

		$letter_unit_set = isset( $attributes[ $k_letter_unit ] ) && '' !== $attributes[ $k_letter_unit ];
		$letter_unit     = $letter_unit_set ? sgs_responsive_sanitise_unit( $attributes[ $k_letter_unit ] ) : 'em';

		$size_is_tiered   = isset( $attributes[ $k_size ] ) && is_array( $attributes[ $k_size ] );
		$line_is_tiered   = isset( $attributes[ $k_line ] ) && is_array( $attributes[ $k_line ] );
		$letter_is_tiered = isset( $attributes[ $k_letter ] ) && is_array( $attributes[ $k_letter ] );

		$tiered_specs = array();
		$flat_specs   = array();

		if ( $size_is_tiered ) {
			// A tier holding a non-numeric STRING is a theme font-size PRESET
			// SLUG (TypographyControls' fontSizePresets picker writes one into
			// the tiered object's desktop key when a client picks "Preset
			// size" instead of a raw number) — resolve it via
			// sgs_font_size_value() to the real preset custom property,
			// exactly like the pre-migration hand-rolled logic on
			// sgs/heading and sgs/text did. Without this branch a preset
			// slug falls through to the generic length sanitiser and is
			// emitted VERBATIM as a bare CSS keyword (e.g. `font-size:small`,
			// the ~13px UA default) instead of the theme's actual token —
			// found independently while migrating heading/text (2026-09-06).
			// A numeric tier is unaffected: floatval()+unit reproduces
			// sgs_responsive_format_atom_value()'s own numeric branch
			// exactly, so this transform is a pure superset, never a
			// behavioural change for the already-working numeric case.
			$tiered_specs[] = array(
				'value'        => $attributes[ $k_size ],
				'css'          => 'font-size',
				'unit_default' => $size_unit,
				'transform'    => function ( $raw ) use ( $size_unit ) {
					if ( is_numeric( $raw ) ) {
						return (string) floatval( $raw ) . $size_unit;
					}
					return sgs_font_size_value( (string) $raw );
				},
			);
		} else {
			$flat_specs[] = array(
				'attr'         => $k_size,
				'css'          => 'font-size',
				'unit_attr'    => $size_unit_set ? $k_size_unit : '',
				'unit_default' => 'px',
				'tablet_attr'  => sgs_typography_attr( $prefix, 'FontSizeTablet' ),
				'mobile_attr'  => sgs_typography_attr( $prefix, 'FontSizeMobile' ),
			);
		}

		if ( $line_natural ) {
			$tiered_specs[] = array(
				'value'        => array( 'desktop' => 'normal' ),
				'css'          => 'line-height',
				'unit_default' => '',
				'transform'    => static function (): string {
					return 'normal';
				},
			);
		} elseif ( $line_is_tiered ) {
			$tiered_specs[] = array(
				'value'        => $attributes[ $k_line ],
				'css'          => 'line-height',
				'unit_default' => $line_unit,
			);
		} else {
			$flat_specs[] = array(
				'attr'              => $k_line,
				'css'               => 'line-height',
				'unit_attr'         => $k_line_unit,
				'unit_default'      => '',
				'unitless_sentinel' => 'unitless',
				'tablet_attr'       => sgs_typography_attr( $prefix, 'LineHeightTablet' ),
				'mobile_attr'       => sgs_typography_attr( $prefix, 'LineHeightMobile' ),
			);
		}

		if ( $letter_is_tiered ) {
			$tiered_specs[] = array(
				'value'        => $attributes[ $k_letter ],
				'css'          => 'letter-spacing',
				'unit_default' => $letter_unit,
			);
		} else {
			$flat_specs[] = array(
				'attr'         => $k_letter,
				'css'          => 'letter-spacing',
				'unit_attr'    => $k_letter_unit,
				'unit_default' => 'em',
				'tablet_attr'  => sgs_typography_attr( $prefix, 'LetterSpacingTablet' ),
				'mobile_attr'  => sgs_typography_attr( $prefix, 'LetterSpacingMobile' ),
			);
		}

		// Outline width (hollow lettering) — a per-tier object in px, drawn round
		// each glyph. Only an object is read: a block that never declared
		// `{prefix}TextStrokeWidth` has no key and emits nothing. The outline
		// colour (below) is separate; with no colour the stroke takes the text
		// colour, which is the browser's own default.
		if ( isset( $attributes[ $k_stroke ] ) && is_array( $attributes[ $k_stroke ] ) ) {
			$tiered_specs[] = array(
				'value'        => $attributes[ $k_stroke ],
				'css'          => '-webkit-text-stroke-width',
				'unit_default' => 'px',
			);
		}

		$allowed_aligns = array( 'left', 'center', 'right', 'justify', 'start', 'end' );
		$align_tiered   = in_array( $k_align, $tiered_keys, true );
		if ( $align_tiered && isset( $attributes[ $k_align ] ) ) {
			$tiered_specs[] = array(
				'value'     => $attributes[ $k_align ],
				'css'       => 'text-align',
				'transform' => function ( $raw ) use ( $allowed_aligns ) {
					return ( is_string( $raw ) && in_array( $raw, $allowed_aligns, true ) ) ? $raw : '';
				},
			);
		}

		$css = '';
		if ( ! empty( $tiered_specs ) ) {
			$css .= sgs_emit_responsive_css( $selector, $tiered_specs, $responsive_opts );
		}
		if ( ! empty( $flat_specs ) ) {
			$css .= sgs_responsive_css_rule( $attributes, $flat_specs, $selector );
		}

		// Base-only (non-responsive) typography props, appended as a second rule
		// on the same selector: legacy string font-size, weight, style, transform,
		// decoration. Blocks that lack these attrs simply don't emit them.
		$base_decls = array();

		// Legacy STRING font-size (pre-2026-06-11 token/raw-CSS shape) — honoured
		// verbatim when the modern numeric value is absent (numeric always wins;
		// sgs_responsive_css_rule skips non-numeric values so no double-emit).
		// ⛔ `! $size_is_tiered` is load-bearing, not defensive. Once FontSize
		// migrated to the tier-object shape the value is an ARRAY, and an array
		// satisfies both `'' !== $v` and `! is_numeric( $v )` — so it fell into
		// this legacy-STRING branch and `(string) $v` PHP-coerced it to the
		// literal "Array". That became slug `array` and emitted
		// `font-size:var(--wp--preset--font-size--array)`: an UNDEFINED custom
		// property, which makes the declaration invalid at computed-value time
		// and silently drops the element to its inherited size.
		// Measured on the canary: every instance carrying an object
		// FontSize emitted it. Where an explicit per-tier value exists the
		// later tier rule overrides it, which is exactly why it looked fine —
		// but an UNSET tier (the common case on real content) emitted the
		// broken rule ALONE. Same bug class as an earlier change's unguarded
		// `trim( (string) $attr )`.
		if ( isset( $attributes[ $k_size ] ) && ! $size_is_tiered
			&& '' !== $attributes[ $k_size ] && ! is_numeric( $attributes[ $k_size ] ) ) {
			$legacy = sgs_font_size_value( (string) $attributes[ $k_size ] );
			if ( '' !== $legacy ) {
				$base_decls[] = 'font-size:' . $legacy . ';';
			}
		} elseif ( ! $size_is_tiered && empty( $attributes[ $k_size ] ) && $inherit_font_size_when_blank ) {
			// See the $inherit_font_size_when_blank param doc above — mirrors the
			// font-family escape hatch immediately below. `inherit` resolves
			// through the DOM to the nearest ancestor with an explicit
			// font-size (the theme's real body-copy rule on every real page),
			// so the element can never render smaller than body text by
			// construction — no hardcoded px literal that could drift from a
			// given client's theme.
			$base_decls[] = 'font-size:inherit;';
		}
		// Font-family — plain string, no responsive tiers (matches
		// TypographyControls' showFontFamily picker, which offers no per-device
		// switcher). Only-set-properties-emitted, same discipline as weight/
		// style/transform/decoration below. Sanitised via the shared allowlist
		// rather than the narrower sgs_css_keyword_sanitise() (helpers-box.php),
		// which strips the commas/spaces/quotes a font-family LIST needs.
		if ( ! empty( $attributes[ $k_family ] ) ) {
			$family_safe = sgs_font_family_sanitise( $attributes[ $k_family ] );
			if ( '' !== $family_safe ) {
				$base_decls[] = 'font-family:' . $family_safe . ';';
			}
		} elseif ( $inherit_font_family_when_blank ) {
			// See the $inherit_font_family_when_blank param doc above — an
			// explicit `inherit` on THIS scoped selector contests the
			// property so theme.json's global heading rule no longer wins
			// by default (matches the established convention already live
			// on button/form/label/tabs/audio style.css).
			$base_decls[] = 'font-family:inherit;';
		}
		$weight = sgs_font_weight_value( $attributes[ $k_weight ] ?? '' );
		if ( '' !== $weight ) {
			$base_decls[] = 'font-weight:' . $weight . ';';
		}
		if ( ! empty( $attributes[ $k_style ] ) && in_array( $attributes[ $k_style ], array( 'normal', 'italic' ), true ) ) {
			$base_decls[] = 'font-style:' . $attributes[ $k_style ] . ';';
		}
		$allowed_transforms = array( 'none', 'uppercase', 'lowercase', 'capitalize' );
		if ( ! empty( $attributes[ $k_transform ] ) && in_array( $attributes[ $k_transform ], $allowed_transforms, true ) ) {
			$base_decls[] = 'text-transform:' . $attributes[ $k_transform ] . ';';
		}
		$allowed_decorations = array( 'none', 'underline', 'line-through', 'overline' );
		if ( ! empty( $attributes[ $k_decoration ] ) && in_array( $attributes[ $k_decoration ], $allowed_decorations, true ) ) {
			$base_decls[] = 'text-decoration:' . $attributes[ $k_decoration ] . ';';
		}
		// text-align — a flat scalar here only when the caller does not list the key in
		// $tiered_keys (a tiered key was emitted above with the other per-breakpoint
		// properties), same discipline as font-weight/font-style/text-transform above.
		// Allowlist-validated (brand-strip/render.php:370, heading/render.php
		// precedent) — never interpolated raw.
		// 'start'/'end' added 2026-09-06 -- the RTL-aware logical values, found
		// missing while migrating sgs/label (its own block.json enum already
		// permitted them; this allowlist was the narrower of the two, not the
		// other way round -- widened here rather than narrowing the schema).
		if ( ! $align_tiered && ! empty( $attributes[ $k_align ] ) && is_string( $attributes[ $k_align ] ) && in_array( $attributes[ $k_align ], $allowed_aligns, true ) ) {
			$base_decls[] = 'text-align:' . $attributes[ $k_align ] . ';';
		}
		// text-wrap — flat scalar (no responsive tier), same discipline as the
		// other base-only props above. Added 2026-09-06 as part of the shared
		// TypographyControls redesign: `textWrap` had been emitted by
		// sgs/heading's own render.php alone, so no other block could offer the
		// control even after declaring the attribute. Moving it here makes it a
		// SHARED capability any block gains by declaring `{prefix}TextWrap`.
		//
		// The allowlist is lifted verbatim from heading/render.php's own
		// $allowed_text_wrap so the migration is value-for-value identical —
		// `stable` and `nowrap` included, because the cloning converter can set
		// either on a cloned heading even though the editor picker offers only
		// Wrap / Balance / Pretty / No wrap.
		//
		// ⚠ WordPress core has NO text-wrap block support and no such control
		// (verified against Gutenberg trunk, 2026-09-06), so there is no native
		// emitter this could have delegated to.
		$allowed_wraps = array( 'wrap', 'nowrap', 'balance', 'pretty', 'stable' );
		if ( ! empty( $attributes[ $k_wrap ] ) && in_array( $attributes[ $k_wrap ], $allowed_wraps, true ) ) {
			$base_decls[] = 'text-wrap:' . $attributes[ $k_wrap ] . ';';
		}
		// writing-mode. CSS property name confirmed against WordPress's own
		// style engine (`class-wp-style-engine.php`: 'writingMode' =>
		// property_keys default 'writing-mode'), NOT guessed from the attr name.
		// The allowlist is core's own option set from WritingModeControl:
		// 'horizontal-tb' plus ONE vertical value chosen by text direction —
		// 'vertical-lr' in RTL, 'vertical-rl' otherwise. Both verticals are
		// accepted here because the stored value depends on the locale the
		// client authored in, and a site can switch direction after the fact.
		$allowed_writing_modes = array( 'horizontal-tb', 'vertical-rl', 'vertical-lr' );
		if ( ! empty( $attributes[ $k_writing ] ) && in_array( $attributes[ $k_writing ], $allowed_writing_modes, true ) ) {
			$base_decls[] = 'writing-mode:' . $attributes[ $k_writing ] . ';';
		}
		// column-count. ⚠ The CSS property does NOT match the attribute name:
		// core's style engine maps `textColumns` to `column-count` (verbatim:
		// 'textColumns' => array( 'property_keys' => array( 'default' =>
		// 'column-count' ) )). Emitting `text-columns` would be silently
		// invalid CSS. Range 1-6 mirrors core's MIN_TEXT_COLUMNS /
		// MAX_TEXT_COLUMNS; cast through absint() and clamped rather than
		// interpolated, so a hand-authored out-of-range value cannot reach CSS.
		if ( isset( $attributes[ $k_columns ] ) && '' !== $attributes[ $k_columns ] && is_numeric( $attributes[ $k_columns ] ) ) {
			$columns = absint( $attributes[ $k_columns ] );
			if ( $columns >= 1 && $columns <= 6 ) {
				$base_decls[] = 'column-count:' . $columns . ';';
			}
		}

		// ── text-indent — its OWN rule, on its OWN selector ──────────────────
		//
		// Deliberately NOT part of $base_decls. WordPress scopes paragraph
		// text-indent to an ADJACENT-SIBLING selector, declared in
		// `core/paragraph`'s block.json as the selectors entry
		// `typography.textIndent` = ".wp-block-paragraph + .wp-block-paragraph",
		// and consumed by WP_Theme_JSON's get_feature_declarations_for_node(),
		// which pulls the subfeature OUT of the block node and re-keys it under
		// that selector (it even `unset()`s it so it is not also emitted on the
		// root). The semantic is "indent every paragraph AFTER the first" — the
		// typographic convention — not "indent every paragraph".
		//
		// ⛔ The sibling selector CANNOT be derived as "{$selector} + {$selector}".
		// $selector is uid-scoped to ONE block instance, and two sibling blocks
		// always carry DIFFERENT uids, so that compound would match nothing,
		// ever — a rule indistinguishable from an absent one. The caller must
		// therefore supply a selector whose LEFT side is the block's shared
		// class and whose RIGHT side is this instance's scope — for sgs/text
		// that is ".wp-block-sgs-text + {$scope}",
		// which keeps the "follows a sibling of the same block type" meaning
		// while staying scoped to the instance the client is editing.
		//
		// With no selector supplied, nothing is emitted (see the @param note).
		if ( '' !== $indent_sibling_selector && isset( $attributes[ $k_indent ] ) && '' !== $attributes[ $k_indent ] ) {
			$indent_safe = sgs_css_length_value( $attributes[ $k_indent ] );
			if ( '' !== $indent_safe ) {
				$css .= $indent_sibling_selector . '{text-indent:' . $indent_safe . ';}';
			}
		}

		// Outline colour — solid only (`-webkit-text-stroke-color` takes no
		// gradient), painted through sgs_colour_value() so a palette slug or any
		// colour the client picked survives. Hover rides the shared touch-safe
		// pair; both states are optional.
		$stroke_colour = isset( $attributes[ $k_stroke_col ] ) ? sgs_colour_value( (string) $attributes[ $k_stroke_col ] ) : '';
		if ( '' !== $stroke_colour ) {
			$base_decls[] = '-webkit-text-stroke-color:' . $stroke_colour . ';';
		}

		// Number style — a short allowlist of figure keywords (tabular figures keep a changing number's digits
		// the same width). Flat scalar, no responsive tier. An unset or off-list value prints nothing.
		$numeric = sgs_font_variant_numeric_value( $attributes[ $k_numeric ] ?? '' );
		if ( '' !== $numeric ) {
			$base_decls[] = 'font-variant-numeric:' . $numeric . ';';
		}

		// Text shadow — X Y BLUR layers plus an optional colour, composed by sgs_text_shadow_value().
		$text_shadow = sgs_text_shadow_value(
			isset( $attributes[ $k_shadow ] ) ? (string) $attributes[ $k_shadow ] : '',
			isset( $attributes[ $k_shadow_col ] ) ? (string) $attributes[ $k_shadow_col ] : ''
		);
		if ( '' !== $text_shadow ) {
			$base_decls[] = 'text-shadow:' . $text_shadow . ';';
		}

		if ( ! empty( $base_decls ) ) {
			// Prepend so base-only props sit before the responsive rules — same
			// computed result either way (disjoint properties, same selector).
			$css = $selector . '{' . implode( '', $base_decls ) . '}' . $css;
		}

		$stroke_hover = isset( $attributes[ $k_stroke_hov ] ) ? sgs_colour_value( (string) $attributes[ $k_stroke_hov ] ) : '';
		if ( '' !== $stroke_hover ) {
			$css .= sgs_hover_state_rules( $selector, '-webkit-text-stroke-color:' . $stroke_hover . ';' );
		}

		// Text shadow hover — the same layers repainted in the hover colour (resolved by sgs_text_shadow_value() through sgs_colour_value(); a colour on a layer of its own wins).
		if ( '' !== $text_shadow && 'none' !== $text_shadow && ! empty( $attributes[ $k_shadow_hov ] ) ) {
			$hover_shadow = sgs_text_shadow_value( (string) $attributes[ $k_shadow ], (string) $attributes[ $k_shadow_hov ] );
			if ( '' !== $hover_shadow ) {
				$css .= sgs_hover_state_rules( $selector, 'text-shadow:' . $hover_shadow . ';' );
			}
		}

		return $css;
	}
}

if ( ! function_exists( 'sgs_link_colour_css' ) ) {
	/**
	 * Two-state, flat-or-gradient LINK colour for a RichText field whose
	 * `allowedFormats` permits `core/link` — a linked selection and the
	 * surrounding plain text coexist in the same field, so they need
	 * independent colours (Task 3, 2026-09-07). Scoped to `{$selector} a` so
	 * it overrides the field's own text colour ONLY where a link actually
	 * exists.
	 *
	 * Gradient support added same day (Task 3 addendum, Bean-approved design
	 * call) — mirrors the standard text-colour trio
	 * (`sgs_resolve_text_colour_or_gradient()` -> `sgs_text_colour_decl()` ->
	 * `sgs_text_colour_gradient_fallback_rule()`) for BOTH states, reading
	 * `{prefix}LinkColourGradient` / `{prefix}LinkColourHoverGradient`
	 * siblings when a caller declares them. A caller that never declares the
	 * Gradient attrs (isset() false -> '' -> resolves to the flat value) gets
	 * byte-identical output to the pre-gradient version — fully backward
	 * compatible, no per-caller opt-in needed.
	 *
	 * GROUND-TRUTH: source=file evidence=confirmed against
	 * includes/helpers-hover-state.php's sgs_hover_state_rules() signature
	 * and src/components/SgsColourPanel.js's row/state shape before wiring
	 * this helper to either.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $prefix     Attribute prefix ('' | 'desc' | 'attribution' | …).
	 * @param string $selector   Fully-formed, already-safe CSS selector for the
	 *                           RichText field's own element (NOT the `a` itself).
	 * @return string CSS text; '' when nothing is set.
	 */
	function sgs_link_colour_css( array $attributes, $prefix, $selector ) {
		$k_colour       = sgs_typography_attr( $prefix, 'LinkColour' );
		$k_gradient     = sgs_typography_attr( $prefix, 'LinkColourGradient' );
		$k_hover        = sgs_typography_attr( $prefix, 'LinkColourHover' );
		$k_hover_grad   = sgs_typography_attr( $prefix, 'LinkColourHoverGradient' );

		$colour     = isset( $attributes[ $k_colour ] ) ? (string) $attributes[ $k_colour ] : '';
		$gradient   = isset( $attributes[ $k_gradient ] ) ? (string) $attributes[ $k_gradient ] : '';
		$hover      = isset( $attributes[ $k_hover ] ) ? (string) $attributes[ $k_hover ] : '';
		$hover_grad = isset( $attributes[ $k_hover_grad ] ) ? (string) $attributes[ $k_hover_grad ] : '';

		$effective       = sgs_resolve_text_colour_or_gradient( $colour, $gradient );
		$hover_effective = sgs_resolve_text_colour_or_gradient( $hover, $hover_grad );

		if ( '' === $effective && '' === $hover_effective ) {
			return '';
		}

		$link_selector = $selector . ' a';
		$css           = '';

		$decl = sgs_text_colour_decl( $effective );
		if ( '' !== $decl ) {
			$css .= $link_selector . '{' . $decl . ';}';
			$css .= sgs_text_colour_gradient_fallback_rule( $link_selector, $effective );
		}

		$hover_decl = sgs_text_colour_decl( $hover_effective );
		if ( '' !== $hover_decl ) {
			$css .= sgs_hover_state_rules( $link_selector, $hover_decl );
			$css .= sgs_text_colour_gradient_fallback_rule( $link_selector . ':hover', $hover_effective );
		}

		return $css;
	}
}

if ( ! function_exists( 'sgs_link_weight_css' ) ) {
	/**
	 * CSS for the font weight of the links inside a text field.
	 *
	 * Same selector contract as `sgs_link_colour_css()`: `$selector` is the RichText element, and the rule
	 * suffixes ` a` onto it.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $attr       The block's own attribute name holding the weight (e.g. 'linkFontWeight').
	 * @param string $selector   Fully-formed, already-safe selector of the element holding the links.
	 * @return string CSS text; '' when no weight is set.
	 */
	function sgs_link_weight_css( array $attributes, $attr, $selector ) {
		$weight = sgs_font_weight_value( $attributes[ $attr ] ?? '' );
		if ( '' === $weight || '' === trim( (string) $selector ) ) {
			return '';
		}
		return $selector . ' a{font-weight:' . $weight . ';}';
	}
}
