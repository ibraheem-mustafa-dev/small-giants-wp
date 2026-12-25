<?php
/**
 * Cart and Checkout look: the primary button's height, padding and edge (its type is a text group, typography.php).
 *
 * The button is the one the theme's woocommerce.css paints from the primary button preset (Proceed to checkout on the
 * cart, Place order on the checkout); these settings override the preset on that block only.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/selectors.php';
require_once __DIR__ . '/cards.php';
require_once dirname( __DIR__, 2 ) . '/helpers-button-preset.php';
require_once dirname( __DIR__, 2 ) . '/helpers-global-settings.php';
require_once dirname( __DIR__, 2 ) . '/helpers-hover-lift.php';

/**
 * The button rules for one block.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text: the button's hover lift and timing from the primary preset (always, set or not; the theme paints the colours) and the set edge, height and padding.
 */
function sgs_commerce_look_button_css( array $attrs, string $block, string $root ): string {
	$button = sgs_commerce_look_selector( 'button_primary', $block, $root );
	if ( '' === $button ) {
		return '';
	}
	// A site that opted in to named button presets (settings.custom.namedButtonPresets) and names the preset its shop buttons
	// wear (settings.custom.shopButtonPreset) gets that whole preset on this button: resting look, hover colours, shadow, lift
	// and timing. Any other site keeps the theme's primary look, exactly as before.
	$named = sgs_button_presets_open() ? sgs_button_preset_resolve( (string) sgs_global_custom_setting( 'shopButtonPreset' ) ) : '';
	if ( '' !== $named && 'primary' !== $named ) {
		$preset_css = sgs_button_preset_css( $button, $named );
	} else {
		$preset_css = sgs_button_preset_css( $button, 'primary', false, false );
	}
	// An unset lift distance prints nothing, so the preset's lift stays; 0 holds the button still.
	$lift = sgs_hover_lift_distance_rule( $button, $attrs['sgsButtonHoverLiftDistance'] ?? null );
	return $preset_css . $lift . sgs_commerce_look_button_edge_css( $attrs, $button ) . sgs_emit_responsive_css(
		$button,
		array(
			array(
				'value'        => $attrs['sgsButtonMinHeight'] ?? null,
				'css'          => 'min-height',
				'unit_default' => 'px',
			),
			array(
				'value'        => $attrs['sgsButtonPadding'] ?? null,
				'css'          => 'padding',
				'box'          => true,
				'unit_default' => 'px',
			),
		)
	);
}
