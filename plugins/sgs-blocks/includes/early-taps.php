<?php
/**
 * Print `build/shared/early-taps.js` inline in the `<head>`: a tap made before the page's scripts arrive is held and
 * replayed once they have (see `src/shared/early-taps.js`).
 *
 * Every front-end page takes it: the controls it covers come from SGS, WooCommerce and core blocks alike, and it must
 * be listening before the first of them is painted.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_early_taps_print' ) ) {

	/**
	 * `wp_head`: print the script.
	 *
	 * @return void
	 */
	function sgs_early_taps_print(): void {
		$file = dirname( __DIR__ ) . '/build/shared/early-taps.js';
		if ( ! is_readable( $file ) ) {
			return;
		}
		// The two data attributes keep optimiser plugins from delaying or moving it.
		wp_print_inline_script_tag(
			(string) file_get_contents( $file ), // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- a built file of this plugin.
			array(
				'id'               => 'sgs-early-taps-js',
				'data-no-optimize' => '1',
				'data-no-defer'    => '1',
			)
		);
	}

	if ( function_exists( 'add_action' ) ) {
		// First in the head, so it is listening before anything is painted.
		add_action( 'wp_head', 'sgs_early_taps_print', 1 );
	}
}
