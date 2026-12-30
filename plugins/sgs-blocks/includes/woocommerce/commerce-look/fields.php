<?php
/**
 * Cart and Checkout look: the form fields.
 *
 * The fill and shadow come from the form's own helper (`includes/forms/field-own-style.php::field_own_style_css`) with
 * WooCommerce's controls as the field selector, so the same code paints a form field and a checkout field; the border
 * (width, style, colour, hover colour, corner radius) is painted here by the shared assembler. This file adds what that
 * helper does not own: padding, minimum height, text colour and typography, and the label above the field.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

use function SGS\Blocks\Forms\field_own_style_css;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/selectors.php';
require_once dirname( __DIR__, 2 ) . '/forms/field-own-style.php';

/**
 * The selector list of every WooCommerce form control on the block.
 *
 * @param string $block 'cart' or 'checkout'.
 * @param string $root  Scope selector.
 * @param string   $tail   Text appended to each selector (a pseudo-class).
 * @param string[] $except Control rows left out.
 * @return string
 */
function sgs_commerce_look_field_controls( string $block, string $root, string $tail = '', array $except = array() ): string {
	$parts = array();
	foreach ( array_diff( array( 'field_text', 'field_select', 'field_textarea' ), $except ) as $row ) {
		$one = sgs_commerce_look_selector( $row, $block, $root, $tail );
		if ( '' !== $one ) {
			$parts[] = $one;
		}
	}
	return implode( ',', $parts );
}

/**
 * The form switches, which need no field look. The guest checkout line is hidden from view only (the email field describes
 * itself by it). The Country drop-down hides only while it offers one country, as in a shop that sells to one; its value still
 * submits. Two address columns on phones lay the fields as WooCommerce does on wider screens: names, town, county, postcode
 * and phone in pairs, everything else full width.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' when no switch is set.
 */
function sgs_commerce_look_field_switches_css( array $attrs, string $block, string $root ): string {
	$css    = '';
	$notice = sgs_commerce_look_selector( 'guest_notice', $block, $root );
	if ( ! empty( $attrs['sgsGuestNoticeHidden'] ) && '' !== $notice ) {
		$css .= $notice . '{' . sgs_commerce_look_visually_hidden_decls() . '}';
	}
	$country = sgs_commerce_look_selector( 'country_field', $block, $root, ':not(:has(option:not([disabled]) ~ option:not([disabled])))' );
	if ( ! empty( $attrs['sgsCountryHidden'] ) && '' !== $country ) {
		$css .= $country . '{display:none;}';
	}
	if ( 2 !== (int) ( $attrs['sgsAddressColumnsMobile'] ?? 0 ) || '' === sgs_commerce_look_selector( 'address_split', $block, $root ) ) {
		return $css;
	}
	$rules = array(
		''     => array_merge( array( 'display:flex', 'flex-wrap:wrap', 'justify-content:space-between' ), empty( $attrs['sgsAddressFormColumnGap'] ) ? array( 'column-gap:12px' ) : array() ),
		' > *' => array( 'box-sizing:border-box', 'flex:0 0 100%', 'min-width:0' ),
		' > :is(.wc-block-components-text-input,.wc-block-components-state-input):not([class*="__address_"],[class*="__company"])' => array( 'flex:1 0 calc(50% - 12px)' ),
	);
	foreach ( $rules as $tail => $decls ) {
		$css .= sgs_emit_tier_decls(
			sgs_commerce_look_selector( 'address_split', $block, $root, $tail ),
			array(
				'desktop' => array(),
				'tablet'  => array(),
				'mobile'  => $decls,
			)
		);
	}
	return $css;
}

/**
 * The field rules for one block.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector (`.sgs-commerce-look-<hex>`).
 * @return string CSS text; '' when no field setting is set.
 */
