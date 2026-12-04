<?php
/**
 * Server-side render for sgs/filter-switch.
 *
 * A one-switch filter ("Polarised only") for a shop's filter panel. The switch's own markup is
 * `sgs_filter_switch_markup()` (resolve-switch.php); this file wraps it in the block's root, which carries the query
 * parameter and term view.js needs. Nothing prints when the switch is off or its term does not exist on this site.
 * The switch's place in the filter panel is the block's place in the tree.
 *
 * NO-INLINE: this block emits zero inline style property declarations (Spec 32); its look is the theme's shop filter panel rules (the .sgs-shop-filters__bool-filter classes).
 *
 * @var array     $attributes Block attributes.
 * @var string    $content    InnerBlocks HTML (unused — no InnerBlocks).
 * @var \WP_Block $block      Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/resolve-switch.php';

$sgs_fsw_config = sgs_filter_switch_config( $attributes );
if ( null === $sgs_fsw_config ) {
	return;
}

$sgs_fsw_wrapper = get_block_wrapper_attributes(
	array(
		'class'                         => 'sgs-filter-switch',
		'data-sgs-filter-switch'        => '',
		'data-sgs-filter-switch-param'  => $sgs_fsw_config['param'],
		'data-sgs-filter-switch-term'   => $sgs_fsw_config['term'],
	)
);
?>
<div <?php echo $sgs_fsw_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() is safe. ?>><?php echo sgs_filter_switch_markup( $sgs_fsw_config ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every value inside the markup is esc_html()'d or a fixed string. ?></div>
