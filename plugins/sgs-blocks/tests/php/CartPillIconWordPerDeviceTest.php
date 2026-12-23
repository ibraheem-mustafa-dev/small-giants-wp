<?php
/**
 * The cart's text pill shows its icon and its word per device (EC-007): pillShowIcon takes a {desktop,tablet,mobile} object
 * (a saved boolean still means every device) and pillShowWord hides the word on chosen devices. An unset block prints what it
 * printed before.
 *
 * Renders the real src/blocks/cart/render.php through the QA harness with an opt-in WooCommerce presence stub.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter CartPillIconWordPerDeviceTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CartPillIconWordPerDeviceTest extends TestCase {

	/**
	 * The rendered HTML for a cart with these attributes, with the block's uid class replaced by UID.
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 */
	private function html( array $attrs ): string {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$file    = tempnam( sys_get_temp_dir(), 'sgspw' );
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
		return (string) preg_replace( '/sgs-cart-[0-9a-f]{8}/', 'UID', (string) $decoded['html'] );
	}

	/** The wrapper's class list. */
	private function classes( string $html ): string {
		$this->assertSame( 1, preg_match( '/<div class="([^"]*sgs-cart[^"]*)"/', $html, $m ), 'wrapper has classes' );
		return $m[1];
	}

	public function test_an_unset_pill_prints_no_new_class_and_no_icon(): void {
		$html = $this->html( array( 'triggerStyle' => 'pill' ) );
		$this->assertStringNotContainsString( 'pill-word-off', $html );
		$this->assertStringNotContainsString( 'pill-icon', $html );
		$this->assertStringNotContainsString( 'class="sgs-cart__icon"', $html );
	}

	public function test_a_saved_boolean_icon_renders_as_every_device(): void {
		$bool = $this->html( array( 'triggerStyle' => 'pill', 'pillShowIcon' => true ) );
		$this->assertStringContainsString( 'sgs-cart--pill-icon', $this->classes( $bool ) );
		$this->assertStringContainsString( 'class="sgs-cart__icon"', $bool );
		$this->assertStringNotContainsString( 'pill-icon-off', $bool );
		$this->assertStringNotContainsString( 'pill-word-off', $bool );
		$obj = $this->html( array( 'triggerStyle' => 'pill', 'pillShowIcon' => array( 'desktop' => true ) ) );
		$this->assertSame( $bool, $obj, 'a desktop-only object inherits to every device, the same as the boolean' );
	}

	public function test_a_phone_pill_with_the_icon_and_no_word(): void {
		$html    = $this->html(
			array(
				'triggerStyle'       => 'icon',
				'triggerStyleMobile' => 'pill',
				'pillShowIcon'       => array( 'mobile' => true ),
				'pillShowWord'       => array( 'desktop' => true, 'mobile' => false ),
			)
		);
		$classes = $this->classes( $html );
		$this->assertStringContainsString( 'sgs-cart--pill-sm', $classes );
		$this->assertStringContainsString( 'sgs-cart--pill-word-off-sm', $classes );
		$this->assertStringNotContainsString( 'pill-word-off-lg', $classes );
		$this->assertStringNotContainsString( 'pill-word-off-md', $classes );
		$this->assertStringContainsString( 'sgs-cart--pill-icon', $classes );
		$this->assertStringNotContainsString( 'pill-icon-off', $classes );
		$this->assertStringContainsString( 'class="sgs-cart__icon"', $html );
	}

	public function test_an_icon_hidden_on_one_pill_device_prints_its_off_class(): void {
		$classes = $this->classes(
			$this->html(
				array(
					'triggerStyle' => 'pill',
					'pillShowIcon' => array( 'desktop' => true, 'mobile' => false ),
				)
			)
		);
		$this->assertStringContainsString( 'sgs-cart--pill-icon ', $classes . ' ' );
		$this->assertStringContainsString( 'sgs-cart--pill-icon-off-sm', $classes );
		$this->assertStringNotContainsString( 'pill-icon-off-lg', $classes );
		$this->assertStringNotContainsString( 'pill-icon-off-md', $classes );
	}

	public function test_a_hidden_word_on_a_device_that_shows_the_icon_style_prints_nothing(): void {
		$classes = $this->classes(
			$this->html(
				array(
					'triggerStyle'       => 'pill',
					'triggerStyleMobile' => 'icon',
					'pillShowWord'       => array( 'desktop' => true, 'mobile' => false ),
				)
			)
		);
		$this->assertStringNotContainsString( 'pill-word-off', $classes );
	}

	public function test_the_stylesheet_hides_the_word_and_the_icon_per_device(): void {
		$css = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/cart/style.css' );
		foreach ( array( 'lg', 'md', 'sm' ) as $tier ) {
			$this->assertMatchesRegularExpression( '/\.sgs-cart\.sgs-cart--pill-word-off-' . $tier . ' \.sgs-cart__pill-label\s*\{\s*display:\s*none/', $css, "word rule for $tier" );
			$this->assertMatchesRegularExpression( '/\.sgs-cart\.sgs-cart--pill-icon-off-' . $tier . ' \.sgs-cart__icon\s*\{\s*display:\s*none/', $css, "icon rule for $tier" );
		}
	}
	public function test_a_pill_device_with_neither_icon_nor_word_shows_its_count_at_zero(): void {
		$html = $this->html(
			array(
				'triggerStyle'       => 'pill',
				'triggerStyleMobile' => 'icon',
				'pillShowWord'       => array( 'desktop' => false ),
			)
		);
		$this->assertStringContainsString( 'data-show-zero-any="true"', $html, 'the bare pill keeps its count on an empty cart' );
		$this->assertSame( 1, substr_count( $html, ':not(.sgs-cart--has-items) .sgs-cart__badge{display:none}' ), 'only the icon-style phone hides a zero count; the bare pill desktop and tablet show it' );
		$plain = $this->html( array( 'triggerStyle' => 'pill', 'pillShowWord' => array( 'mobile' => false ), 'pillShowIcon' => true ) );
		$this->assertStringContainsString( 'data-show-zero-any="false"', $plain, 'a pill that keeps its icon is unchanged' );
	}
}
