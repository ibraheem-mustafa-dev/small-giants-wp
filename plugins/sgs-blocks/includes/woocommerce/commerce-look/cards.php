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
	$summary = implode( ',', array_filter( $wraps ? array( sgs_commerce_look_selector( 'summary_sidebar_holding', $block, $root ), sgs_commerce_look_selector( 'summary_stacked', $block, $root ) ) : array( sgs_commerce_look_selector( 'summary', $block, $root ) ) ) );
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
	// the line under the basket's Total), so one card shows, not a card inside a card. Once WooCommerce stacks the checkout it hides
	// the summary in the column and draws it again beside the place order row: that copy takes the card, without WooCommerce's own frame
	// inside it, and the column is a card only while it holds the summary.
	if ( $wraps ) {
		$inner = sgs_commerce_look_selector( 'summary_in_sidebar', $block, $root );
		$css  .= '' === $inner ? '' : $inner . '{background:transparent;border:0;border-radius:0;padding:0;}';
		$frame = sgs_commerce_look_selector( 'summary_fill', $block, $root );
		$css  .= '' === $frame ? '' : $frame . '{border:0;border-radius:0;}';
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
		// WooCommerce marks the chosen card with a 1.5px ring drawn inside its edge: an edge colour of its own marks it instead.
		if ( '' !== $edge && array() === $shadow ) {
			$decls[] = 'box-shadow:none';
		}
		if ( array() !== $decls ) {
			$css .= $chosen . '{' . implode( ';', $decls ) . ';}';
		}
	}

	// A card with a minimum height centres its words in it: WooCommerce lays them out from the top.
	$layout = sgs_commerce_look_selector( 'radio_option_layout', $block, $root );
	if ( '' !== $layout && ! empty( $attrs['sgsOptionMinHeight'] ) ) {
		$css .= $option . '{display:flex;align-items:center;}' . $layout . '{flex:1 1 auto;min-width:0;}';
		// The radio stands beside those words: WooCommerce places a delivery option's 16px from the card's top.
		if ( true !== ( $attrs['sgsOptionHideDot'] ?? false ) ) {
			$css .= sgs_commerce_look_selector( 'option_radio', $block, $root . $root ) . '{top:50%;transform:translateY(-50%);}';
		}
	}

	// A payment option's words stand inside its card, which paints the fill: their own would cover the chosen card's.
	$words = sgs_commerce_look_selector( 'payment_option_label', $block, $root );
	if ( '' !== $words && '' !== (string) ( $attrs['sgsOptionBackground'] ?? '' ) ) {
		$css .= $words . '{background:none;}';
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
		. sgs_commerce_look_step_title_hug_css( $attrs, $block, $root )
		. sgs_commerce_look_first_step_overhang_css( $attrs, $block, $root )
		. sgs_commerce_look_lifted_login_css( $attrs, $block, $root )
		. sgs_commerce_look_spread_label_css( $attrs, $block, $root )
		. sgs_commerce_look_edit_link_row_css( $attrs, $block, $root )
		. sgs_commerce_look_joined_delivery_css( $attrs, $block, $root );
}

/**
 * The delivery options inside the address box (`sgsDeliveryOptionsInAddressStep`). WooCommerce draws them as a step of their own,
 * so where that step follows the address step the two meeting edges lose their border, corners and space, and the options start
 * WooCommerce's own 16px field space below the address form. The options step's
 * heading is not drawn (its fieldset legend still names it) and it takes no step number. A billing address step drawn between
 * the two keeps them apart.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' unless the setting is on and the block is the checkout.
 */
function sgs_commerce_look_joined_delivery_css( array $attrs, string $block, string $root ): string {
	$address = sgs_commerce_look_selector( 'joined_address', $block, $root );
	if ( '' === $address || true !== ( $attrs['sgsDeliveryOptionsInAddressStep'] ?? false ) ) {
		return '';
	}
	$options = sgs_commerce_look_selector( 'joined_options', $block, $root );
	$heading = sgs_commerce_look_selector( 'joined_options_heading', $block, $root );
	return $address . '{margin-bottom:0;padding-bottom:0;border-bottom-width:0;border-bottom-left-radius:0;border-bottom-right-radius:0;}'
		. $options . '{margin-top:0;padding-top:16px;border-top-width:0;border-top-left-radius:0;border-top-right-radius:0;counter-increment:none;}'
		. $heading . '{display:none;}';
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
 * between the number and the words, and the 36px left padding that held the hanging number goes, so the step's fields line up
 * with the number (a left value of the step padding setting still applies). `sgsStepNumberHideDot` true draws the bare number ("1", not "1."). The rules repeat the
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
	$padded = array_filter( is_array( $attrs['sgsStepPadding'] ?? null ) ? $attrs['sgsStepPadding'] : array(), static fn( $box ): bool => is_array( $box ) && '' !== (string) ( $box['left'] ?? '' ) );
	$step   = sgs_commerce_look_selector( 'numbered_step', $block, $root );
	if ( $inline && '' !== $step && array() === $padded ) {
		$css .= $step . '{padding-left:0;}';
	}
	// The second declaration gives the number an empty spoken alternative, as WooCommerce's own does; a browser without the
	// alternative syntax keeps the first.
	return $css . ( $bare ? $number . '{content:counter(checkout-step);content:counter(checkout-step)/"";}' : '' );
}

