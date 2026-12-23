<?php
/**
 * Tests: the buy box fires WooCommerce's `woocommerce_after_add_to_cart_form` after its own cart form, where payment
 * gateways print, with the global product set, once, and only on the product's own page (not when the block is pinned
 * onto another page). Payment Plugins for Stripe 4.x places its Apple Pay and Google Pay buttons on
 * `woocommerce_before_add_to_cart_form` (picks the slot) and `woocommerce_after_add_to_cart_button` (prints), so a plain
 * add flow fires those two inside `.sgs-buybox__express`, with a hidden quantity of 1; a guided flow, a modal and the
 * `sgs_buybox_express_buttons` filter switch that off.
 *
 * Run with: vendor/bin/phpunit --filter BuyboxExpressPayHookTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BuyboxSnapshotTest.php';

final class BuyboxExpressPayHookTest extends TestCase {

	private const TAG    = 'woocommerce_after_add_to_cart_form';
	private const BEFORE = 'woocommerce_before_add_to_cart_form';
	private const BUTTON = 'woocommerce_after_add_to_cart_button';
	/** The class the buy box detects Payment Plugins for Stripe by (a loaded-class check). */
	private const PLUGIN_CLASS = 'PaymentPlugins\Stripe\Checkout\ExpressCheckoutRenderer';

	/** Whether the stand-in for the payment plugin is declared in the rendering process. */
	private static bool $plugin = true;

	protected function tearDown(): void {
		self::$plugin = true;
	}

	private static function html( array $attrs, array $context, ?array $queried, bool $listener = true, string $fixture = 'standard', string $tags = '', ?bool $filter = null ): string {
		putenv( 'SGS_QA_ECHO_ACTIONS=' . ( $listener ? ( '' !== $tags ? $tags : self::TAG ) : '' ) );
		putenv( self::$plugin ? 'SGS_QA_DECLARE_CLASSES=' . self::PLUGIN_CLASS : 'SGS_QA_DECLARE_CLASSES' );
		putenv( null === $filter ? 'SGS_QA_FILTER_RETURNS' : 'SGS_QA_FILTER_RETURNS=' . json_encode( array( 'sgs_buybox_express_buttons' => $filter ) ) );
		try {
			return BuyboxSnapshotTest::render_fixture( $fixture, $attrs, $context, array(), false, $queried );
		} finally {
			putenv( 'SGS_QA_ECHO_ACTIONS' );
			putenv( 'SGS_QA_FILTER_RETURNS' );
			putenv( 'SGS_QA_DECLARE_CLASSES' );
		}
	}

	/** The product page of the standard fixture's product turned simple, rendered with WooCommerce's price functions (a simple product's manifest reads them). */
	private static function simple_product_page(): string {
		$dir     = __DIR__ . '/../fixtures/buybox';
		$fixture = json_decode( (string) file_get_contents( $dir . '/standard.json' ), true, 512, JSON_THROW_ON_ERROR );
		$fixture['product'] = array_merge( $fixture['product'], array( 'type' => 'simple', 'price' => '9', 'sku' => 'LC-1' ) );
		$fixture['context'] = array( 'postId' => 52 );
		$fixture['queried'] = array( 'id' => 52, 'post_type' => 'product' );
		$cmd   = escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $dir . '/flow-render-wrapper.php' ) . ' --slug sgs/buybox --motion-targets';
		$files = array();
		foreach ( array( 'attrs', 'product', 'manifest', 'context', 'queried' ) as $key ) {
			$files[ $key ] = tempnam( sys_get_temp_dir(), 'sgsep' );
			file_put_contents( $files[ $key ], json_encode( $fixture[ $key ] ?? new stdClass(), JSON_THROW_ON_ERROR ) );
			$cmd .= ' --' . $key . '-file ' . escapeshellarg( $files[ $key ] );
		}
		try {
			$out = (string) sgs_shell_exec( $cmd . ' 2>&1' );
		} finally {
			array_map( 'unlink', $files );
		}
		$start   = strpos( $out, '{"ok"' );
		$decoded = false === $start ? null : json_decode( substr( $out, $start ), true );
		if ( ! is_array( $decoded ) || ! ( $decoded['ok'] ?? false ) ) {
			throw new RuntimeException( 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		}
		return (string) $decoded['html'];
	}

	private static function all_tags(): string {
		return self::TAG . ',' . self::BEFORE . ',' . self::BUTTON;
	}

	private static function product_page( array $attrs = array(), string $fixture = 'standard', ?bool $filter = null ): string {
		return self::html( $attrs, array( 'postId' => 52 ), array( 'id' => 52, 'post_type' => 'product' ), true, $fixture, self::all_tags(), $filter );
	}

	public function test_it_fires_once_after_the_form_with_the_product_set_on_the_product_page(): void {
		$html = self::html( array(), array( 'postId' => 52 ), array( 'id' => 52, 'post_type' => 'product' ) );
		$this->assertSame( 1, substr_count( $html, '<!--action:' . self::TAG . ' product=52-->' ) );
		$this->assertGreaterThan( (int) strpos( $html, '</form>' ), (int) strpos( $html, '<!--action:' ), 'it prints after the cart form' );
	}

	public function test_it_does_not_fire_when_the_block_is_pinned_on_another_page(): void {
		$html = self::html( array( 'buyboxProductId' => 52 ), array( 'postId' => 99 ), array( 'id' => 99, 'post_type' => 'page' ) );
		$this->assertStringNotContainsString( '<!--action:', $html );
	}

	public function test_it_does_not_fire_outside_a_singular_product_view_or_with_no_listener(): void {
		$this->assertStringNotContainsString( '<!--action:', self::html( array(), array( 'postId' => 52 ), null ), 'no queried product (an archive or an editor preview)' );
		$this->assertStringNotContainsString( '<!--action:', self::html( array(), array( 'postId' => 52 ), array( 'id' => 52, 'post_type' => 'product' ), false ), 'nothing attached: nothing runs' );
	}

	public function test_a_plain_add_flow_fires_the_two_payment_plugin_hooks_inside_the_express_wrapper_with_a_quantity(): void {
		$html = self::product_page();
		$this->assertSame( 1, substr_count( $html, '<!--action:' . self::BEFORE . ' product=52-->' ) );
		$this->assertSame( 1, substr_count( $html, '<!--action:' . self::BUTTON . ' product=52-->' ) );
		$this->assertSame( 1, substr_count( $html, '<!--action:' . self::TAG . ' product=52-->' ) );
		$start = (int) strpos( $html, '<div class="sgs-buybox__express"' );
		$end   = (int) strpos( $html, '</div>', $start );
		$this->assertGreaterThan( (int) strpos( $html, '</form>' ), $start, 'the wrapper prints after the cart form' );
		$this->assertLessThan( $end, (int) strpos( $html, '<!--action:' . self::BUTTON ), 'the buttons sit inside the wrapper' );
		$this->assertGreaterThan( $start, (int) strpos( $html, 'name="quantity" value="1"' ), 'the hidden quantity sits inside the wrapper' );
		$this->assertStringContainsString( ' inert>', substr( $html, $start, $end - $start + 6 ), 'inert until the store has matched the plugin to the buy box' );
		$this->assertStringContainsString( 'data-wp-watch="callbacks.syncExpress"', $html );
		$this->assertLessThan( (int) strpos( $html, '<!--action:' . self::TAG ), $end, 'the generic after-form hook still fires after the wrapper' );
	}

	public function test_it_prints_the_wrapper_when_only_the_after_button_hook_has_a_listener(): void {
		$html = self::html( array(), array( 'postId' => 52 ), array( 'id' => 52, 'post_type' => 'product' ), true, 'standard', self::BUTTON );
		$this->assertStringContainsString( 'sgs-buybox__express', $html );
	}

	public function test_a_guided_flow_and_a_modal_add_print_no_express_buttons(): void {
		$guided = self::product_page( array(), 'guided' );
		$this->assertStringNotContainsString( 'sgs-buybox__express', $guided );
		$this->assertStringNotContainsString( '<!--action:' . self::BUTTON, $guided );
		$modal = self::product_page( array( 'addToCartAction' => 'modal', 'addToCartModalId' => 'sgs-test-modal' ) );
		$this->assertStringNotContainsString( 'sgs-buybox__express', $modal );
	}

	public function test_the_filter_switches_the_express_buttons_off_or_on_per_product(): void {
		$this->assertStringNotContainsString( 'sgs-buybox__express', self::product_page( array(), 'standard', false ) );
		$this->assertSame( 1, substr_count( self::product_page( array(), 'standard', false ), '<!--action:' . self::TAG . ' product=52-->' ), 'the generic hook still fires' );
		$this->assertStringContainsString( 'sgs-buybox__express', self::product_page( array(), 'guided', true ), 'a filter returning true overrides the guided default' );
	}

	public function test_the_express_buttons_follow_the_same_page_guards_as_the_after_form_hook(): void {
		$pinned = self::html( array( 'buyboxProductId' => 52 ), array( 'postId' => 99 ), array( 'id' => 99, 'post_type' => 'page' ), true, 'standard', self::all_tags() );
		$this->assertStringNotContainsString( 'sgs-buybox__express', $pinned );
		$archive = self::html( array(), array( 'postId' => 52 ), null, true, 'standard', self::all_tags() );
		$this->assertStringNotContainsString( 'sgs-buybox__express', $archive );
		$this->assertStringNotContainsString( 'sgs-buybox__express', self::html( array(), array( 'postId' => 52 ), array( 'id' => 52, 'post_type' => 'product' ), false ), 'nothing attached: nothing prints' );
	}

	public function test_without_the_payment_plugin_the_output_is_byte_identical_to_before_the_feature(): void {
		self::$plugin = false;
		$before_the_feature = self::html( array(), array( 'postId' => 52 ), array( 'id' => 52, 'post_type' => 'product' ), true, 'standard', self::TAG );
		$all_hooks_listening = self::product_page();
		$this->assertSame( BuyboxSnapshotTest::norm( $before_the_feature ), BuyboxSnapshotTest::norm( $all_hooks_listening ), 'only the after-form hook fires; no wrapper, no note, no quantity field' );
		$this->assertStringNotContainsString( 'sgs-buybox__express', $all_hooks_listening );
		$this->assertStringNotContainsString( 'name="quantity"', $all_hooks_listening );
		$this->assertStringNotContainsString( '<!--action:' . self::BEFORE, $all_hooks_listening );
		$this->assertStringNotContainsString( '<!--action:' . self::BUTTON, $all_hooks_listening );
	}

	public function test_without_the_payment_plugin_a_site_hooking_only_the_button_hooks_prints_nothing_new(): void {
		self::$plugin = false;
		$html = self::html( array(), array( 'postId' => 52 ), array( 'id' => 52, 'post_type' => 'product' ), true, 'standard', self::BEFORE . ',' . self::BUTTON );
		$this->assertStringNotContainsString( '<!--action:', $html );
		$this->assertStringNotContainsString( 'sgs-buybox__express', $html );
	}

	public function test_with_the_payment_plugin_the_wrapper_and_its_reason_note_print_by_default(): void {
		$html = self::product_page();
		$this->assertStringContainsString( '<div class="sgs-buybox__express" data-state="unavailable" inert>', $html );
		$this->assertStringContainsString( '<p class="sgs-buybox__express-note sgs-sr-only">', $html );
		$this->assertStringNotContainsString( 'aria-live', substr( $html, (int) strpos( $html, 'sgs-buybox__express-note' ), 200 ), 'a static note: a live region would announce on every pick change' );
		$this->assertLessThan( (int) strpos( $html, '<div class="sgs-buybox__express"' ), (int) strpos( $html, 'sgs-buybox__express-note' ), 'the note sits beside the wrapper, outside it' );
	}

	public function test_the_note_asks_for_options_only_where_the_product_has_them(): void {
		$this->assertStringContainsString( 'once the options above are chosen.</p>', self::product_page(), 'a variable product waits for its chosen options' );
		putenv( 'SGS_QA_ECHO_ACTIONS=' . self::all_tags() );
		putenv( 'SGS_QA_DECLARE_CLASSES=' . self::PLUGIN_CLASS );
		try {
			$html = self::simple_product_page();
		} finally {
			putenv( 'SGS_QA_ECHO_ACTIONS' );
			putenv( 'SGS_QA_DECLARE_CLASSES' );
		}
		$this->assertStringContainsString( '<p class="sgs-buybox__express-note sgs-sr-only">', $html, 'the simple product prints the express buttons and their note' );
		$this->assertStringContainsString( 'once the choices above are complete.</p>', $html, 'MUST FAIL: a simple product shopper is told the choices above, not options' );
		$this->assertStringNotContainsString( 'options above are chosen', $html, 'MUST FAIL: no product with nothing to choose is asked to choose options' );
	}

	public function test_the_filter_false_with_the_plugin_present_prints_nothing(): void {
		$html = self::product_page( array(), 'standard', false );
		$this->assertStringNotContainsString( 'sgs-buybox__express', $html );
		$this->assertStringNotContainsString( 'name="quantity"', $html );
		$this->assertStringNotContainsString( '<!--action:' . self::BUTTON, $html );
	}

	public function test_the_filter_true_without_the_plugin_prints_the_wrapper(): void {
		self::$plugin = false;
		$html         = self::product_page( array(), 'standard', true );
		$this->assertStringContainsString( 'sgs-buybox__express', $html );
		$this->assertStringContainsString( 'name="quantity" value="1"', $html );
	}

	public function test_the_hidden_quantity_sits_outside_the_cart_form(): void {
		$html = self::product_page();
		$this->assertGreaterThan( (int) strpos( $html, '</form>' ), (int) strpos( $html, 'name="quantity" value="1"' ) );
	}
}
