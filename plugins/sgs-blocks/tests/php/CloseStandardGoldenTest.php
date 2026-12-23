<?php
/**
 * The close-button set (closeIconSize, closeIconStrokeWidth, closeSize) prints the same CSS for the same saved value as the
 * setting it replaced did. `tests/fixtures/close-standard/golden-css.json` holds, for each case, the CSS the pre-standard code
 * printed for the legacy attributes (captured from the code before the move: sgs/cart panelCloseSize, panelCloseStrokeWidth and
 * panelCloseTapSize; sgs/nav-drawer's own names; the shop filter panel's sgsShopCloseIconSize and sgsShopCloseIconStroke), and the
 * standard-named attributes that carry the same value. The new code, run on the standard names, must print exactly that CSS.
 *
 * Two cases differ on purpose and say how in the fixture's `expected` field: the filter panel's stroke was a bare number ("3")
 * and is now a length ("3px"), so the custom property it prints is `3px` where it printed `3` (the same line width, the theme's
 * own fallback is `2px`); the cart's tap area was a per-device object and is one length now.
 *
 * Run: php vendor/bin/phpunit --filter CloseStandardGoldenTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CloseStandardGoldenTest extends TestCase {

	/**
	 * The CSS a block prints for these attributes, in a child process.
	 *
	 * @param string               $block 'cart' | 'drawer' | 'filters'.
	 * @param array<string, mixed> $attrs Attributes.
	 */
	private function css( string $block, array $attrs ): string {
		$root = dirname( __DIR__, 2 );
		if ( 'drawer' === $block ) {
			$file = tempnam( sys_get_temp_dir(), 'sgscs' );
			file_put_contents( $file, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
			try {
				$out = (string) sgs_shell_exec(
					escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $root . '/scripts/qa/lib/render-css-harness.php' ) . ' --slug sgs/nav-drawer --attrs-file ' . escapeshellarg( $file )
					. ' --context-file ' . escapeshellarg( $file ) . ' --global-settings-file ' . escapeshellarg( $file ) . ' 2>&1'
				);
			} finally {
				@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			}
			$decoded = json_decode( substr( $out, (int) strpos( $out, '{"ok"' ) ), true );
			$this->assertTrue( $decoded['ok'] ?? false, 'render failed: ' . $out );
			return (string) $decoded['css'];
		}
		$script = tempnam( sys_get_temp_dir(), 'sgscs' );
		$code   = '<?php define( "ABSPATH", "/" ); error_reporting( E_ERROR | E_PARSE );'
			. ' require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/scripts/qa/lib/motion-targets-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/render-helpers.php', true ) . ';'
			. ' $attributes = ' . var_export( $attrs, true ) . ';';
		if ( 'cart' === $block ) {
			$code .= ' echo json_encode( array( "css" => implode( "\n", sgs_cart_panel_css( $attributes, "sgs-cart-x", true ) ) ) );';
		} else {
			$code .= ' require ' . var_export( $root . '/includes/woocommerce/shop-settings/css.php', true ) . ';'
				. ' echo json_encode( array( "css" => \SGS\Blocks\sgs_shop_set_filters_css( $attributes, "sgs-shop-set-abc12345" ) ) );';
		}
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

	/**
	 * The golden cases.
	 *
	 * @return array<string, array{0: array<string, mixed>}>
	 */
	public static function cases(): array {
		$file  = dirname( __DIR__ ) . '/fixtures/close-standard/golden-css.json';
		$cases = json_decode( (string) file_get_contents( $file ), true, 512, JSON_THROW_ON_ERROR );
		$out   = array();
		foreach ( $cases as $case ) {
			$out[ $case['id'] ] = array( $case );
		}
		return $out;
	}

	/**
	 * Strip the block's random scope class, so a case compares on what is printed.
	 *
	 * @param string $css CSS.
	 */
	private static function plain( string $css ): string {
		return str_replace( "\n", '', (string) preg_replace( '/sgs-nav-drawer-[0-9a-f]{8}/', 'sgs-nav-drawer-X', $css ) );
	}

	/**
	 * @dataProvider cases
	 * @param array<string, mixed> $case One golden case.
	 */
	public function test_the_standard_names_print_what_the_legacy_names_printed( array $case ): void {
		$expected = $case['expected'] ?? $case['css'];
		$this->assertSame(
			self::plain( (string) $expected ),
			self::plain( $this->css( (string) $case['block'], (array) $case['newAttrs'] ) ),
			$case['id']
		);
	}

	/**
	 * Negative control: the legacy names print nothing now, so the golden comparison cannot pass on stale attributes.
	 *
	 * @dataProvider cases
	 * @param array<string, mixed> $case One golden case.
	 */
	public function test_the_legacy_names_print_nothing_any_more( array $case ): void {
		if ( 'drawer' === $case['block'] || array() === $case['legacyAttrs'] || $case['legacyAttrs'] === $case['newAttrs'] ) {
			$this->markTestSkipped( 'the drawer keeps its names; an unset case has no legacy names' );
		}
		$this->assertSame( '', $this->css( (string) $case['block'], (array) $case['legacyAttrs'] ), $case['id'] );
	}

	public function test_the_tap_floor_flag_follows_the_icon_size_at_each_device(): void {
		$script = tempnam( sys_get_temp_dir(), 'sgscs' );
		$root   = dirname( __DIR__, 2 );
		file_put_contents(
			$script,
			'<?php define( "ABSPATH", "/" ); error_reporting( E_ERROR | E_PARSE );'
			. ' require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/scripts/qa/lib/motion-targets-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/render-helpers.php', true ) . ';'
			. ' echo json_encode( array( "rules" => sgs_close_tap_floor_css( ".u.sgs-cart__panel", array( "desktop" => "20px", "mobile" => "16px" ), "--sgs-cart-close-tap-min" ), "none" => sgs_close_tap_floor_css( ".u", array(), "--v" ) ) );'
		);
		try {
			$out = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( substr( $out, (int) strpos( $out, '{"rules"' ) ), true );
		$this->assertIsArray( $decoded, $out );
		$this->assertSame( array(), $decoded['none'] );
		$this->assertCount( 2, $decoded['rules'] );
		$this->assertSame( '.u.sgs-cart__panel{--sgs-cart-close-tap-min:0px;}', $decoded['rules'][0] );
		$this->assertStringStartsWith( '@media', $decoded['rules'][1] );
		$this->assertStringContainsString( '{.u.sgs-cart__panel{--sgs-cart-close-tap-min:0px;}}', $decoded['rules'][1] );
	}
}
