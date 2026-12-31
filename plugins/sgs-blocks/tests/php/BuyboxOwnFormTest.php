<?php
/**
 * A product of a type sgs/buybox has no picker for (a gift card, grouped, external, any type a plugin adds) is drawn by the
 * buy box's own layout: gallery column, detail column and settings as a simple product has them, with that type's
 * WooCommerce form where the pickers and add button stand, and nothing that would post the product without the form's fields.
 *
 * Renders the real render.php through tests/fixtures/buybox/own-form-render-wrapper.php with the standard fixture's product
 * retyped. Run with: vendor/bin/phpunit --filter BuyboxOwnFormTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

final class BuyboxOwnFormTest extends TestCase {

	private const DIR = __DIR__ . '/../fixtures/buybox';

	/** Render the standard fixture with `$attrs` and `$product` merged in; `$form` empty stands for a form that prints nothing. */
	private static function render( array $product, array $attrs = array(), string $form = '' ): string {
		$fixture            = json_decode( (string) file_get_contents( self::DIR . '/standard.json' ), true, 512, JSON_THROW_ON_ERROR );
		$fixture['attrs']   = array_merge( $fixture['attrs'], $attrs );
		$fixture['product'] = array_merge( $fixture['product'], $product );
		$cmd   = escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( self::DIR . '/own-form-render-wrapper.php' ) . ' --slug sgs/buybox --motion-targets';
		$files = array( 'content' => tempnam( sys_get_temp_dir(), 'sgsof' ) );
		file_put_contents( $files['content'], '<p class="inner-block">Trust row</p>' );
		$cmd  .= ' --content-file ' . escapeshellarg( $files['content'] );
		foreach ( array( 'attrs', 'product', 'manifest', 'context' ) as $key ) {
			$files[ $key ] = tempnam( sys_get_temp_dir(), 'sgsof' );
			file_put_contents( $files[ $key ], json_encode( $fixture[ $key ], JSON_THROW_ON_ERROR ) );
			$cmd .= ' --' . $key . '-file ' . escapeshellarg( $files[ $key ] );
		}
		putenv( 'SGS_TYPE_FORM=' . $form );
		try {
			$out = (string) sgs_shell_exec( $cmd . ' 2>&1' );
		} finally {
			putenv( 'SGS_TYPE_FORM' );
			array_map( 'unlink', $files );
		}
		$start   = strpos( $out, '{"ok"' );
		$decoded = false === $start ? null : json_decode( substr( $out, $start ), true );
		if ( ! is_array( $decoded ) || ! ( $decoded['ok'] ?? false ) ) {
			throw new RuntimeException( 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		}
		return (string) $decoded['html'];
	}

	/** The form stands once in the buy box's own layout, and nothing of ours posts the product. */
	private function assert_shell_with_form( string $html, int $post_id = 52 ): void {
		$this->assertMatchesRegularExpression( '#<div class="sgs-buybox sgs-bb-[0-9a-f]{8}#', $html, 'MUST FAIL: the buy box wrapper' );
		$this->assertStringContainsString( '<div class="sgs-buybox__gallery-col">', $html );
		$this->assertStringContainsString( 'sgs-buybox__config-col', $html );
		$this->assertStringContainsString( '<div class="sgs-buybox__type-form"><form class="type-form" data-post="' . $post_id . '"></form></div>', $html, 'MUST FAIL: the type\'s own form, for this product' );
		$this->assertSame( 1, substr_count( $html, 'class="type-form"' ) );
		$this->assertStringNotContainsString( 'core-head', $html, 'no bare gallery and price' );
		foreach ( array( 'buybox__cart-form', 'buybox__add-to-cart', 'actions.addToCart', 'sgs-buybox__instalments', 'buybox__stickybar', 'buybox__notify', 'sgs/option-picker' ) as $ours ) {
			$this->assertStringNotContainsString( $ours, $html );
		}
		$this->assertStringNotContainsString( ' style="', $html, 'no inline style' );
	}

	public function test_a_gift_card_is_drawn_by_the_buy_boxs_own_layout(): void {
		$html = self::render( array( 'type' => 'sgs_gift_card' ), array( 'instalmentsNote' => 'Pay in three', 'gallerySavingBadge' => true ) );
		$this->assert_shell_with_form( $html );
		$this->assertSame( 1, substr_count( $html, 'class="inner-block"' ), 'the block\'s own inner blocks' );
		$this->assertSame( 1, substr_count( $html, 'buybox__price--current' ), 'the price shows once' );
		$this->assertStringNotContainsString( 'data-wp-text="context.priceDisplay"', $html, 'WooCommerce\'s price line, not a picker price' );
	}

	public function test_a_hidden_price_row_prints_no_price(): void {
		$html = self::render( array( 'type' => 'sgs_gift_card' ), array( 'showPriceRow' => false ) );
		$this->assert_shell_with_form( $html );
		$this->assertStringNotContainsString( 'buybox__price-row', $html );
	}

	public function test_grouped_external_and_a_plugins_own_type_gain_by_the_same_rule(): void {
		$this->assert_shell_with_form( self::render( array( 'type' => 'grouped', 'price' => '', 'price_html' => '' ) ) );
		$this->assert_shell_with_form( self::render( array( 'type' => 'external', 'purchasable' => false ) ) );
		$this->assert_shell_with_form( self::render( array( 'type' => 'invented_type', 'price' => '', 'price_html' => '' ) ) );
	}

	public function test_a_pinned_product_gets_its_own_form(): void {
		$html = self::render( array( 'type' => 'sgs_gift_card' ), array( 'buyboxProductId' => 52 ) );
		$this->assert_shell_with_form( $html );
	}

	public function test_the_panel_layouts_do_not_apply(): void {
		$html = self::render( array( 'type' => 'sgs_gift_card' ), array( 'buyboxLayout' => 'configurator' ) );
		$this->assert_shell_with_form( $html );
		$this->assertStringNotContainsString( 'sgs-buybox--configurator', $html );
	}

	public function test_a_form_that_prints_nothing_leaves_no_wrapper(): void {
		$html = self::render( array( 'type' => 'grouped' ), array(), 'empty' );
		$this->assertStringNotContainsString( 'sgs-buybox__type-form', $html );
	}

	public function test_an_unpublished_product_keeps_woocommerces_own_blocks(): void {
		$this->assertSame( '<div class="core-head"></div><form class="type-form" data-post="0"></form>', trim( self::render( array( 'type' => 'sgs_gift_card', 'status' => 'draft' ) ) ) );
	}

	private const BAR = array( 'stickyBar' => array( 'mobile' => 'after-button' ), 'addToCartLabel' => 'Add to basket' );

	public function test_the_add_to_basket_bar_stands_over_a_types_own_form(): void {
		$html = self::render( array( 'type' => 'sgs_gift_card', 'name' => 'Money card' ), self::BAR, 'priced' );
		$this->assertStringContainsString( 'data-sgs-bar="{', html_entity_decode( $html ), 'the root carries the tiers' );
		$this->assertSame( 1, preg_match( '#<div class="sgs-buybox__bar"[^>]*>.*?</button></div>#s', $html, $bar ) );
		$this->assertStringContainsString( '<span class="sgs-buybox__bar-price">&pound;15.00</span>', str_replace( '£', '&pound;', $bar[0] ), 'the form\'s own chosen price' );
		$this->assertStringContainsString( '<span class="sgs-buybox__bar-variant" data-sgs-bar-variant>Money card</span>', $bar[0] );
		$this->assertStringContainsString( '<span class="buybox__cart-label">Add to basket</span>', $bar[0] );
		$this->assertStringNotContainsString( 'data-wp-', $bar[0], 'nothing bound to a price or state the form does not share' );
		$this->assertStringNotContainsString( 'buybox__cart-form', $html );
	}

	public function test_a_type_with_no_stated_price_shows_none_and_a_form_that_prints_nothing_has_no_bar(): void {
		$html = self::render( array( 'type' => 'grouped', 'price' => '', 'price_html' => '' ), self::BAR );
		$this->assertStringContainsString( '<span class="sgs-buybox__bar-price"></span>', $html );
		$this->assertStringNotContainsString( 'class="sgs-buybox__bar"', self::render( array( 'type' => 'grouped' ), self::BAR, 'empty' ) );
	}

	public function test_a_simple_products_bar_stays_bound_to_the_buy_box(): void {
		$html = self::render( array( 'type' => 'simple' ), self::BAR );
		$this->assertStringContainsString( '<span class="sgs-buybox__bar-price" data-wp-text="context.priceDisplay">', $html );
		$this->assertStringContainsString( 'data-wp-bind--hidden="!context.inStock"', $html );
	}

	public function test_a_simple_product_keeps_the_buy_boxs_own_add_to_cart(): void {
		$html = self::render( array( 'type' => 'simple' ) );
		$this->assertStringContainsString( 'buybox__cart-form', $html );
		$this->assertStringNotContainsString( 'type-form', $html );
	}
}