/**
 * A step title with its own fill (`sgsStepTitleBackground`, a table setting) takes the width of its words. WooCommerce's title
 * is a block as wide as its row, so a fill painted on it would run the whole width of the step and cover the box edge a title
 * sitting on the border is meant to interrupt only behind its words. Its offset onto the border is the existing margin setting of
 * the step heading box (`sgsStepHeadingContainerMargin`). Where that offset lifts the title and the steps have their own fill
 * (`sgsStepBackground`), the title stands across two grounds, so its box is split at the middle, where the step's top line
 * runs: the title fill above, the step's fill below. Unset prints nothing.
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
	// The stacked summary's heading carries the step title's class but stands on its own card, so it takes neither the fill nor its side room.
	$summary = sgs_commerce_look_selector( 'summary_stacked_title', $block, $root );
	$css     = ( '' === $title ? '' : $title . '{width:fit-content;}' ) . ( '' === $summary ? '' : $summary . '{background:none;padding-left:0;padding-right:0;}' );

	$above  = sgs_colour_value( (string) $attrs['sgsStepTitleBackground'] );
	$below  = sgs_colour_value( (string) ( $attrs['sgsStepBackground'] ?? '' ) );
	$margin = is_array( $attrs['sgsStepHeadingContainerMargin'] ?? null ) ? $attrs['sgsStepHeadingContainerMargin'] : array();
	$tops   = array_filter( array_map( static fn( $box ) => is_array( $box ) ? ( $box['top'] ?? null ) : null, $margin ), static fn( $value ): bool => null !== $value && '' !== $value );
	$lifted = array_filter( $tops, static fn( $value ): bool => (float) $value < 0 );
	$split  = sgs_commerce_look_selector( 'step_title', $block, $root . $root );
	if ( '' === $below || $above === $below || '' === $split || array() === $lifted ) {
		return $css;
	}
	$gradient = static fn( $top ): string => (float) $top < 0 ? "linear-gradient({$above} 50%,{$below} 50%)" : 'none';
	$layers   = array(
		'value'     => $tops,
		'css'       => 'background-image',
		'transform' => $gradient,
	);
	$css     .= sgs_emit_responsive_css( $split, array( $layers ) );
	$own      = sgs_commerce_look_selector( 'summary_stacked_title', $block, $root . $root . $root );
	return $css . ( '' === $own ? '' : $own . '{background-image:none;}' );
}

/**
 * The first checkout step's room for a heading that sits on its top line. A step title pulled up onto the line
 * (a negative top value of `sgsStepHeadingContainerMargin`) stands above the step's box by that pull, less the step's top
 * border and padding. Each later step has that room in the space under the step before it, and the first one in the space
 * under WooCommerce's wallet divider, which is drawn only with the wallet buttons. Without the divider the element before the
 * first step holds the overhang as its bottom padding: padding, because a margin there merges with the margin above it in a
 * checkout laid out in two columns. Prints nothing where no width lifts the title.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text.
 */
function sgs_commerce_look_first_step_overhang_css( array $attrs, string $block, string $root ): string {
	$before = sgs_commerce_look_selector( 'before_first_step_without_express', $block, $root );
	if ( '' === $before ) {
		return '';
	}
	$names  = array( 'sgsStepHeadingContainerMargin', 'sgsStepBorderWidth', 'sgsStepPadding' );
	$now    = array_fill_keys( $names, '0px' );
	$values = array();
	// Widest width first: a narrower one keeps each value it does not set itself.
	foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
		foreach ( $names as $name ) {
			$own = $attrs[ $name ][ $tier ]['top'] ?? '';
			$own = is_numeric( $own ) ? $own . 'px' : (string) $own;
			if ( '' !== $own && ! sgs_css_value_has_breakout( $own ) ) {
				$now[ $name ] = $own;
			}
		}
		if ( array() !== $values || (float) $now['sgsStepHeadingContainerMargin'] < 0 ) {
			$values[ $tier ] = vsprintf( 'max(0px,-1 * %s - %s - %s)', array_values( $now ) );
		}
	}
	return array() === $values ? '' : sgs_emit_responsive_css( $before, array( array( 'value' => $values, 'css' => 'padding-bottom' ) ) );
}