function sgs_commerce_look_fields_css( array $attrs, string $block, string $root ): string {
	$switches = sgs_commerce_look_field_switches_css( $attrs, $block, $root );
	if ( ! sgs_commerce_look_has_any( $attrs, array( 'sgsField' ) ) ) {
		return $switches;
	}
	$controls = sgs_commerce_look_field_controls( $block, $root );
	if ( '' === $controls ) {
		return $switches;
	}

	// Fill and shadow come from the form's own helper, under the form's `field*` names (the roster's `sgsField*` without the
	// `sgs`). The border is painted below by the assembler under the roster's own names.
	$own = array_filter(
		array(
			'fieldBackground'   => $attrs['sgsFieldBackground'] ?? null,
			'fieldShadow'       => $attrs['sgsFieldShadow'] ?? null,
			'fieldShadowColour' => $attrs['sgsFieldShadowColour'] ?? null,
		),
		static fn( $value ): bool => null !== $value
	);
	$css = field_own_style_css( $own, ltrim( $root, '.' ), $controls );

	// Padding, minimum height, text colour and typography share the control's rule.
	$extra  = array();
	$colour = sgs_colour_value( (string) ( $attrs['sgsFieldColour'] ?? '' ) );
	if ( '' !== $colour ) {
		$extra[] = 'color:' . $colour;
	}
	$min_height = sgs_css_single_length_value( (string) ( $attrs['sgsFieldMinHeight'] ?? '' ) );
	if ( '' !== $min_height ) {
		$extra[] = 'min-height:' . $min_height;
	}
	if ( array() !== $extra ) {
		$css .= $controls . '{' . implode( ';', $extra ) . ';}';
	}
	// A select's label always floats over it (it always shows a value), so with the label floating the select takes only the
	// padding's sides (sgs_commerce_look_active_padding_css) and keeps WooCommerce's room above its value for the label.
	$floating = 'above' !== ( $attrs['sgsFieldLabelPosition'] ?? '' );
	$padded   = $floating ? sgs_commerce_look_field_controls( $block, $root, '', array( 'field_select' ) ) : $controls;
	$wrapper  = (string) ( sgs_commerce_look_selector_table()['field_text']['label_room'] ?? '' );
	$css     .= sgs_commerce_look_field_padding_css( $attrs, $attrs['sgsFieldPadding'] ?? null, $padded, $wrapper );
	$css .= (string) sgs_typography_css_rule( $attrs, 'sgsField', $controls );
	$css .= sgs_commerce_look_active_padding_css( $attrs, $block, $root );

	// The border: width, style, resting and hover colour and corners, per device, from the shared assembler. The resting colour
	// is also kept in `--sgs-field-edge-colour` for the focus state (theme woocommerce.css holds the border at it).
	$border = sgs_border_element_decls(
		$attrs,
		'sgsField',
		$controls,
		array(
			'colour' => array(
				'base'  => 'sgsFieldBorderColour',
				'hover' => 'sgsFieldBorderColourHover',
			),
		)
	);
	// The resting colour, kept on the block root and on the controls for the focus state, where the border prints one.
	$prints = preg_grep( '/^border-(?:(?:top|right|bottom|left)-)?color:/', array_merge( $border['base'], $border['tablet'], $border['mobile'] ) );
	$edge   = \SGS\Blocks\Forms\field_edge_colour( $prints ? $attrs : array(), 'sgsField' );
	$css   .= sgs_emit_tier_decls( $root, $edge );
	$css   .= sgs_emit_tier_decls(
		$controls,
		array(
			'desktop' => array_merge( $edge['desktop'], $border['base'] ),
			'tablet'  => array_merge( $edge['tablet'], $border['tablet'] ),
			'mobile'  => array_merge( $edge['mobile'], $border['mobile'] ),
		)
	);
	$css .= implode( '', $border['rules'] );
	$css .= sgs_hover_state_rules( $controls, implode( ';', $border['hover'] ), ':focus-visible' );
	$css .= sgs_commerce_look_typing_css( $block, $root, $colour, $border );

	$css .= sgs_commerce_look_label_position_css( $attrs, $block, $root );
	return $switches . $css . sgs_commerce_look_select_space_css( $attrs, $block, $root );
}

