<?php
/**
 * WooCommerce attribute filter chips: the chip row's layout ("Gap between chips", `sgsChipGap`, and the row's wrapping,
 * `sgsChipWrap`).
 *
 * `woocommerce/product-filter-chips` has no setting for the space between its chips or for how the row wraps.
 * WooCommerce takes the list and fieldset out of layout (`display:contents`), so the block's root is the flex row
 * that holds the chips; where a theme rule gives the list its own box again, the list is. This extension adds two
 * per-device settings ({desktop,tablet,mobile}, a blank tier inherits the tier above) to that block only:
 * `sgsChipGap`, a length painted on both boxes, and `sgsChipWrap`, where `nowrap` holds the chips on one row that
 * scrolls sideways.
 *
 * The frontend rules are a scoped `<style>` tag, never a style="" attribute (Spec 32). The scope class is the
 * block's own uid class when it has one, otherwise a freshly minted `sgs-chip-gap-<8hex>`.
 * An unset value (the default) emits nothing, so WooCommerce's and the theme's spacing stay.
 *
 * The attribute reaches the editor's server-side schema through
 * extension-attrs-rest-register.php (generated from the extension JS), the same path every
 * other `sgs*` extension attribute takes.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/product-filter-look.php';

const SGS_CHIP_GAP_BLOCK_NAME = 'woocommerce/product-filter-chips';

add_filter( 'render_block', __NAMESPACE__ . '\sgs_inject_chip_gap', 10, 2 );

/**
 * The scoped CSS for a chip gap value.
 *
 * @param mixed  $value Stored `sgsChipGap` value ({desktop,tablet,mobile}).
 * @param string $scope Scope class name, no leading dot.
 * @return string CSS text without a <style> wrapper; '' when no tier holds a safe length.
 */
function sgs_chip_gap_css( $value, string $scope ): string {
	if ( ! is_array( $value ) || '' === $scope ) {
		return '';
	}
	require_once __DIR__ . '/render-helpers.php';

	$tiers = array();
	foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
		$raw            = $value[ $tier ] ?? null;
		$safe           = is_scalar( $raw ) ? sgs_css_single_length_value( (string) $raw ) : '';
		$tiers[ $tier ] = '' === $safe ? null : $safe;
	}
	if ( null === $tiers['desktop'] && null === $tiers['tablet'] && null === $tiers['mobile'] ) {
		return '';
	}

	// Two classes (marker + scope) outrank WooCommerce's and the block layout's single-class gap rules.
	$root = '.sgs-chip-gap.' . $scope;
	return sgs_emit_responsive_css(
		$root . ',' . $root . ' .wc-block-product-filter-chips__items',
		array(
			array(
				'value' => $tiers,
				'css'   => 'gap',
			),
		)
	);
}

/**
 * The scoped CSS for a chip row's wrapping.
 *
 * A `nowrap` tier scrolls sideways: the chips keep their width, and the boxes around the row may be narrower than it.
 * The padding and matching negative margin leave room for a chip's focus ring and shadow inside the scrolling box
 * without moving a chip.
 *
 * @param mixed  $value Stored `sgsChipWrap` value ({desktop,tablet,mobile} of `wrap` or `nowrap`).
 * @param string $scope Scope class name, no leading dot.
 * @return string CSS text without a <style> wrapper; '' when no tier holds one row.
 */
function sgs_chip_wrap_css( $value, string $scope ): string {
	if ( ! is_array( $value ) || '' === $scope ) {
		return '';
	}
	require_once __DIR__ . '/render-helpers.php';

	$wrap     = array();
	$overflow = array();
	foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
		$raw               = $value[ $tier ] ?? null;
		$wrap[ $tier ]     = in_array( $raw, array( 'wrap', 'nowrap' ), true ) ? $raw : null;
		$overflow[ $tier ] = null === $wrap[ $tier ] ? null : ( 'nowrap' === $raw ? 'auto' : 'visible' );
	}
	if ( ! in_array( 'nowrap', $wrap, true ) ) {
		return '';
	}

	$root = '.sgs-chip-gap.' . $scope;
	return $root . '{min-width:0;margin:-8px;padding:8px;scroll-padding-inline:8px;}'
		. sgs_scrollbar_css( $root, 'hidden' )
		. $root . ' .wc-block-product-filter-chips__item{flex-shrink:0;white-space:nowrap;}'
		. ':where(.wc-block-product-filters__content,.wc-block-product-filters__content>*):has(' . $root . '){min-width:0;}'
		. sgs_emit_responsive_css(
			$root,
			array(
				array(
					'value' => $wrap,
					'css'   => 'flex-wrap',
				),
				array(
					'value' => $overflow,
					'css'   => 'overflow-x',
				),
			)
		);
}

/**
 * Render-block filter: add the scope classes and the scoped rules.
 *
 * @param mixed $block_content Rendered block HTML.
 * @param mixed $block         Parsed block.
 * @return mixed
 */
function sgs_inject_chip_gap( $block_content, $block ) {
	if ( ! is_string( $block_content ) || '' === trim( $block_content ) || ! is_array( $block ) ) {
		return $block_content;
	}
	if ( SGS_CHIP_GAP_BLOCK_NAME !== ( $block['blockName'] ?? '' ) ) {
		return $block_content;
	}
	$gap  = $block['attrs']['sgsChipGap'] ?? null;
	$wrap = $block['attrs']['sgsChipWrap'] ?? null;
	if ( ! is_array( $gap ) && ! is_array( $wrap ) ) {
		return $block_content;
	}
	if ( is_array( $wrap ) && in_array( 'nowrap', $wrap, true ) && function_exists( 'wp_enqueue_script' ) ) {
		wp_enqueue_script(
			'sgs-chip-row-focus',
			SGS_BLOCKS_URL . 'assets/js/chip-row-focus.js',
			array(),
			(string) filemtime( SGS_BLOCKS_PATH . 'assets/js/chip-row-focus.js' ),
			array(
				'in_footer' => true,
				'strategy'  => 'defer',
			)
		);
	}

	return sgs_inject_scoped_block_css(
		$block_content,
		'sgs-chip-gap',
		static fn( string $scope ): string => sgs_chip_gap_css( $gap, $scope ) . sgs_chip_wrap_css( $wrap, $scope )
	);
}
