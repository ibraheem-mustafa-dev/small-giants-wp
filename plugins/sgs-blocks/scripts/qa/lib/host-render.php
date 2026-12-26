<?php
/**
 * The render of a host block: a WooCommerce block SGS adds settings to (plugins/sgs-blocks/scripts/setting-record/host_block.py).
 *
 * The runner has no WooCommerce, and the Cart and Checkout blocks are drawn by script in the browser, so the block's own markup is
 * a captured copy of what WooCommerce prints (--host-html-file, made by setting-record/browser/capture_host.py). Required by
 * render-css-harness.php in place of a block's render.php when --host-html-file is given, so $args is in scope. The block's
 * `render_block` painters run on this output exactly as on a site.
 *
 * --host-root-class names the marker class the check names parts from (`sgs-wc-cart`): WooCommerce prints no `sgs-` class on its
 * block's root, and the proof names each part relative to the root, so the root opening tag gets the marker. No stylesheet selects it.
 *
 * @package SGS\Blocks\QA
 */

declare(strict_types=1);

defined( 'ABSPATH' ) || exit;

// What the block's painters ask WordPress and WooCommerce for that the runner's stubs do not answer. Defined here, not in wp-stubs.php,
// so no sgs/* render sees them. The script functions record nothing: a painter that enqueues a script (the checkout's summary
// extras, line-items.php) adds no markup or CSS, which is all the check reads.
foreach ( array( 'wp_register_script', 'wp_enqueue_script', 'wp_add_inline_script', 'wp_localize_script' ) as $sgs_qa_fn ) {
	if ( ! function_exists( $sgs_qa_fn ) ) {
		eval( "function $sgs_qa_fn() { return true; }" ); // phpcs:ignore Squiz.PHP.Eval.Discouraged -- a no-op stub for a CLI fixture.
	}
}
if ( ! function_exists( 'wp_script_is' ) ) {
	function wp_script_is( $handle = '', $status = 'enqueued' ) { return false; } // phpcs:ignore
}
// The address the plugin's files are served from: a painter that enqueues a script builds its URL from this constant. Not defined for
// sgs/* renders: helpers there read it as "the script queue exists" (helpers-scrim.php).
if ( ! defined( 'SGS_BLOCKS_URL' ) ) {
	define( 'SGS_BLOCKS_URL', 'https://example.test/wp-content/plugins/sgs-blocks/' );
}
if ( ! function_exists( 'WC' ) ) {
	function WC() { static $wc = null; if ( null === $wc ) { $wc = new stdClass(); $wc->cart = null; $wc->session = null; } return $wc; } // phpcs:ignore
}
foreach ( array( 'wc_get_cart_url' => '/cart/', 'wc_get_checkout_url' => '/checkout/' ) as $sgs_qa_fn => $sgs_qa_url ) {
	if ( ! function_exists( $sgs_qa_fn ) ) {
		eval( "function $sgs_qa_fn() { return '$sgs_qa_url'; }" ); // phpcs:ignore Squiz.PHP.Eval.Discouraged -- a no-op stub for a CLI fixture.
	}
}
$sgs_qa_host_markup = (string) file_get_contents( (string) $args['host-html-file'] );
if ( isset( $args['host-root-class'] ) ) {
	$sgs_qa_host_marker = (string) $args['host-root-class'];
	$sgs_qa_host_markup = (string) preg_replace( '/^(\s*<\w+\b[^>]*\bclass=["\'])/', '$1' . $sgs_qa_host_marker . ' ', $sgs_qa_host_markup, 1 );
}
echo $sgs_qa_host_markup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- captured WooCommerce markup, a CLI fixture.
