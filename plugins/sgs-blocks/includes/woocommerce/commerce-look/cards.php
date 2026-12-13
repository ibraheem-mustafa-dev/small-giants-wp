<?php
/**
 * Cart and Checkout look: the cards (line item, summary, checkout step, option card, notice panel, summary bar).
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/selectors.php';

/**
 * A card's per-device border lists (width and corner radius for tablet and mobile).
 *
 * @param string $selector Scoped selector list of the card.
 * @param array  $border   The card's sgs_border_element_decls() result.
 * @return string CSS text; '' when no device list has a declaration.
 */
function sgs_commerce_look_border_tiers( string $selector, array $border ): string {
	if ( '' === $selector ) {
		return '';
	}
	return sgs_emit_tier_decls(
		$selector,
		array(
			'tablet' => $border['tablet'],
			'mobile' => $border['mobile'],
		)
	);
}

/**
 * The card rules for one block.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' when no card setting is set.
 */
function sgs_commerce_look_cards_css( array $attrs, string $block, string $root ): string {
	$item    = sgs_commerce_look_selector( 'item', $block, $root );
	$wraps   = true === ( $attrs['sgsSummaryWrapsButton'] ?? false );
	$summary = sgs_commerce_look_selector( $wraps ? 'summary_sidebar' : 'summary', $block, $root );
	$image   = sgs_commerce_look_selector( 'item_image_img', $block, $root );
	$stepper = sgs_commerce_look_selector( 'item_stepper', $block, $root );
	$step    = sgs_commerce_look_selector( 'step', $block, $root );
	$option  = sgs_commerce_look_selector( 'option', $block, $root );
	$notice  = sgs_commerce_look_selector( 'notice', $block, $root );
	$bar     = sgs_commerce_look_selector( 'summary_bar', $block, $root );

	$b_item    = sgs_border_element_decls(
		$attrs,
		'sgsItem',
		$item,
		array(
			'colour' => array(
				'base'  => 'sgsItemBorderColour',
				'hover' => 'sgsItemBorderColourHover',
			),
		)
	);
	$css       = sgs_commerce_look_card_css( $attrs, 'sgsItem', $item, $b_item ) . sgs_commerce_look_border_tiers( $item, $b_item );
	$b_image   = sgs_border_element_decls(
		$attrs,
		'sgsItemImage',
		$image,
		array(
			'colour' => array(
				'base'  => 'sgsItemImageBorderColour',
				'hover' => 'sgsItemImageBorderColourHover',
			),
		)
	);
	$css      .= sgs_commerce_look_card_css( $attrs, 'sgsItemImage', $image, $b_image ) . sgs_commerce_look_border_tiers( $image, $b_image );
	$b_stepper = sgs_border_element_decls(
		$attrs,
		'sgsItemStepper',
		$stepper,
		array(
			'colour' => array(
				'base'  => 'sgsItemStepperBorderColour',
				'hover' => 'sgsItemStepperBorderColourHover',
			),
			'radius' => 'sgsItemStepperRadius',
		)
	);
	$css      .= sgs_commerce_look_card_css( $attrs, 'sgsItemStepper', $stepper, $b_stepper ) . sgs_commerce_look_border_tiers( $stepper, $b_stepper );
	$b_summary = sgs_border_element_decls(
		$attrs,
		'sgsSummary',
		$summary,
		array(
			'colour' => array(
				'base'  => 'sgsSummaryBorderColour',
				'hover' => 'sgsSummaryBorderColourHover',
			),
		)
	);
	$css      .= sgs_commerce_look_card_css( $attrs, 'sgsSummary', $summary, $b_summary ) . sgs_commerce_look_border_tiers( $summary, $b_summary );
	// With the card on the side column, the summary block inside it drops the card the theme paints on it (fill,
	// corners, padding: theme woocommerce.css) and the lines WooCommerce draws on it (the frame round the checkout's summary,
	// the line under the basket's Total), so one card shows, not a card inside a card. The checkout's narrow-width
	// summary above the form is outside the column and keeps its card.
	if ( $wraps ) {
		$inner = sgs_commerce_look_selector( 'summary_in_sidebar', $block, $root );
		$css  .= '' === $inner ? '' : $inner . '{background:transparent;border:0;border-radius:0;padding:0;}';
	}
	$b_step = sgs_border_element_decls(
		$attrs,
		'sgsStep',
		$step,
		array(
			'colour' => array(
				'base'  => 'sgsStepBorderColour',
				'hover' => 'sgsStepBorderColourHover',
			),
		)
	);
	$css   .= sgs_commerce_look_card_css( $attrs, 'sgsStep', $step, $b_step ) . sgs_commerce_look_border_tiers( $step, $b_step );
	// The payment option boxes (WooCommerce draws each method as one accordion box around its inner label) take the
	// same card look; the inner label already carries the option padding, so the box takes none.
	$option_cards = implode( ',', array_filter( array( $option, sgs_commerce_look_selector( 'payment_option', $block, $root ) ) ) );
	$b_option     = sgs_border_element_decls(
		$attrs,
		'sgsOption',
		$option_cards,
		array(
			'colour' => array(
				'base'  => 'sgsOptionBorderColour',
				'hover' => 'sgsOptionBorderColourHover',
			),
		)
	);
	$css         .= sgs_commerce_look_card_css( array_diff_key( $attrs, array( 'sgsOptionPadding' => true ) ), 'sgsOption', $option_cards, $b_option ) . sgs_commerce_look_border_tiers( $option_cards, $b_option );
	if ( '' !== $option ) {
		$css .= sgs_emit_responsive_css(
			$option,
			array(
				array(
					'value'        => $attrs['sgsOptionPadding'] ?? null,
					'css'          => 'padding',
					'box'          => true,
					'unit_default' => 'px',
				),
			)
		);
	}
	$b_notice = sgs_border_element_decls(
		$attrs,
		'sgsNotice',
		$notice,
		array(
			'colour' => array(
				'base'  => 'sgsNoticeBorderColour',
				'hover' => 'sgsNoticeBorderColourHover',
			),
		)
	);
	$css     .= sgs_commerce_look_card_css( $attrs, 'sgsNotice', $notice, $b_notice ) . sgs_commerce_look_border_tiers( $notice, $b_notice );
	$b_bar    = sgs_border_element_decls(
		$attrs,
		'sgsBar',
		$bar,
		array(
			'colour' => array(
				'base'  => 'sgsBarBorderColour',
				'hover' => 'sgsBarBorderColourHover',
			),
		)
	);
	$css     .= sgs_commerce_look_card_css( $attrs, 'sgsBar', $bar, $b_bar ) . sgs_commerce_look_border_tiers( $bar, $b_bar );

	// The chosen option card: its own fill, edge and shadow.
	$chosen = implode( ',', array_filter( array( sgs_commerce_look_selector( 'option_chosen', $block, $root ), sgs_commerce_look_selector( 'payment_option_chosen', $block, $root ) ) ) );
	if ( '' !== $chosen ) {
		$decls  = sgs_fill_decls( $attrs, array( 'base' => 'sgsOptionChosenBackground' ) )['normal'];
		$edge   = sgs_colour_value( (string) ( $attrs['sgsOptionChosenBorderColour'] ?? '' ) );
		$shadow = sgs_shadow_decls(
			$attrs,
			array(
				'base'   => 'sgsOptionChosenShadow',
				'colour' => 'sgsOptionChosenShadowColour',
			)
		)['normal'];
		if ( '' !== $edge ) {
			$decls[] = 'border-color:' . $edge;
		}
		$decls = array_merge( $decls, $shadow );
		if ( array() !== $decls ) {
			$css .= $chosen . '{' . implode( ';', $decls ) . ';}';
		}
	}

	// The summary bar's text colour.
	$bar_colour = sgs_colour_value( (string) ( $attrs['sgsBarColour'] ?? '' ) );
	if ( '' !== $bar_colour && '' !== $bar ) {
		$css .= $bar . '{color:' . $bar_colour . ';}';
	}
	return $css . sgs_commerce_look_option_dot_css( $attrs, $block, $root )
		. sgs_commerce_look_radio_checked_css( $attrs, $block, $root )
		. sgs_commerce_look_step_connector_css( $attrs, $block, $root )
		. sgs_commerce_look_step_number_css( $attrs, $block, $root )
		. sgs_commerce_look_step_title_hug_css( $attrs, $block, $root );
}

