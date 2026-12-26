<?php
/**
 * Cart and Checkout look: the payment option group (the outline WooCommerce draws round a whole group of options, and
 * the gap between option cards), the column the delivery options stand in, the coupon section (its padding, the height of its code box and Apply button, and its label text),
 * the wallet divider (its two lines and the gap round its text) and the space below the delivery cards.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 2 ) . '/helpers-tiered-border.php';
require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/selectors.php';

/**
 * The space under the delivery options' step. It is one step's own margin, so the writer prints it after the table,
 * whose row for every step sets the same property at the same weight.
 *
 * @param array<string, mixed> $attrs Block attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope class selector.
 * @return string CSS text.
 */
function sgs_commerce_look_delivery_step_css( array $attrs, string $block, string $root ): string {
	$step = sgs_commerce_look_selector( 'delivery_step', $block, $root );
	return '' === $step ? '' : sgs_emit_responsive_css(
		$step,
		array(
			array(
				'value'        => $attrs['sgsDeliveryGap'] ?? null,
				'css'          => 'margin-bottom',
				'unit_default' => 'px',
			),
		)
	);
}

/**
 * The rules for the payment option group and the coupon panel.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' when none of the settings is set.
 */
function sgs_commerce_look_payment_coupon_css( array $attrs, string $block, string $root ): string {
	$css     = '';
	$outline = sgs_commerce_look_selector( 'option_group_outline', $block, $root );
	if ( '' !== $outline ) {
		$css .= sgs_emit_responsive_css( $outline, sgs_tiered_border_specs( $attrs['sgsOptionGroupOutline'] ?? array(), 'border' ) );
	}
	$option = sgs_commerce_look_selector( 'payment_option', $block, $root );
	if ( '' !== $option ) {
		$css .= sgs_emit_responsive_css( $option, array( array( 'value' => $attrs['sgsOptionGap'] ?? null, 'css' => 'margin-bottom', 'unit_default' => 'px' ) ) );
	}
	// WooCommerce lays the delivery options out as plain blocks, where a gap draws nothing: with a gap set, the list becomes a column.
	// The scope adds no weight here, so a site that lays the options out its own way (side by side) keeps doing so.
	$list = sgs_commerce_look_selector( 'shipping_option_control', $block, ':where(' . $root . ')' );
	if ( '' !== $list && ! empty( $attrs['sgsShippingOptionControlGap'] ) ) {
		$css .= $list . '{display:flex;flex-direction:column;}';
	}
	$css .= sgs_commerce_look_express_rule_css( $attrs, $block, $root );
	// A box that opens with the page can drop the button that opens and closes it; while it is closed the button stays.
	$toggle  = true === ( $attrs['sgsCouponOpen'] ?? false ) && true === ( $attrs['sgsCouponHideToggle'] ?? false )
		? sgs_commerce_look_selector( 'coupon_panel', $block, $root, ' .wc-block-components-totals-coupon .wc-block-components-panel__button[aria-expanded="true"]' )
		: '';
	$css    .= '' === $toggle ? '' : $toggle . '{display:none;}';
	$panel   = sgs_commerce_look_selector( 'coupon_panel', $block, $root );
	$section = sgs_commerce_look_selector( 'coupon_section', $block, $root );
	if ( '' !== $panel && '' !== $section && ! empty( $attrs['sgsCouponPadding'] ) ) {
		// The box is the padding of the whole coupon section: it prints on the inner section, and the wrapper gives up
		// its own padding on the sides the box sets, device by device, so the two never add up and an unset side keeps WooCommerce's space.
		$drop = array_map( static fn( $box ) => is_array( $box ) ? array_map( static fn( $value ) => '' === $value || null === $value ? $value : '0px', $box ) : $box, (array) $attrs['sgsCouponPadding'] );
		$css .= sgs_emit_responsive_css( $panel, array( array( 'value' => $drop, 'css' => 'padding', 'box' => true, 'unit_default' => 'px' ) ) );
		$css .= sgs_emit_responsive_css( $section, array( array( 'value' => $attrs['sgsCouponPadding'], 'css' => 'padding', 'box' => true, 'unit_default' => 'px' ) ) );
		// The gift card panel is the summary's other code row: it keeps the coupon row's side room, so the two line up.
		$gift  = sgs_commerce_look_selector( 'gift_card_panel', $block, $root . $root );
		$sides = array_map( static fn( $box ) => is_array( $box ) ? array_intersect_key( $box, array( 'right' => true, 'left' => true ) ) : $box, (array) $attrs['sgsCouponPadding'] );
		$css  .= '' === $gift ? '' : sgs_emit_responsive_css( $gift, array( array( 'value' => $sides, 'css' => 'padding', 'box' => true, 'unit_default' => 'px' ) ) );
	}
	$height = $attrs['sgsCouponControlHeight'] ?? null;
	foreach ( array( 'coupon_input', 'coupon_apply' ) as $row ) {
		// The code row's own height wins over the height every field takes (the `field_input` row, three scope classes deep).
		$selector = sgs_commerce_look_selector( $row, $block, $root . $root . $root );
		if ( '' !== $selector ) {
			$css .= sgs_emit_responsive_css(
				$selector,
				array(
					array( 'value' => $height, 'css' => 'min-height', 'unit_default' => 'px' ),
					array( 'value' => $height, 'css' => 'height', 'unit_default' => 'px' ),
				)
			);
		}
	}
	$css .= sgs_commerce_look_coupon_placeholder_css( $attrs, $block, $root );
	return $css . sgs_commerce_look_text_css( $attrs, 'sgsCouponLabel', sgs_commerce_look_selector( 'coupon_label', $block, $root ) );
}

