<?php
/**
 * The one-product offer row: one renderer (includes/helpers-cart-panel-extras.php::sgs_cart_upsell_row) for the cart drawer and
 * for sgs/basket-offer, the block that places the same offer on a page.
 *
 * Run with: php vendor/bin/phpunit --filter BasketOfferTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class BasketOfferTest extends TestCase {

	/** Shop functions for the child process. Product 99 does not exist; product 8 cannot be added in one tap. */
	private const SHOP = <<<'PHP'
namespace SGS\Blocks {
	class Configurator_Groups { public static function for_product( $id ) { return array(); } }
	function sgs_picks_active_groups( array $g ) { return array(); }
}
namespace {
	function wc_get_product( $id ) {
		if ( 99 === (int) $id ) { return false; }
		return new class( (int) $id ) {
			public function __construct( private int $id ) {}
			public function get_id() { return $this->id; }
			public function get_permalink() { return 'http://x.test/product/p' . $this->id . '/'; }
			public function get_price() { return '5'; }
			public function get_type() { return 8 === $this->id ? 'grouped' : 'simple'; }
			public function is_purchasable() { return true; }
			public function is_in_stock() { return true; }
			public function get_name() { return 'Taster <b>Trio</b> & co'; }
			public function get_image( $size, $attr ) { return '<img src="x.png" class="' . $attr['class'] . '" alt="" loading="' . $attr['loading'] . '" data-size="' . $size . '">'; }
		};
	}
	function wc_price( $p ) { return '<span>&pound;' . number_format( $p, 2 ) . '</span>'; }
	function get_post_status( $id = null ) { return 'publish'; }
	function is_cart() { return (bool) $GLOBALS['on_cart']; }
	function is_checkout() { return false; }
	function WC() {
		return (object) array( 'cart' => new class() {
			public function is_empty() { return array() === $GLOBALS['lines']; }
			public function get_cart() { return $GLOBALS['lines']; }
		} );
	}
}
PHP;

	/**
	 * Run PHP in a child process with the cart helpers and a shop loaded, and return its JSON.
	 *
	 * @param string $body PHP statements ending in `echo '#JSON#' . json_encode( ... );`.
	 * @return mixed
	 */
	private function run_php( string $body ) {
		$root = dirname( __DIR__, 2 );
		$shop = tempnam( sys_get_temp_dir(), 'sgsshop' );
		file_put_contents( $shop, '<?php ' . self::SHOP );
		$script = tempnam( sys_get_temp_dir(), 'sgsoffer' );
		$code   = '<?php define( "ABSPATH", "/" ); error_reporting( E_ERROR | E_PARSE ); $GLOBALS["on_cart"] = false; $GLOBALS["lines"] = array();'
			. ' require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. ' require ' . var_export( $shop, true ) . ';'
			. ' require ' . var_export( $root . '/scripts/qa/lib/motion-targets-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/render-helpers.php', true ) . ';'
			. ' require_once ' . var_export( $root . '/includes/helpers-cart-panel-extras.php', true ) . ';'
			. ' ' . $body;
		file_put_contents( $script, $code );
		try {
			$out = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			@unlink( $shop ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$start   = (int) strpos( $out, '#JSON#' );
		$decoded = json_decode( substr( $out, $start + 6 ), true );
		$this->assertNotNull( $decoded, 'the child process did not return JSON: ' . $out );
		return $decoded;
	}

	/**
	 * The sgs/basket-offer block as printed.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 * @param bool                 $on_cart    Whether the page is the Cart page.
	 * @param array<int, array>    $lines      The basket's lines.
	 */
	private function block( array $attributes, bool $on_cart = false, array $lines = array() ): string {
		$render = dirname( __DIR__, 2 ) . '/src/blocks/basket-offer/render.php';
		return $this->run_php(
			'$GLOBALS["on_cart"] = ' . var_export( $on_cart, true ) . '; $GLOBALS["lines"] = ' . var_export( $lines, true ) . ';'
			. ' $attributes = ' . var_export( $attributes, true ) . '; $content = ""; $block = null;'
			. ' ob_start(); require ' . var_export( $render, true ) . '; echo "#JSON#" . json_encode( ob_get_clean() );'
		);
	}

	/** The drawer's markup, pinned: the block shares the renderer without changing it. */
	public function test_the_drawer_row_markup_is_unchanged(): void {
		$cases = array(
			'simple' => array( array( 'upsellProductId' => 7 ), '<div class="sgs-cart__panel-upsell" data-sgs-cart-upsell="7" data-sgs-cart-after-rows hidden><img src="x.png" class="sgs-cart__panel-upsell-image" alt="" loading="lazy" data-size="woocommerce_gallery_thumbnail"><div class="sgs-cart__panel-upsell-text"><p class="sgs-cart__panel-upsell-title">Taster Trio &amp; co</p></div><button type="button" class="sgs-cart__panel-upsell-add" data-sgs-cart-empty-add="7">Add</button></div>' ),
			'words' => array( array( 'upsellProductId' => 7, 'upsellTitle' => 'Know another?', 'upsellText' => 'Add a trio · {price}', 'upsellButtonLabel' => 'Add {price}', 'upsellShowImage' => false ), '<div class="sgs-cart__panel-upsell" data-sgs-cart-upsell="7" data-sgs-cart-after-rows hidden><div class="sgs-cart__panel-upsell-text"><p class="sgs-cart__panel-upsell-title">Know another?</p><p class="sgs-cart__panel-upsell-body">Add a trio · £5.00</p></div><button type="button" class="sgs-cart__panel-upsell-add" data-sgs-cart-empty-add="7">Add £5.00</button></div>' ),
			'link' => array( array( 'upsellProductId' => 8 ), '<div class="sgs-cart__panel-upsell" data-sgs-cart-upsell="8" data-sgs-cart-after-rows hidden><img src="x.png" class="sgs-cart__panel-upsell-image" alt="" loading="lazy" data-size="woocommerce_gallery_thumbnail"><div class="sgs-cart__panel-upsell-text"><p class="sgs-cart__panel-upsell-title">Taster Trio &amp; co</p></div><a class="sgs-cart__panel-upsell-add" href="http://x.test/product/p8/">Add</a></div>' ),
			'none' => array( array(), '' ),
			'missing' => array( array( 'upsellProductId' => 99 ), '' ),
		);
		foreach ( $cases as $name => list( $attributes, $expected ) ) {
			$html = $this->run_php( 'echo "#JSON#" . json_encode( sgs_cart_upsell_row( ' . var_export( $attributes, true ) . ' ) );' );
			$this->assertSame( $expected, $html, $name );
		}
	}

	public function test_the_block_prints_the_offer_in_its_own_classes(): void {
		$html = $this->block(
			array(
				'upsellProductId' => 7,
				'upsellTitle'     => 'Know another?',
				'upsellText'      => 'Add a trio · {price}',
			)
		);
		foreach ( array( 'sgs-basket-offer', 'data-sgs-basket-offer', 'data-sgs-cart-upsell="7"', 'sgs-basket-offer__image', 'sgs-basket-offer__text', 'sgs-basket-offer__title', 'sgs-basket-offer__body', 'sgs-basket-offer__add', 'data-sgs-cart-empty-add="7"', 'Add a trio · £5.00', 'role="status"' ) as $expected ) {
			$this->assertStringContainsString( $expected, $html );
		}
		$this->assertStringNotContainsString( 'sgs-cart__panel-upsell', $html );
		$this->assertStringNotContainsString( 'style="', $html );
	}

	public function test_the_block_prints_nothing_without_a_product(): void {
		$this->assertSame( '', trim( $this->block( array() ) ) );
		$this->assertSame( '', trim( $this->block( array( 'upsellProductId' => 99 ) ) ) );
	}

	/** Away from the Cart and Checkout pages the page may be cached, so the script decides; there the server does. */
	public function test_the_block_starts_hidden_unless_the_basket_has_lines_without_its_product(): void {
		$hidden = static fn( string $html ): bool => 1 === preg_match( '/<div[^>]*data-sgs-basket-offer[^>]* hidden[ =>]/', $html );
		$other  = array( 'a' => array( 'product_id' => 3, 'variation_id' => 0 ) );
		$this->assertTrue( $hidden( $this->block( array( 'upsellProductId' => 7 ) ) ), 'not the cart page' );
		$this->assertTrue( $hidden( $this->block( array( 'upsellProductId' => 7 ), true ) ), 'empty basket' );
		$this->assertFalse( $hidden( $this->block( array( 'upsellProductId' => 7 ), true, $other ) ), 'other product' );
		$this->assertTrue( $hidden( $this->block( array( 'upsellProductId' => 7 ), true, array( 'a' => array( 'product_id' => 7, 'variation_id' => 71 ) ) ) ), 'a variation of it' );
	}

	public function test_the_block_paints_its_look_settings_on_its_own_parts(): void {
		$html = $this->block(
			array(
				'upsellProductId'        => 7,
				'backgroundColour'               => '#fcebbe',
				'upsellTitleColour'      => '#7a5a12',
				'upsellTextColour'       => '#3a2a22',
				'upsellButtonBg'         => '#fffaf0',
				'upsellButtonMinHeight'  => array( 'desktop' => '46px' ),
				'upsellImageSize'        => array( 'desktop' => '64px' ),
				'gap'              => array( 'desktop' => '14px' ),
				'padding'          => array( 'desktop' => array( 'top' => '14px', 'right' => '14px', 'bottom' => '14px', 'left' => '14px' ) ),
				'upsellButtonShadow'     => '3px 3px 0 0',
				'upsellButtonShadowColour' => '#3a2a22',
			)
		);
		preg_match( '/<style>(.*?)<\/style>/s', $html, $m );
		$css = preg_replace( '/\s+/', '', $m[1] ?? '' );
		foreach ( array(
			'background-color:#fcebbe',
			'.sgs-basket-offer__title{color:#7a5a12',
			'.sgs-basket-offer__body{color:#3a2a22',
			'.sgs-basket-offer__add{background-color:#fffaf0',
			'.sgs-basket-offer__image{width:64px',
			'min-height:46px',
			'gap:14px',
			'padding-top:14px;padding-right:14px',
			'box-shadow:3px3px0px0px#3a2a22',
		) as $expected ) {
			$this->assertStringContainsString( $expected, $css );
		}
	}

	/** A variation's line names its product, which is how the offer knows the basket already holds it. */
	public function test_a_cart_line_carries_its_product(): void {
		$root = dirname( __DIR__, 2 );
		$data = $this->run_php(
			'require ' . var_export( $root . '/includes/cart-item-extensions.php', true ) . ';'
			. ' echo "#JSON#" . json_encode( sgs_cart_item_extension_data( array( "product_id" => 282, "variation_id" => 791 ) ) );'
		);
		$this->assertSame( 282, $data['productId'] ?? null );
	}
}