/**
 * The field's own text colour and frame width and style on the box being typed in. WooCommerce paints a focused box with a
 * heavier rule of its own (dark words, a thinner frame), so the resting box's rules do not reach it. The theme holds the
 * frame's colour there through `--sgs-field-edge-colour`.
 *
 * @param string                  $block  'cart' or 'checkout'.
 * @param string                  $root   Scope selector.
 * @param string                  $colour The text colour; '' when unset.
 * @param array<string, string[]> $border The field border's declarations: `base`, `tablet` and `mobile`.
 * @return string CSS text; '' without a colour, width or style.
 */
function sgs_commerce_look_typing_css( string $block, string $root, string $colour, array $border ): string {
	$selector = implode(
		',',
		array_filter(
			array(
				sgs_commerce_look_selector( 'field_text_active', $block, $root, ':focus' ),
				sgs_commerce_look_selector( 'field_text_active_basket', $block, $root, ':focus' ),
				// The scope class twice: a select's and a textarea's own selectors are one class long.
				sgs_commerce_look_selector( 'field_select', $block, $root . $root, ':focus' ),
				sgs_commerce_look_selector( 'field_textarea', $block, $root . $root, ':focus' ),
			)
		)
	);
	if ( '' === $selector ) {
		return '';
	}
	$frame = static fn( array $decls ): array => array_values( preg_grep( '/^border-(?:(?:top|right|bottom|left)-)?(?:width|style):/', $decls ) );
	$css   = '' === $colour ? '' : $selector . '{color:' . $colour . ';}';
	return $css . sgs_emit_tier_decls(
		$selector,
		array(
			'desktop' => $frame( $border['base'] ),
			'tablet'  => $frame( $border['tablet'] ),
			'mobile'  => $frame( $border['mobile'] ),
		)
	);
}

/**
 * The space below a step's select and its "Add apartment" link. `sgsFieldInStepMargin` is painted on the text fields; a draft that
 * spaces its fields from below (a bottom value) needs the same space under the other two lines of the form, which WooCommerce
 * spaces from above only. Without a bottom value nothing prints.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text.
 */
function sgs_commerce_look_select_space_css( array $attrs, string $block, string $root ): string {
	$margin   = is_array( $attrs['sgsFieldInStepMargin'] ?? null ) ? $attrs['sgsFieldInStepMargin'] : array();
	$below    = array_filter( array_map( static fn( $box ) => is_array( $box ) ? ( $box['bottom'] ?? null ) : null, $margin ), static fn( $value ): bool => null !== $value && '' !== $value );
	$selector = sgs_commerce_look_selector( 'select_in_step', $block, $root );
	return '' === $selector || array() === $below ? '' : sgs_emit_responsive_css( $selector, array( array( 'value' => $below, 'css' => 'margin-bottom', 'unit_default' => 'px' ) ) );
}

/**
 * The label layouts. WooCommerce floats the label inside the field; `above` lays it out as a block over the field, and
 * `placeholder` shows a text field's label inside the empty box only (screen readers keep it once the box is filled; a
 * drop-down's label stays as it floats). `floating` (and unset) prints nothing, so WooCommerce's own behaviour stays.
 * Above, the space between the label and its box is `sgsFieldWrapGap` where set (the column's gap), and the label's own
 * bottom margin only stands in for it on a device with none.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' unless the position is `above` or `placeholder`.
 */