/**
 * The code box's words as a placeholder. With `sgsCheckoutStrings.couponPlaceholder` set, the client's words name the box
 * while it is empty, inside it (sgs_commerce_look_label_as_placeholder_css). The gift card box keeps its own label.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' when no placeholder is set.
 */
function sgs_commerce_look_coupon_placeholder_css( array $attrs, string $block, string $root ): string {
	if ( '' === trim( (string) ( $attrs['sgsCheckoutStrings']['couponPlaceholder'] ?? '' ) ) ) {
		return '';
	}
	// Four scope classes: above the label position setting's rules and WooCommerce's lifted-label rule.
	$four  = str_repeat( $root, 4 );
	$gift  = ':not(.sgs-gift-card-panel__field)';
	$label = sgs_commerce_look_selector( 'coupon_input_box', $block, $four, $gift . ' > label' );
	$css   = sgs_commerce_look_label_as_placeholder_css( 'coupon_input_box', $block, $four, $gift );
	// The words take the code's own type size.
	return '' === $css ? '' : $css . sgs_commerce_look_text_css( array_intersect_key( $attrs, array( 'sgsCouponInputFontSize' => true ) ), 'sgsCouponInput', $label );
}

/**
 * The wallet divider: the two lines either side of its text, and the gap between them and the text.
 *
 * WooCommerce draws each line as a pseudo-element with its own bottom edge, and puts a 10px margin between it and the
 * text. A set line is one top edge per device (width, style, colour), so the bottom edge, the height and the fill are
 * cleared; a set gap replaces the margins.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' when neither setting is set or the block has no wallet divider.
 */
function sgs_commerce_look_express_rule_css( array $attrs, string $block, string $root ): string {
	$css   = '';
	$lines = sgs_commerce_look_selector( 'express_rule_line', $block, $root );
	$specs = sgs_tiered_border_specs( $attrs['sgsExpressRuleLine'] ?? array(), 'border-top' );
	if ( '' !== $lines && array() !== $specs ) {
		$css .= $lines . '{border-bottom:0;height:0;background:none;}' . sgs_emit_responsive_css( $lines, $specs );
	}
	$rule = sgs_commerce_look_selector( 'express_rule', $block, $root );
	if ( '' !== $rule && ! empty( $attrs['sgsExpressRuleGap'] ) ) {
		$css .= sgs_emit_responsive_css( $rule, array( array( 'value' => $attrs['sgsExpressRuleGap'], 'css' => 'gap', 'unit_default' => 'px' ) ) );
		$css .= sgs_commerce_look_selector( 'express_rule', $block, $root, '::before' ) . '{margin-right:0;}';
		$css .= sgs_commerce_look_selector( 'express_rule', $block, $root, '::after' ) . '{margin-left:0;}';
	}
	return $css;
}
