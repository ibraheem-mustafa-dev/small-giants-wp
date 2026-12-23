<?php
/**
 * The basket and checkout use the client's words for the summary heading, the total line and the discount code.
 * Mama's draft: heading "Summary" (WooCommerce: "Cart totals"), last line "Total" (WooCommerce: "Estimated total"), coupon
 * panel "Discount code" (WooCommerce: "Add coupons"). WooCommerce builds all three in JavaScript, so the words go through
 * `includes/woocommerce/checkout-strings.php::sgs_checkout_strings_inject` (the `sgsCheckoutStrings` attribute), which today
 * handles the woocommerce/checkout block only. The change adds the keys `cartTotalsTitle` ('Cart totals'), `totalLabel`
 * ('Estimated total') and `couponTitle` ('Add coupons') on the cart block, and `couponTitle` on the checkout block.
 *
 * Run: php vendor/bin/phpunit --filter CheckoutStringsCartWordingTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

namespace SGS\Blocks\Tests;

use PHPUnit\Framework\TestCase;
use function SGS\Blocks\sgs_checkout_strings_inject;

#[\PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses]
final class CheckoutStringsCartWordingTest extends TestCase {

	protected function setUp(): void {
		if ( ! defined( 'ABSPATH' ) ) {
			define( 'ABSPATH', __DIR__ . '/' );
		}
		$stubs = array(
			'add_filter'          => 'function add_filter( ...$a ) { return true; }',
			'add_action'          => 'function add_action( ...$a ) { return true; }',
			'sanitize_text_field' => 'function sanitize_text_field( $t ) { return trim( strip_tags( (string) $t ) ); }',
			'wp_json_encode'      => 'function wp_json_encode( $v, $f = 0 ) { return json_encode( $v, $f ); }',
			'wp_script_is'        => 'function wp_script_is( $h, $s = "enqueued" ) { return false; }',
			'wp_add_inline_script' => 'function wp_add_inline_script( $h, $js, $pos = "after" ) { $GLOBALS["t_inline"][] = $js; return true; }',
		);
		foreach ( $stubs as $name => $code ) {
			if ( ! function_exists( $name ) ) {
				eval( $code );
			}
		}
		require_once dirname( __DIR__, 2 ) . '/includes/woocommerce/checkout-strings.php';
		$GLOBALS['t_inline'] = array();
	}

	/** The script handed to the page for a block, '' when none. */
	private static function script_for( string $block_name, array $strings ): string {
		$GLOBALS['t_inline'] = array();
		sgs_checkout_strings_inject( '<div>x</div>', array( 'blockName' => $block_name, 'attrs' => array( 'sgsCheckoutStrings' => $strings ) ) );
		return implode( "\n", $GLOBALS['t_inline'] );
	}

	/** Runs the script in node with the named block present on the page and returns the filter's answers for the texts. */
	private static function answers( string $script, string $present_selector, array $texts ): array {
		$file = sys_get_temp_dir() . '/checkout-strings-' . getmypid() . '.js';
		file_put_contents(
			$file,
			'var f=[];global.document={querySelector:function(s){return s==="' . $present_selector . '"?{}:null;}};'
			. 'global.window={wp:{hooks:{addFilter:function(h,n,cb){f.push(cb);}}}};' . $script
			. 'var t=' . json_encode( $texts ) . ';console.log(JSON.stringify(f.length?t.map(function(x){return f[0](x,x,"woocommerce");}):t));'
		);
		$out = trim( (string) sgs_shell_exec( 'node ' . escapeshellarg( $file ) . ' 2>&1' ) );
		unlink( $file );
		return json_decode( $out, true ) ?? array( 'node said: ' . $out );
	}

	public function test_the_cart_block_hands_the_page_the_drafts_summary_total_and_discount_words(): void {
		$script = self::script_for( 'woocommerce/cart', array( 'cartTotalsTitle' => 'Summary', 'totalLabel' => 'Total', 'couponTitle' => 'Discount code' ) );
		$this->assertNotSame( '', $script, 'the cart block with the draft words set hands the page a script (today the cart block is never touched)' );
		$got = self::answers( $script, '.wp-block-woocommerce-cart', array( 'Cart totals', 'Estimated total', 'Add coupons' ) );
		$this->assertSame( array( 'Summary', 'Total', 'Discount code' ), $got, 'on the cart page WooCommerce\'s three strings read as the draft\'s words' );
	}

	public function test_the_checkout_block_can_rename_the_coupon_panel(): void {
		$script = self::script_for( 'woocommerce/checkout', array( 'couponTitle' => 'Discount code' ) );
		$this->assertNotSame( '', $script, 'a couponTitle on the checkout block hands the page a script' );
		$got = self::answers( $script, '.wp-block-woocommerce-checkout', array( 'Add coupons' ) );
		$this->assertSame( array( 'Discount code' ), $got );
	}

	public function test_the_checkout_keys_are_ignored_on_the_cart_and_the_cart_keys_on_the_checkout(): void {
		$this->assertSame( '', self::script_for( 'woocommerce/cart', array( 'summaryTitle' => 'Summary', 'loginLink' => 'Sign in' ) ), 'checkout wording set on the cart block prints nothing' );
		$this->assertSame( '', self::script_for( 'woocommerce/checkout', array( 'cartTotalsTitle' => 'Summary', 'totalLabel' => 'Total' ) ), 'cart wording set on the checkout block prints nothing' );
	}

	public function test_the_checkout_keeps_its_own_words_and_adds_the_coupon_title_beside_them(): void {
		$script = self::script_for( 'woocommerce/checkout', array( 'summaryTitle' => 'Your bag', 'couponTitle' => 'Discount code', 'loginLink' => 'Sign in' ) );
		$got    = self::answers( $script, '.wp-block-woocommerce-checkout', array( 'Order summary', 'Add coupons', 'Log in', 'Cart totals' ) );
		$this->assertSame( array( 'Your bag', 'Discount code', 'Sign in', 'Cart totals' ), $got, 'the checkout block still renames its own strings and leaves the cart\'s alone' );
		$off = self::answers( $script, '.wp-block-woocommerce-cart', array( 'Order summary', 'Add coupons' ) );
		$this->assertSame( array( 'Order summary', 'Add coupons' ), $off, 'the checkout wording does not apply where the checkout block is absent' );
	}

	public function test_only_the_words_set_change_on_the_cart_and_a_value_is_plain_text(): void {
		$script = self::script_for( 'woocommerce/cart', array( 'cartTotalsTitle' => 'Summary' ) );
		$got    = self::answers( $script, '.wp-block-woocommerce-cart', array( 'Cart totals', 'Estimated total', 'Add coupons' ) );
		$this->assertSame( array( 'Summary', 'Estimated total', 'Add coupons' ), $got, 'the two words not set stay WooCommerce\'s own' );
		$script = self::script_for( 'woocommerce/cart', array( 'totalLabel' => '<b>Total</b></script><script>alert(1)</script>' ) );
		$this->assertStringNotContainsString( '</script', $script, 'a value cannot close the script tag' );
		$this->assertStringNotContainsString( '<b>', $script, 'markup is stripped from a value' );
	}

	public function test_the_cart_block_can_rename_the_delivery_row_of_the_summary(): void {
		foreach ( array( 'Delivery', 'Postage' ) as $word ) {
			$got = self::answers( self::script_for( 'woocommerce/cart', array( 'shippingLabel' => $word ) ), '.wp-block-woocommerce-cart', array( 'Shipping', 'Estimated total' ) );
			$this->assertSame( array( $word, 'Estimated total' ), $got, "the summary's shipping row reads $word and nothing else changes" );
		}
		$this->assertSame( '', self::script_for( 'woocommerce/cart', array( 'shippingLabel' => '' ) ), 'an empty word keeps WooCommerce\'s own' );
		$this->assertSame( '', self::script_for( 'woocommerce/checkout', array( 'shippingLabel' => 'Delivery' ) ), 'a cart key on the checkout block prints nothing' );
	}

	public function test_the_block_json_lists_the_cart_among_the_blocks_that_hold_the_wording_setting(): void {
		$scope = (string) file_get_contents( dirname( __DIR__, 2 ) . '/includes/extension-attributes-scope.generated.php' );
		$this->assertMatchesRegularExpression( "/'blocks'\\s*=>\\s*array\\( 'woocommerce\\/cart', 'woocommerce\\/checkout' \\),\\s*'attributes'\\s*=>\\s*array\\([^)]*'sgsCheckoutStrings'/", $scope, 'the cart block holds the sgsCheckoutStrings setting' );
	}

	public function test_control_the_cart_words_are_not_applied_where_the_cart_block_is_absent_and_an_unset_block_prints_nothing(): void {
		$script = self::script_for( 'woocommerce/cart', array( 'cartTotalsTitle' => 'Summary' ) );
		if ( '' !== $script ) {
			$got = self::answers( $script, '.some-other-block', array( 'Cart totals' ) );
			$this->assertSame( array( 'Cart totals' ), $got, 'the wording applies only while the cart block is on the page' );
		}
		$this->assertSame( '', self::script_for( 'woocommerce/cart', array() ), 'a cart block with no wording set prints nothing' );
		$this->assertSame( '', self::script_for( 'woocommerce/cart', array( 'couponTitle' => '' ) ), 'an empty wording keeps WooCommerce\'s own' );
	}
}