/**
 * The option cards' selector dot (`sgsOptionHideDot`). Off by default: WooCommerce draws each delivery and payment choice as a
 * card holding a radio input with a dot. On, the card draws no dot: the native radio input stays in the page (focusable,
 * operable by keyboard and screen reader, never `display: none`) and is stretched, transparent and borderless, over the whole
 * card (WooCommerce's own vertical offset on the input, a translate, is reset so the stretched input sits on the card), and the
 * two pseudo-elements that draw its circle and dot are removed. Keyboard focus rings the whole card through the
 * framework's focus system (theme focus.css: a radio's inset ring on an input that covers its card), so this prints no outline.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' unless the setting is on and the block has option cards.
 */
function sgs_commerce_look_option_dot_css( array $attrs, string $block, string $root ): string {
	if ( true !== ( $attrs['sgsOptionHideDot'] ?? false ) ) {
		return '';
	}
	$input = sgs_commerce_look_selector( 'option_radio', $block, $root );
	$marks = sgs_commerce_look_selector( 'option_radio_mark', $block, $root );
	if ( '' === $input || '' === $marks ) {
		return '';
	}
	return $input . '{position:absolute;inset:0;width:100%;height:100%;min-width:0;min-height:0;max-width:none;margin:0;transform:none;border:0;border-radius:inherit;background:transparent;cursor:pointer;}'
		. $marks . '{display:none;}';
}

