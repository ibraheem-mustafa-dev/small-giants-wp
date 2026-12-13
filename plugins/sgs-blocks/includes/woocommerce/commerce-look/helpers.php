<?php
/**
 * Shared builders for the Cart and Checkout look settings: a card, a text style, and the set-attribute filter.
 *
 * Every rule is built from the framework helpers (sgs_fill_decls, sgs_border_element_decls, sgs_shadow_decls,
 * sgs_typography_css_rule, sgs_emit_responsive_css, sgs_emit_tier_decls); this file only chooses which attribute
 * names to hand them. Breakpoints come from SGS_Breakpoints through those helpers, never from a literal here.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 2 ) . '/render-helpers.php';

/**
 * The attributes of a block that carry a value, keyed as stored. An unset attribute (absent, '', null, an empty
 * array) is dropped, so a block with no setting reduces to an empty array and prints nothing.
 *
 * @param array<string, mixed> $attrs Stored block attributes.
 * @return array<string, mixed> The sgs* attributes that are set.
 */
function sgs_commerce_look_set_attrs( array $attrs ): array {
	$set = array();
	foreach ( $attrs as $name => $value ) {
		if ( ! is_string( $name ) || 0 !== strpos( $name, 'sgs' ) ) {
			continue;
		}
		if ( '' === $value || null === $value || false === $value || array() === $value ) {
			continue;
		}
		$set[ $name ] = $value;
	}
	return $set;
}

/**
 * Whether any attribute whose name starts with one of the prefixes is set.
 *
 * @param array<string, mixed> $attrs    Set attributes.
 * @param string[]             $prefixes Name prefixes (for example `sgsItem`).
 * @return bool
 */
function sgs_commerce_look_has_any( array $attrs, array $prefixes ): bool {
	foreach ( array_keys( $attrs ) as $name ) {
		foreach ( $prefixes as $prefix ) {
			if ( 0 === strpos( (string) $name, $prefix ) ) {
				return true;
			}
		}
	}
	return false;
}

/**
 * One card's rules: fill, border (per-device width and corner radius, and the hover colour), shadow and per-device padding.
 *
 * The border declarations arrive already built: the caller reads each card's border through
 * sgs_border_element_decls() with a literal prefix and colour map (the border gates read those literals) and prints
 * the per-device border lists itself (cards.php::sgs_commerce_look_border_tiers).
 *
 * @param array<string, mixed> $attrs    Set attributes.
 * @param string               $prefix   Attribute prefix (`sgsItem`, `sgsSummary`, ...).
 * @param string               $selector Scoped selector list of the card.
 * @param array                $border   The card's sgs_border_element_decls() result.
 * @return string CSS text; '' when nothing is set or the selector is empty.
 */
function sgs_commerce_look_card_css( array $attrs, string $prefix, string $selector, array $border ): string {
	if ( '' === $selector ) {
		return '';
	}
	$decls  = sgs_fill_decls( $attrs, array( 'base' => $prefix . 'Background' ) )['normal'];
	$shadow = sgs_shadow_decls(
		$attrs,
		array(
			'base'   => $prefix . 'Shadow',
			'colour' => $prefix . 'ShadowColour',
		)
	);
	$decls  = array_merge( $decls, $border['base'], $shadow['normal'] );

	$css  = array() === $decls ? '' : $selector . '{' . implode( ';', $decls ) . ';}';
	$css .= implode( '', $border['rules'] );
	// A card's hover colour also shows while a control inside it has keyboard focus.
	$css .= sgs_hover_state_rules( $selector, implode( ';', $border['hover'] ), ':focus-within' );
	$css .= sgs_emit_responsive_css(
		$selector,
		array(
			array(
				'value'        => $attrs[ $prefix . 'Padding' ] ?? null,
				'css'          => 'padding',
				'box'          => true,
				'unit_default' => 'px',
			),
		)
	);
	return $css;
}

/**
 * A word or short phrase as a quoted CSS string for a `content` declaration: tags and control characters removed, and the
 * backslash, quote, braces, semicolon and angle brackets that could end the string or the style block left out, at most 40 characters.
 *
 * @param string $text The stored words.
 * @return string The quoted string, or '' when nothing is left.
 */
function sgs_commerce_look_css_string( string $text ): string {
	$text = trim( preg_replace( '/[\x00-\x1F\x7F<>"\\\\{};]+/u', '', strip_tags( $text ) ) ?? '' );
	$text = function_exists( 'mb_substr' ) ? mb_substr( $text, 0, 40 ) : substr( $text, 0, 40 );
	return '' === $text ? '' : '"' . $text . '"';
}

/**
 * One text style's rules: the typography set under the prefix and its colour.
 *
 * @param array<string, mixed> $attrs    Set attributes.
 * @param string               $prefix   Attribute prefix (`sgsStepTitle`, ...).
 * @param string               $selector Scoped selector list of the text.
 * @return string CSS text; '' when nothing is set or the selector is empty.
 */
function sgs_commerce_look_text_css( array $attrs, string $prefix, string $selector ): string {
	if ( '' === $selector ) {
		return '';
	}
	$css    = (string) sgs_typography_css_rule( $attrs, $prefix, $selector );
	$colour = sgs_colour_value( (string) ( $attrs[ $prefix . 'Colour' ] ?? '' ) );
	if ( '' !== $colour ) {
		$css .= $selector . '{color:' . $colour . ';}';
	}
	return $css;
}
