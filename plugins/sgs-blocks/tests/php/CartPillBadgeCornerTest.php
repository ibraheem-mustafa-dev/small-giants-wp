<?php
/**
 * The cart pill's count sits on the pill's top-right corner per device (pillBadgePosition 'absolute'), out of the pill's width as
 * on the icon button, so a phone pill that keeps its border and icon and drops its word is no wider than the draft's. An unset
 * block prints what it printed before.
 *
 * Renders the real src/blocks/cart/render.php through the QA harness with an opt-in WooCommerce presence stub.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter CartPillBadgeCornerTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CartPillBadgeCornerTest extends TestCase {

	/**
	 * The wrapper's class list for a cart with these attributes.
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 */
	private function classes( array $attrs ): string {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$file    = tempnam( sys_get_temp_dir(), 'sgspb' );
		file_put_contents( $file, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		try {
			$out = (string) sgs_shell_exec(
				escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $harness ) . ' --slug sgs/cart --attrs-file ' . escapeshellarg( $file )
				. ' --context-file ' . escapeshellarg( $file ) . ' --global-settings-file ' . escapeshellarg( $file ) . ' --stub-woocommerce 2>&1'
			);
		} finally {
			@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$start   = strpos( $out, '{"ok"' );
		$decoded = json_decode( false === $start ? $out : substr( $out, $start ), true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render failed' );
		$this->assertSame( 1, preg_match( '/<div class="([^"]*sgs-cart[^"]*)"/', (string) $decoded['html'], $m ), 'wrapper has classes' );
		return $m[1];
	}

	public function test_a_phone_pill_with_its_count_on_the_corner_prints_the_phone_corner_class(): void {
		$classes = $this->classes(
			array(
				'triggerStyle'      => 'pill',
				'pillCountStyle'    => 'bubble',
				'pillShowIcon'      => array( 'desktop' => false, 'mobile' => true ),
				'pillShowWord'      => array( 'desktop' => true, 'mobile' => false ),
				'pillBadgePosition' => array( 'mobile' => 'absolute' ),
			)
		);
		$this->assertStringContainsString( 'sgs-cart--pill-badge-absolute-sm', $classes );
		$this->assertStringNotContainsString( 'pill-badge-absolute-lg', $classes );
		$this->assertStringNotContainsString( 'pill-badge-absolute-md', $classes );
	}

	public function test_a_desktop_corner_inherits_down_and_a_static_device_stops_it(): void {
		$classes = $this->classes(
			array(
				'triggerStyle'      => 'pill',
				'pillBadgePosition' => array( 'desktop' => 'absolute', 'tablet' => 'static' ),
			)
		);
		$this->assertStringContainsString( 'sgs-cart--pill-badge-absolute-lg', $classes );
		$this->assertStringNotContainsString( 'pill-badge-absolute-md', $classes );
		$this->assertStringNotContainsString( 'pill-badge-absolute-sm', $classes, 'mobile inherits the tablet static' );
	}

	public function test_an_unset_pill_and_an_icon_device_print_no_corner_class(): void {
		$this->assertStringNotContainsString( 'pill-badge-absolute', $this->classes( array( 'triggerStyle' => 'pill', 'pillCountStyle' => 'bubble' ) ) );
		$classes = $this->classes(
			array(
				'triggerStyle'       => 'pill',
				'triggerStyleMobile' => 'icon',
				'pillBadgePosition'  => array( 'desktop' => 'absolute' ),
			)
		);
		$this->assertStringContainsString( 'sgs-cart--pill-badge-absolute-lg', $classes );
		$this->assertStringNotContainsString( 'pill-badge-absolute-sm', $classes, 'an icon device keeps its own overlay badge and needs no class' );
	}

	public function test_the_stylesheet_puts_the_count_on_the_corner_after_the_in_flow_bubble(): void {
		$css    = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/cart/style.css' );
		$bubble = strrpos( $css, '.sgs-cart--pill-count-bubble .sgs-cart__badge {' );
		foreach ( array( 'lg', 'md', 'sm' ) as $tier ) {
			$this->assertSame( 1, preg_match( '/\.sgs-cart\.sgs-cart--pill-badge-absolute-' . $tier . ' \.sgs-cart__badge\s*\{[^}]*position:\s*absolute/', $css, $m, PREG_OFFSET_CAPTURE ), "corner rule for $tier" );
			$this->assertGreaterThan( $bubble, $m[0][1], "the $tier corner rule follows the in-flow bubble rules, so it wins at equal specificity" );
		}
	}
}