/**
 * The option radio circle's chosen fill (`sgsRadioIndicatorCheckedFill`). The circle's size and border are table settings
 * (selectors.json row `option_radio`, prefix `sgsRadioIndicator`); the fill is a state, so it is written here. WooCommerce draws
 * the chosen circle as an unfilled ring with a 10px dot (the input's `::before`); a draft that fills the chosen circle solid has
 * the fill painted on the circle and on its dot, so the dot disappears into the fill. Unset prints nothing, the unchosen circle
 * keeps WooCommerce's own fill, and the rule stands down while `sgsOptionHideDot` stretches the input over its card.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' unless the fill is set, the dot is not hidden and the block has option cards.
 */
function sgs_commerce_look_radio_checked_css( array $attrs, string $block, string $root ): string {
	$fill = sgs_colour_value( (string) ( $attrs['sgsRadioIndicatorCheckedFill'] ?? '' ) );
	if ( '' === $fill || true === ( $attrs['sgsOptionHideDot'] ?? false ) ) {
		return '';
	}
	$chosen = sgs_commerce_look_selector( 'option_radio', $block, $root, ':checked' );
	$dot    = sgs_commerce_look_selector( 'option_radio', $block, $root, ':checked::before' );
	return '' === $chosen ? '' : $chosen . '{background-color:' . $fill . ';}' . $dot . '{background:' . $fill . ';}';
}

/**
 * The line WooCommerce draws down the left of numbered checkout steps (`sgsStepConnector`, `sgsStepConnectorColour`). WooCommerce
 * paints it as a 1px left border on the `::before` of each numbered step's content and description, and hides it on small
 * screens. `hidden` removes it (`display:none`, and the value `shown`, an unknown value or unset leave WooCommerce's own rule, so
 * its small-screen hiding is never overridden); the colour sets the border's colour, three scope classes deep so it out-ranks
 * WooCommerce's dark-controls colour as well.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' unless one of the two settings is set and the block is the checkout.
 */
function sgs_commerce_look_step_connector_css( array $attrs, string $block, string $root ): string {
	$line = sgs_commerce_look_selector( 'step_connector', $block, $root );
	if ( '' === $line ) {
		return '';
	}
	$css    = 'hidden' === ( $attrs['sgsStepConnector'] ?? '' ) ? $line . '{display:none;}' : '';
	$colour = sgs_colour_value( (string) ( $attrs['sgsStepConnectorColour'] ?? '' ) );
	return $css . ( '' === $colour ? '' : $line . '{border-left-color:' . $colour . ';}' );
}

