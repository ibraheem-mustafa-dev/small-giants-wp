<?php
/**
 * Cart and Checkout look: where a checkout step's title stands: its fill round its words, the room a title lifted onto the
 * step's top line needs, and the sign-in words under it. The step's own card is painted in cards.php.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/selectors.php';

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
