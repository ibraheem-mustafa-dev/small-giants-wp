<?php
/**
 * Server-side render for sgs/filter-switch.
 *
 * A one-switch filter ("Polarised only") for a shop's filter panel. The switch's own markup is
 * `sgs_filter_switch_markup()` (resolve-switch.php); this file wraps it in the block's root, which carries the query
 * parameter and term view.js needs. Nothing prints when the switch is off or its term does not exist on this site.
 * The switch's place in the filter panel is the block's place in the tree.
 *
 * NO-INLINE: this block emits zero inline style property declarations (Spec 32); its look is the theme's shop filter panel rules (the
 * .sgs-shop-filters__bool-filter classes), and a saved track width prints as a scoped <style>.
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

// The track's width, scoped to this block: the input under the drawn track takes it too, and the 20px knob, 2px in
// from each side, travels the width less 24px. Unset leaves the theme's 44px.
$sgs_fsw_width = sgs_css_length_value( $attributes['trackWidth'] ?? '' );
$sgs_fsw_uid   = '' === $sgs_fsw_width ? '' : 'sgs-fsw-' . substr( md5( $sgs_fsw_config['param'] . $sgs_fsw_config['term'] . $sgs_fsw_width ), 0, 8 );

$sgs_fsw_wrapper = get_block_wrapper_attributes(
	array(
		'class'                         => trim( 'sgs-filter-switch ' . $sgs_fsw_uid ),
		'data-sgs-filter-switch'        => '',
		'data-sgs-filter-switch-param'  => $sgs_fsw_config['param'],
		'data-sgs-filter-switch-term'   => $sgs_fsw_config['term'],
	)
);
// The <style> sits inside the block's root: the panel's rules find the switch by its place among its siblings.
$sgs_fsw_style = '';
if ( '' !== $sgs_fsw_uid ) {
	$sgs_fsw_root  = '.' . $sgs_fsw_uid . ' .sgs-shop-filters__bool-filter';
	$sgs_fsw_style = sprintf(
		'<style>%s</style>',
		wp_strip_all_tags( "{$sgs_fsw_root}-switch,{$sgs_fsw_root}-input{width:{$sgs_fsw_width};}{$sgs_fsw_root}-input:checked + .sgs-shop-filters__bool-filter-switch::before{transform:translateX(max(0px,calc({$sgs_fsw_width} - 24px)));}" )
	);
}
?>
<div <?php echo $sgs_fsw_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() is safe. ?>><?php echo $sgs_fsw_style; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sgs_css_length_value() output in fixed rules. ?><?php echo sgs_filter_switch_markup( $sgs_fsw_config ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every value inside the markup is esc_html()'d or a fixed string. ?></div>