function sgs_commerce_look_label_position_css( array $attrs, string $block, string $root ): string {
	if ( 'placeholder' === ( $attrs['sgsFieldLabelPosition'] ?? '' ) ) {
		// A label coloured by its own setting is drawn in that colour: the draft's placeholder colour is already the faded one.
		return sgs_commerce_look_label_as_placeholder_css( 'field_box', $block, $root, '', '' === (string) ( $attrs['sgsFieldLabelColour'] ?? '' ) );
	}
	if ( 'above' !== ( $attrs['sgsFieldLabelPosition'] ?? '' ) ) {
		return '';
	}
	$wrap  = sgs_commerce_look_selector( 'field_wrap', $block, $root );
	$label = implode( ',', array_filter( array( sgs_commerce_look_selector( 'field_label', $block, $root ), sgs_commerce_look_selector( 'field_label_active', $block, $root ) ) ) );
	$input = sgs_commerce_look_field_controls( $block, $root );
	if ( '' === $wrap || '' === $label ) {
		return '';
	}
	$css = $wrap . '{display:flex;flex-direction:column;}'
		. $label . '{position:static;order:-1;transform:none;max-width:none;margin-bottom:0.4em;}';
	$css .= sgs_emit_responsive_css(
		$label,
		array(
			array(
				'value'     => is_array( $attrs['sgsFieldWrapGap'] ?? null ) ? $attrs['sgsFieldWrapGap'] : null,
				'css'       => 'margin-bottom',
				'transform' => static fn( $value ): ?string => null === $value || '' === $value ? null : '0',
			),
		)
	);
	// WooCommerce pads the top of the field to make room for the floating label; with the label above, the field
	// takes the same padding as its bottom edge on all sides unless the padding setting is set.
	if ( ! isset( $attrs['sgsFieldPadding'] ) && '' !== $input ) {
		$css .= $input . '{padding-block-start:8px;}';
	}
	// In the code row the label adds to the height of its box, so the box is as tall as the two together (its height setting is the
	// input's) and the Apply button lines up with the input.
	$code = sgs_commerce_look_selector( 'coupon_input_box', $block, $root . $root . $root . $root );
	$row  = sgs_commerce_look_selector( 'coupon_form', $block, $root );
	if ( '' !== $code && '' !== $row ) {
		$css .= $code . '{height:auto;}' . $row . '{align-items:flex-end;}';
	}
	return $css . sgs_commerce_look_select_above_css( $block, $root, '' !== sgs_colour_value( (string) ( $attrs['sgsFieldBackground'] ?? '' ) ) );
}

/**
 * A select with its label above. WooCommerce centres the select's arrow on the box that holds the label and the
 * select (`top:50%`), so once the label sits above the select the arrow lands on the label's edge. The box becomes a
 * one-column grid, the label its first row and the select and arrow its second: an absolutely placed child with a
 * grid row takes that row as its containing block, so the arrow centres on the select again. The select keeps room
 * for the arrow at its end (WooCommerce draws the 24px arrow 12px in from the edge). WooCommerce paints the field's white on
 * the box, which would now run behind the label too, so the white moves to the select; the fill setting replaces it there.
 *
 * @param string $block  'cart' or 'checkout'.
 * @param string $root   Scope selector.
 * @param bool   $filled Whether the fill setting paints the select.
 * @return string CSS text; '' on a block with no select.
 */
function sgs_commerce_look_select_above_css( string $block, string $root, bool $filled ): string {
	$box    = sgs_commerce_look_selector( 'field_select_container', $block, $root );
	$label  = sgs_commerce_look_selector( 'field_select_label', $block, $root );
	$select = sgs_commerce_look_selector( 'field_select', $block, $root );
	$arrow  = sgs_commerce_look_selector( 'field_select_expand', $block, $root );
	if ( '' === $box || '' === $label || '' === $select || '' === $arrow ) {
		return '';
	}
	// WooCommerce re-pads a focused select with a (0,3,0) rule, so the end room leads with the scope class three times
	// (0,4,0) and holds in every state without a state selector of its own.
	$room = sgs_commerce_look_selector( 'field_select', $block, $root . $root . $root );
	return $box . '{display:grid;grid-template-columns:minmax(0,1fr);background:none;}'
		. $label . '{grid-row:1;grid-column:1;}'
		. $select . '{grid-row:2;grid-column:1;' . ( $filled ? '' : 'background-color:#fff;' ) . '}'
		. $room . '{padding-inline-end:40px;}'
		. $arrow . '{grid-row:2;grid-column:1;}';
}

/**
 * The side padding of a field whose label floats over it: a text field that is focused or holds text, and, while the label
 * floats (the label position is not `above`), every select, which always shows a value under its label. WooCommerce pads such
 * a field more above (room for the floated label) and 9px at each side, with a rule that outranks the field's own padding, so
 * the left and right values of the padding setting are printed on that state; the top and bottom stay WooCommerce's, which
 * keep the label clear of the text. A select given the whole padding drew its value under its label (Country/Region over
 * United Kingdom on a 0 14px padding).
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' when the padding sets no side or the block has no such row.
 */
