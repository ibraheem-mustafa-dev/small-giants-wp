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

/**
 * The declarations that hide an element from view and leave it for screen readers (and, for a field, its value in the form).
 *
 * @return string CSS declarations.
 */
function sgs_commerce_look_visually_hidden_decls(): string {
	return 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);clip-path:inset(50%);white-space:nowrap;border:0;';
}

/**
 * A field's label drawn as its placeholder: the words sit inside the empty box, also while it has focus, and are hidden
 * from view once it holds a value (screen readers keep them). The label and the input share one grid cell, so the words
 * stay centred on the input whatever is printed under it. WooCommerce's fields keep their `value` attribute in step with
 * what is typed, which is what tells an empty box from a filled one.
 *
 * @param string $row   Row id of the field's wrapper in the selector table.
 * @param string $block 'cart' or 'checkout'.
 * @param string $root  Scope selector, repeated as often as the rules need.
 * @param string $only  Compound selector narrowing the wrapper.
 * @param bool   $faded Whether the words are faded to read as a placeholder; false when the label has a colour of its own.
 * @return string CSS text; '' when the row does not apply to the block.
 */
function sgs_commerce_look_label_as_placeholder_css( string $row, string $block, string $root, string $only = '', bool $faded = true ): string {
	$wrap = sgs_commerce_look_selector( $row, $block, $root, $only );
	if ( '' === $wrap ) {
		return '';
	}
	return $wrap . '{display:grid;grid-template-columns:minmax(0,1fr);}'
		. sgs_commerce_look_selector( $row, $block, $root, $only . ' > input' ) . '{grid-area:1/1;padding-top:0;padding-bottom:0;}'
		. sgs_commerce_look_selector( $row, $block, $root, $only . ' > label' )
		. '{grid-area:1/1;align-self:center;position:static;transform:none;margin:0;max-width:none;padding-inline:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;pointer-events:none;z-index:1;opacity:' . ( $faded ? '0.75' : '1' ) . ';}'
		. sgs_commerce_look_selector( $row, $block, $root, $only . ':has(> input:not([value=""])) > label' )
		. '{' . sgs_commerce_look_visually_hidden_decls() . '}';
}

/**
 * A field's padding, split round its floating label: WooCommerce pads a filled or focused field so the label can sit above the
 * value, and a zero top or bottom would take that room. Such a side prints on resting fields only; everything else prints as set.
 *
 * @param array<string, mixed> $attrs    Block attributes.
 * @param mixed                $value    The padding tier object.
 * @param string               $selector The field selector list.
 * @param string               $wrapper  The wrapper WooCommerce marks `is-active`, as the selectors write it (the row's `label_room`); '' for none.
 * @return string CSS text.
 */
function sgs_commerce_look_field_padding_css( array $attrs, $value, string $selector, string $wrapper ): string {
	$held = array();
	if ( '' !== $wrapper && is_array( $value ) && ! in_array( $attrs['sgsFieldLabelPosition'] ?? '', array( 'above', 'placeholder' ), true ) ) {
		foreach ( array( 'top', 'bottom' ) as $side ) {
			foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
				if ( preg_match( '/^0*\.?0+[a-z%]*$/i', (string) ( $value[ $tier ][ $side ] ?? '' ) ) ) {
					$held[] = $side;
					break;
				}
			}
		}
	}
	$resting = array();
	foreach ( $held as $side ) {
		foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
			if ( isset( $value[ $tier ][ $side ] ) ) {
				$resting[ $tier ][ $side ] = $value[ $tier ][ $side ];
				unset( $value[ $tier ][ $side ] );
			}
		}
	}
	$print = static function ( $box, string $on ): string {
		return sgs_emit_responsive_css(
			$on,
			array(
				array(
					'value'        => $box,
					'css'          => 'padding',
					'box'          => true,
					'unit_default' => 'px',
				),
			)
		);
	};
	if ( array() === $resting ) {
		return $print( $value, $selector );
	}
	// `:where()` adds no specificity, so the two halves rank as one rule.
	$inactive = array();
	foreach ( explode( ',', $selector ) as $one ) {
		$marked     = str_replace( $wrapper . ' ', $wrapper . ':where(:not(.is-active)) ', $one );
		$inactive[] = $marked === $one ? $one : $marked . ':where(:not(:-webkit-autofill))';
	}
	return $print( $value, $selector ) . $print( $resting, implode( ',', $inactive ) );
}