/**
 * Where a numbered step's number sits and whether it ends in a dot (`sgsStepNumberPlacement`, `sgsStepNumberHideDot`).
 * WooCommerce draws the number as the `::before` of the step title: on a wide block it hangs 24px left of the step, inside
 * the 36px the step's own left padding leaves for it (a step padding of 0 pushes it outside the column), and under
 * `.is-mobile`, `.is-small` and its 519px container query it sits in the title row, before the words. `inline` keeps it in
 * the title row at every width: the title becomes a centred flex row, so the step title gap (`sgsStepTitleGap`) is the space
 * between the number and the words. `sgsStepNumberHideDot` true draws the bare number ("1", not "1."). The rules repeat the
 * scope class three times so they out-rank WooCommerce's small-screen rule (four classes). Unset, an unknown value or
 * false prints nothing (WooCommerce's own placement and dot).
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' unless one of the two settings is set and the block is the checkout.
 */
function sgs_commerce_look_step_number_css( array $attrs, string $block, string $root ): string {
	$inline = 'inline' === ( $attrs['sgsStepNumberPlacement'] ?? '' );
	$bare   = true === ( $attrs['sgsStepNumberHideDot'] ?? false );
	$title  = sgs_commerce_look_selector( 'numbered_step_title', $block, $root );
	if ( '' === $title || ( ! $inline && ! $bare ) ) {
		return '';
	}
	$number = sgs_commerce_look_selector( 'numbered_step_title', $block, $root, '::before' );
	$css    = $inline ? $title . '{display:flex;align-items:center;}' . $number . '{position:static;left:auto;right:auto;top:auto;transform:none;}' : '';
	// The second declaration gives the number an empty spoken alternative, as WooCommerce's own does; a browser without the
	// alternative syntax keeps the first.
	return $css . ( $bare ? $number . '{content:counter(checkout-step);content:counter(checkout-step)/"";}' : '' );
}

/**
 * A step title with its own fill (`sgsStepTitleBackground`, a table setting) takes the width of its words. WooCommerce's title
 * is a block as wide as its row, so a fill painted on it would run the whole width of the step and cover the box edge a title
 * sitting on the border is meant to interrupt only behind its words. Its offset onto the border is the existing margin setting of
 * the step heading box (`sgsStepHeadingContainerMargin`). Unset prints nothing.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' unless the fill is set and the block is the checkout.
 */
function sgs_commerce_look_step_title_hug_css( array $attrs, string $block, string $root ): string {
	if ( '' === sgs_colour_value( (string) ( $attrs['sgsStepTitleBackground'] ?? '' ) ) ) {
		return '';
	}
	$title = sgs_commerce_look_selector( 'step_title', $block, $root );
	return '' === $title ? '' : $title . '{width:fit-content;}';
}

/**
 * The primary button's edge (width, style, colour and hover colour) per device, painted on the button of a block.
 *
 * @param array<string, mixed> $attrs    Set attributes.
 * @param string               $selector Scoped selector list of the button.
 * @return string CSS text; '' when no edge setting is set.
 */
function sgs_commerce_look_button_edge_css( array $attrs, string $selector ): string {
	$border = sgs_border_element_decls(
		$attrs,
		'sgsButton',
		$selector,
		array(
			'colour' => array(
				'base'  => 'sgsButtonBorderColour',
				'hover' => 'sgsButtonBorderColourHover',
			),
		)
	);
	$base   = array() === $border['base'] ? '' : $selector . '{' . implode( ';', $border['base'] ) . ';}';
	// The button takes focus itself, so its hover colour pairs with `:focus-visible`.
	$hover = sgs_hover_state_rules( $selector, implode( ';', $border['hover'] ), ':focus-visible' );
	return $base . implode( '', $border['rules'] ) . sgs_commerce_look_border_tiers( $selector, $border ) . $hover;
}
