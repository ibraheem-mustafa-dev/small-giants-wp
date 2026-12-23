<?php
/**
 * The drawer controller, inline in the page, so a menu or basket button works as soon as it is painted.
 *
 * `build/shared/drawer-early.js` (`src/shared/nav-interactivity/drawer-control.js`) owns every drawer's open and close.
 * A script module or a deferred script runs only after the whole page and every script before it has arrived, seconds
 * after the button is painted on a slow phone; printed inline in the `<head>` it is running before the button exists.
 *
 * A block that prints a drawer opener arms it (`sgs_drawer_early_arm()`); a page with no drawer prints nothing. A block
 * theme renders the template before `wp_head`, so the script prints in the head; where a template renders later, it
 * prints with the footer call below. That call tells the controller every drawer and scrim is now in the document.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_drawer_early_arm' ) ) {

	/**
	 * Arm or read the per-request switch.
	 *
	 * @param bool|null $set True to arm; false to disarm (tests); null to read only.
	 * @return bool Whether this page prints a drawer opener.
	 */
	function sgs_drawer_early_arm( ?bool $set = true ): bool {
		static $armed = false;
		if ( null !== $set ) {
			$armed = $set;
		}
		return $armed;
	}

	/**
	 * Print the controller once, on a page that armed it.
	 *
	 * @param bool|null $reset Forget that it printed (tests).
	 * @return void
	 */
	function sgs_drawer_early_print( ?bool $reset = null ): void {
		static $printed = false;
		if ( true === $reset ) {
			$printed = false;
			return;
		}
		if ( $printed || ! sgs_drawer_early_arm( null ) ) {
			return;
		}
		$file = dirname( __DIR__ ) . '/build/shared/drawer-early.js';
		if ( ! is_readable( $file ) ) {
			// Without it no drawer opens, so a broken deploy must leave a trace.
			error_log( 'SGS Blocks: build/shared/drawer-early.js is missing; the menu and basket drawers cannot open. Rebuild and redeploy the plugin.' ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log
			return;
		}
		$printed = true;
		// The two data attributes keep optimiser plugins from delaying or moving it.
		wp_print_inline_script_tag(
			(string) file_get_contents( $file ), // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- a built file of this plugin.
			array(
				'id'               => 'sgs-drawer-early-js',
				'data-no-optimize' => '1',
				'data-no-defer'    => '1',
			)
		);
	}

	/**
	 * `wp_footer`, after the drawers (priority 5) and scrims: print the controller if the head missed it, then tell it
	 * the drawers are in the document.
	 *
	 * @return void
	 */
	function sgs_drawer_early_parsed(): void {
		if ( ! sgs_drawer_early_arm( null ) ) {
			return;
		}
		sgs_drawer_early_print();
		wp_print_inline_script_tag(
			'window.sgsDrawer&&window.sgsDrawer.parsed();',
			array(
				'data-no-optimize' => '1',
				'data-no-defer'    => '1',
			)
		);
	}

	if ( function_exists( 'add_action' ) ) {
		add_action( 'wp_head', 'sgs_drawer_early_print', 20 );
		add_action( 'wp_footer', 'sgs_drawer_early_parsed', 6 );
	}
}
