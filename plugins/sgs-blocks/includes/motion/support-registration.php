<?php
/**
 * Motion support registration, the PHP twin of `src/blocks/extensions/motion/register.js` (Spec 38A, FR-38A-1).
 *
 * A block whose registered arguments carry `supports.sgs.motion` (from its block.json) receives the `sgsMotion`
 * object attribute, so the block-renderer REST route and ServerSideRender validate it. The attribute has no default
 * and is not part of saved markup. The generated extension attribute list never carries it
 * (`scripts/generate-extension-attributes.js` excludes it by name).
 *
 * The `sgs_motion_support_enabled` filter (default true) switches the support off on both sides from one place. When
 * it returns false this filter removes `supports.sgs.motion` from the block's registered arguments and adds no
 * attribute. SGS blocks register in the editor with only an icon, an edit and a save component, so the editor takes
 * `supports` from the server-registered block definition (WordPress bootstraps those into the block store), and the
 * JS filter, which acts only on `supports.sgs.motion`, finds nothing to act on.
 *
 * A block that lays one item template out as a list, and has no motion support of its own, receives the same
 * attribute for the list's stagger alone (`Sgs_Motion_Loop_Delays` reads it from the list block and delays each item).
 * It gains no support, so none of the motion panels and no motion rendering act on it; the editor side is
 * `src/blocks/extensions/product-collection-stagger.js`.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks\Motion;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** The list blocks that hold their one item template's stagger in the motion attribute. */
const STAGGER_LIST_BLOCKS = array( 'woocommerce/product-collection' );

/**
 * Add the motion attribute to a block that declares the support (or holds a list's stagger), or strip the support when it is switched off.
 *
 * @param array  $args       Registered block type arguments.
 * @param string $block_name Block name.
 * @return array
 */
function sgs_motion_register_block_type_args( $args, $block_name ) {
	if ( ! is_array( $args ) ) {
		return $args;
	}
	$supported = ! empty( $args['supports']['sgs']['motion'] );
	if ( ! $supported && ! in_array( $block_name, STAGGER_LIST_BLOCKS, true ) ) {
		return $args;
	}

	if ( true !== apply_filters( 'sgs_motion_support_enabled', true ) ) {
		if ( $supported ) {
			unset( $args['supports']['sgs']['motion'] );
		}
		return $args;
	}

	$attributes              = isset( $args['attributes'] ) && is_array( $args['attributes'] ) ? $args['attributes'] : array();
	$attributes['sgsMotion'] = array( 'type' => 'object' );
	$args['attributes']      = $attributes;
	return $args;
}
add_filter( 'register_block_type_args', __NAMESPACE__ . '\sgs_motion_register_block_type_args', 10, 2 );
