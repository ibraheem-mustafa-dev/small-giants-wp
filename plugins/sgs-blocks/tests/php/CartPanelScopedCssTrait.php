<?php
/**
 * Test helper for the cart panel tests: the panel's scoped CSS for given block attributes, built in a child
 * process the way CartPanelOptionsTest does it (sgs_cart_panel_css from includes/helpers-cart-panel-css.php).
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

trait CartPanelScopedCssTrait {

	/**
	 * @param array<string, mixed> $attributes Block attributes.
	 * @param bool                 $rtl        Whether the site is right-to-left (WordPress's is_rtl()).
	 * @return string The panel's scoped CSS, joined.
	 */
	private function cart_panel_css( array $attributes, bool $rtl = false ): string {
		$root   = dirname( __DIR__, 2 );
		$script = tempnam( sys_get_temp_dir(), 'sgspanel' );
		$code   = '<?php define( "ABSPATH", "/" ); error_reporting( E_ERROR | E_PARSE );'
			. ' function is_rtl() { return ' . ( $rtl ? 'true' : 'false' ) . '; }'
			. ' require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/scripts/qa/lib/motion-targets-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/render-helpers.php', true ) . ';'
			. ' $attributes = ' . var_export( $attributes, true ) . ';'
			. ' echo json_encode( array( "css" => implode( "\n", sgs_cart_panel_css( $attributes, "sgs-cart-x", true ) ) ) );';
		file_put_contents( $script, $code );
		try {
			$out = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( substr( $out, (int) strpos( $out, '{"css"' ) ), true );
		$this->assertIsArray( $decoded, 'the child process did not return JSON: ' . $out );
		return (string) $decoded['css'];
	}
}
