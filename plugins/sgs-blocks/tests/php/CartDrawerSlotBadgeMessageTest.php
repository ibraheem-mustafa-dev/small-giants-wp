<?php
/**
 * sgs/cart: the panel's extras area (its inner blocks, Spec 27 FR-30-17), the gift note block printed inside it, the count
 * badge's place and centring, and the switch for the "added to basket" message.
 *
 * Renders the real render.php files through the QA harness.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter CartDrawerSlotBadgeMessageTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CartDrawerSlotBadgeMessageTest extends TestCase {

	/**
	 * Render a block through the harness.
	 *
	 * @param string               $slug    Block name.
	 * @param array<string, mixed> $attrs   Block attributes.
	 * @param array<int, string>   $extra   Further harness arguments.
	 * @param array<string, mixed> $context Block context.
	 * @param string               $prepend A PHP file loaded before the harness.
	 * @return array<string, mixed> The harness's JSON.
	 */
	private function render( string $slug, array $attrs, array $extra = array(), array $context = array(), string $prepend = 'wc-active-stub.php' ): array {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$files   = array(
			'--attrs-file'   => (string) json_encode( (object) $attrs, JSON_THROW_ON_ERROR ),
			'--context-file' => (string) json_encode( (object) $context, JSON_THROW_ON_ERROR ),
		);
		$paths   = array();
		$command = escapeshellarg( PHP_BINARY ) . ' -d auto_prepend_file=' . escapeshellarg( __DIR__ . '/stubs/' . $prepend )
			. ' ' . escapeshellarg( $harness ) . ' --slug ' . escapeshellarg( $slug ) . ' --stub-woocommerce --interactivity-state';
		foreach ( $files as $flag => $body ) {
			$path = tempnam( sys_get_temp_dir(), 'sgsds' );
			file_put_contents( $path, $body );
			$paths[]  = $path;
			$command .= ' ' . $flag . ' ' . escapeshellarg( $path );
		}
		foreach ( $extra as $arg ) {
			if ( 0 === strpos( $arg, '--content=' ) ) {
				$path = tempnam( sys_get_temp_dir(), 'sgsdc' );
				file_put_contents( $path, substr( $arg, 10 ) );
				$paths[]  = $path;
				$command .= ' --content-file ' . escapeshellarg( $path );
			}
		}
		try {
			$out = (string) sgs_shell_exec( $command . ' 2>&1' );
		} finally {
			foreach ( $paths as $path ) {
				@unlink( $path ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			}
		}
		$start   = strpos( $out, '{"ok"' );
		$decoded = json_decode( false === $start ? $out : substr( $out, $start ), true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render failed: ' . $out );
		return $decoded;
	}

	private const NOTE = '<p class="my-extra">Free returns</p>';

	public function test_a_drawer_with_inner_blocks_prints_a_hidden_extras_area_under_the_lines(): void {
		$html = $this->render( 'sgs/cart', array( 'displayMode' => 'drawer' ), array( '--content=' . self::NOTE ) )['html'];
		$this->assertMatchesRegularExpression( '/<div class="sgs-cart__panel-extras sgs-cart__panel-extras--after-items" data-sgs-cart-extras data-sgs-cart-after-rows hidden><p class="my-extra">Free returns<\/p><\/div>/', $html );
		$this->assertLessThan( strpos( $html, 'data-sgs-cart-footer' ), strpos( $html, 'data-sgs-cart-extras' ), 'before the footer' );
	}

	public function test_the_extras_area_sits_where_it_is_asked_to(): void {
		$above = $this->render( 'sgs/cart', array( 'displayMode' => 'flyout', 'panelExtrasPlacement' => 'above-totals' ), array( '--content=' . self::NOTE ) )['html'];
		$this->assertStringContainsString( 'sgs-cart__panel-extras--above-totals" data-sgs-cart-extras hidden>', $above, 'a sibling of the list, not moved into it' );
		$this->assertLessThan( strpos( $above, 'data-sgs-cart-footer' ), strpos( $above, 'data-sgs-cart-extras' ) );

		$below = $this->render( 'sgs/cart', array( 'displayMode' => 'drawer', 'panelExtrasPlacement' => 'below-totals' ), array( '--content=' . self::NOTE ) )['html'];
		$this->assertGreaterThan( strpos( $below, 'sgs-cart__panel-checkout' ), strpos( $below, 'data-sgs-cart-extras' ), 'under the footer buttons' );
	}

	public function test_a_cart_with_no_inner_blocks_or_no_panel_prints_no_extras_area(): void {
		$this->assertStringNotContainsString( 'data-sgs-cart-extras', $this->render( 'sgs/cart', array( 'displayMode' => 'drawer' ) )['html'] );
		$this->assertStringNotContainsString( 'Free returns', $this->render( 'sgs/cart', array( 'displayMode' => 'link' ), array( '--content=' . self::NOTE ) )['html'] );
	}

	public function test_the_extras_area_takes_its_own_padding_and_unset_prints_none(): void {
		$set = $this->render( 'sgs/cart', array( 'displayMode' => 'drawer', 'panelExtrasPadding' => array( 'desktop' => array( 'top' => '4px', 'left' => '24px' ) ) ), array( '--content=' . self::NOTE ) );
		$this->assertMatchesRegularExpression( '/ \.sgs-cart__panel-extras\{[^}]*padding-top:4px/', $set['css'] );
		$this->assertStringNotContainsString( '.sgs-cart__panel-extras{', $this->render( 'sgs/cart', array( 'displayMode' => 'drawer' ) )['css'] );
	}

	public function test_the_panel_is_its_own_motion_state_host(): void {
		foreach ( array( 'drawer', 'flyout' ) as $mode ) {
			$this->assertMatchesRegularExpression( '/data-sgs-cart-mode="' . $mode . '" data-sgs-motion-state=""/', $this->render( 'sgs/cart', array( 'displayMode' => $mode ) )['html'] );
		}
		$this->assertStringNotContainsString( 'data-sgs-motion-state', $this->render( 'sgs/cart', array( 'displayMode' => 'link' ) )['html'] );
	}

	public function test_the_added_message_switch_reaches_the_toast_store_and_the_default_says_nothing(): void {
		$off = $this->render( 'sgs/cart', array( 'showAddedMessage' => false ) );
		$this->assertTrue( $off['interactivityState']['sgs/toast']['hideSuccess'] ?? null );
		foreach ( array( array(), array( 'showAddedMessage' => true ) ) as $attrs ) {
			$on = $this->render( 'sgs/cart', $attrs );
			$this->assertArrayNotHasKey( 'sgs/toast', (array) $on['interactivityState'] );
		}
	}

	public function test_the_badge_offset_prints_per_device_and_unset_prints_nothing(): void {
		$css = $this->render(
			'sgs/cart',
			array(
				'badgeTop'   => array( 'desktop' => '4px', 'mobile' => '-6px' ),
				'badgeRight' => array( 'desktop' => '0.25rem', 'tablet' => '8px;color:red' ),
			)
		)['css'];
		$this->assertMatchesRegularExpression( '/--sgs-cart-badge-top:4px/', $css );
		$this->assertMatchesRegularExpression( '/@media[^{]*767[^{]*\{[^}]*--sgs-cart-badge-top:-6px/', $css, 'an overhang on phones' );
		$this->assertStringContainsString( '--sgs-cart-badge-right:0.25rem', $css );
		$this->assertStringNotContainsString( 'color:red', $css );
		$this->assertStringNotContainsString( 'sgs-cart-badge-top', $this->render( 'sgs/cart', array() )['css'] );
	}

	public function test_the_badge_centres_its_digit_with_flex_and_keeps_its_old_place_unset(): void {
		$css = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/cart/style.css' );
		$this->assertMatchesRegularExpression( '/(?m)^\.sgs-cart__badge--visible \{\s*display:\s*flex;\s*align-items:\s*center;\s*justify-content:\s*center;/', $css );
		$this->assertMatchesRegularExpression( '/top:\s*var\(--sgs-cart-badge-top, 2px\);\s*right:\s*var\(--sgs-cart-badge-right, 2px\);/', $css );
		$this->assertSame( 3, preg_match_all( '/top:\s*var\(--sgs-cart-badge-top, -6px\);\s*right:\s*var\(--sgs-cart-badge-right, -6px\);/', $css ), 'the three pill corner rules' );
	}

	public function test_a_gift_note_inside_the_cart_prints_its_own_box_with_no_shoppers_value(): void {
		$html = $this->render(
			'sgs/gift-order',
			array( 'basketLabel' => 'This is a gift', 'basketHelp' => 'We leave the prices off.', 'messageLimit' => 200 ),
			array(),
			array( 'sgs/cartDisplayMode' => 'drawer' ),
			'gift-order-stored-value-prepend.php'
		)['html'];
		$this->assertStringContainsString( 'sgs-gift-order--product', $html, 'the box the view script drives' );
		$this->assertStringContainsString( 'We leave the prices off.', $html );
		$this->assertStringContainsString( 'maxlength="200"', $html );
		$this->assertStringNotContainsString( 'Sam', $html, 'a cached page must not carry a stored name' );
		$this->assertStringNotContainsString( 'from all of us', $html );
		$this->assertStringNotContainsString( "checked='checked'", $html );
	}

	public function test_a_gift_note_outside_a_cart_still_prints_the_placeholder(): void {
		$html = $this->render( 'sgs/gift-order', array(), array(), array(), 'gift-order-render-prepend.php' )['html'];
		$this->assertStringContainsString( 'data-block-name="sgs/gift-order"', $html );
		$this->assertStringNotContainsString( 'sgs-gift-order--product', $html );
	}

	public function test_two_gift_boxes_on_one_page_get_different_ids(): void {
		$root   = dirname( __DIR__, 2 );
		$script = tempnam( sys_get_temp_dir(), 'sgsid' );
		file_put_contents(
			$script,
			'<?php define( "ABSPATH", "/" ); error_reporting( E_ERROR | E_PARSE );'
			. ' require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. ' function checked() { return ""; } function esc_textarea( $t ) { return $t; } function wp_create_nonce() { return "n"; }'
			. ' require ' . var_export( $root . '/includes/gift-order/helpers-gift-order-product.php', true ) . ';'
			. ' $config = array( "messageLimit" => 200, "basketLabel" => "", "basketHelp" => "", "messageLabel" => "", "messagePlaceholder" => "", "characterCountText" => "" );'
			. ' $value = array( "on" => false, "to" => "", "message" => "" );'
			. ' echo sgs_gift_order_product_html( array(), $config, $value ) . sgs_gift_order_product_html( array(), $config, $value );'
		);
		try {
			$html = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		preg_match_all( '/\sid="([^"]+)"/', $html, $ids );
		$this->assertCount( 4, $ids[1], $html );
		$this->assertCount( 4, array_unique( $ids[1] ), 'no id is printed twice' );
	}
}