/**
 * Whether the Contact step's sign-in words take a row of their own under the step's title: the title sits on the step's top
 * line (a negative top value of `sgsStepHeadingContainerMargin`) and the words have no line of their own below the step
 * (`sgsLoginPromptPlacement` 'below').
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @return bool
 */
function sgs_commerce_look_login_lifted( array $attrs ): bool {
	$margin = is_array( $attrs['sgsStepHeadingContainerMargin'] ?? null ) ? $attrs['sgsStepHeadingContainerMargin'] : array();
	$lifted = array_filter( $margin, static fn( $box ): bool => is_array( $box ) && (float) ( $box['top'] ?? 0 ) < 0 );
	return array() !== $lifted && 'below' !== ( $attrs['sgsLoginPromptPlacement'] ?? '' );
}

/**
 * The sign-in words of a step whose title sits on the step's top line (`sgs_commerce_look_login_lifted`). WooCommerce floats
 * them at the end of the title's own row, so the line would run through them: they take a row of their own under the title,
 * the heading box's bottom space below the title. They read as one run of text, the words before the link and then the link,
 * which wraps inside it (summary-extras.js sets the words before the link here). The row is an item of the step like its
 * fields, so the space under it is theirs (`sgsFieldInStepMargin` bottom) where one is set. Prints nothing otherwise.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text.
 */
function sgs_commerce_look_lifted_login_css( array $attrs, string $block, string $root ): string {
	$margin = is_array( $attrs['sgsStepHeadingContainerMargin'] ?? null ) ? $attrs['sgsStepHeadingContainerMargin'] : array();
	$prompt = sgs_commerce_look_selector( 'login_prompt_words', $block, $root . $root );
	$title  = sgs_commerce_look_selector( 'contact_step_title', $block, $root );
	$words  = sgs_commerce_look_selector( 'contact_step_words', $block, $root );
	$step   = sgs_commerce_look_selector( 'contact_step_box', $block, $root . $root );
	if ( '' === $prompt || '' === $title || '' === $words || ! sgs_commerce_look_login_lifted( $attrs ) ) {
		return '';
	}
	$bottoms = static fn( $boxes ): array => array_filter( array_map( static fn( $box ) => is_array( $box ) ? ( $box['bottom'] ?? null ) : null, is_array( $boxes ) ? $boxes : array() ), static fn( $value ): bool => null !== $value && '' !== $value );
	$field   = $bottoms( $attrs['sgsFieldInStepMargin'] ?? null );
	$css     = $words . '{display:block;text-align:start;}'
		. $prompt . '{display:inline;float:none;margin:0;max-width:none;}'
		. $words . ' .sgs-checkout-login-prefix{margin-inline-end:0.25em;}'
		. sgs_emit_responsive_css( $title, array( array( 'value' => $bottoms( $margin ), 'css' => 'margin-bottom', 'unit_default' => 'px' ) ) );
	if ( '' !== $step && array() !== $field ) {
		$css .= sgs_emit_responsive_css( $step, array( array( 'value' => $field, 'css' => 'margin-bottom', 'unit_default' => 'px' ) ) );
	}
	return $css;
}

/**
 * The Edit link's row (`sgsSummaryEditLinkLabel`) where WooCommerce stacks the checkout: its heading there is a block as wide as
 * the card, so the link falls under it. The row becomes a flex row, the heading at its start and the link at its end, as the side
 * column's heading already is.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text.
 */
function sgs_commerce_look_edit_link_row_css( array $attrs, string $block, string $root ): string {
	$row = sgs_commerce_look_selector( 'summary_stacked_heading', $block, $root );
	return '' === $row || '' === trim( (string) ( $attrs['sgsSummaryEditLinkLabel'] ?? '' ) ) ? '' : $row . '{display:flex;justify-content:space-between;align-items:baseline;}';
}

/**
 * The place order button's label once it has a width of its own (`sgsPlaceOrderLabelWidth`): its words and its price stand at
 * the two ends of that width, and the separator WooCommerce draws between them goes. Without a width the label hugs its words
 * and the separator stays, so nothing prints.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text.
 */
function sgs_commerce_look_spread_label_css( array $attrs, string $block, string $root ): string {
	$label = sgs_commerce_look_selector( 'place_order_label', $block, $root );
	if ( '' === $label || empty( $attrs['sgsPlaceOrderLabelWidth'] ) ) {
		return '';
	}
	return $label . '{justify-content:space-between;}' . sgs_commerce_look_selector( 'place_order_separator', $block, $root ) . '{display:none;}';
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