function sgs_commerce_look_active_padding_css( array $attrs, string $block, string $root ): string {
	$padding = $attrs['sgsFieldPadding'] ?? null;
	if ( ! is_array( $padding ) ) {
		return '';
	}
	$sides = array();
	foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
		$box = is_array( $padding[ $tier ] ?? null ) ? array_intersect_key( $padding[ $tier ], array( 'right' => true, 'left' => true ) ) : array();
		$box = array_filter( $box, static fn( $value ): bool => '' !== $value && null !== $value );
		if ( array() !== $box ) {
			$sides[ $tier ] = $box;
		}
	}
	if ( array() === $sides ) {
		return '';
	}
	$css = '';
	$selectors = array( sgs_commerce_look_selector( 'field_text_active', $block, $root, '' ), sgs_commerce_look_selector( 'field_text_active', $block, $root, ':focus' ) );
	if ( 'above' !== ( $attrs['sgsFieldLabelPosition'] ?? '' ) ) {
		array_push( $selectors, sgs_commerce_look_selector( 'field_select', $block, $root ), sgs_commerce_look_selector( 'field_select', $block, $root, ':focus' ) );
	}
	foreach ( $selectors as $selector ) {
		if ( '' !== $selector ) {
			$css .= sgs_emit_responsive_css( $selector, array( array( 'value' => $sides, 'css' => 'padding', 'box' => true, 'unit_default' => 'px' ) ) );
		}
	}
	// The floating label stands where the text starts: WooCommerce places it 10px in, its own 9px padding and the field's 1px border.
	$label = sgs_commerce_look_selector( 'field_label', $block, $root . $root );
	$start = array_filter( array_map( static fn( array $box ) => $box['left'] ?? null, $sides ), static fn( $value ): bool => null !== $value );
	if ( 'above' !== ( $attrs['sgsFieldLabelPosition'] ?? '' ) && '' !== $label && array() !== $start ) {
		$css .= sgs_emit_responsive_css(
			$label,
			array(
				array(
					'value'     => $start,
					'css'       => 'left',
					'transform' => static function ( $raw ) {
						$length = sgs_css_single_length_value( is_numeric( $raw ) ? $raw . 'px' : (string) $raw );
						return '' === $length ? null : 'calc(' . $length . ' + 1px)';
					},
				),
			)
		);
	}
	return $css;
}

/**
 * The helper line under the Checkout's create-account tick box (`sgsCheckoutStrings.createAccountNote`): drawn inside the
 * box's label, on a line of its own (in the label's line height), smaller and muted until the `account_note` row's settings say otherwise.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' without the setting or on the cart.
 */
function sgs_commerce_look_account_note_css( array $attrs, string $block, string $root ): string {
	$strings  = $attrs['sgsCheckoutStrings'] ?? null;
	$selector = sgs_commerce_look_selector( 'account_note', $block, $root );
	if ( '' === $selector || ! is_array( $strings ) ) {
		return '';
	}
	$text = trim( str_replace( array( "\r", "\n", "\t" ), ' ', wp_specialchars_decode( wp_strip_all_tags( (string) ( $strings['createAccountNote'] ?? '' ) ), ENT_QUOTES ) ) );
	if ( '' === $text ) {
		return '';
	}
	// Anything that could end the CSS string, the rule or the style element is written as a CSS code point.
	$text = (string) preg_replace_callback(
		'/[^\p{L}\p{M}\p{N} .,:!?\x{2019}\x{2013}\x{2014}\'()&%£€+-]/u',
		static fn( array $found ): string => '\\' . dechex( (int) mb_ord( $found[0] ) ) . ' ',
		mb_substr( $text, 0, 200 )
	);
	return $selector . '{content:"' . $text . '";display:block;font-size:0.875em;font-weight:400;color:var(--wp--preset--color--text-muted,currentColor);}';
}
