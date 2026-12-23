<?php
/**
 * The Cart and Checkout look settings for the Apply buttons (selectors.json row `coupon_apply`): the settings print on the coupon
 * form's Apply button and on the gift card panel's own Apply button, which wears the coupon button's classes but sits outside the
 * coupon form block; a block with none of them set prints none of it, and the Cart's row prints its own block's selector.
 *
 * Run with: php vendor/bin/phpunit --filter CommerceLookCouponApplyTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CommerceLookCouponApplyTest extends TestCase {

	private const LOOK = array(
		'sgsCouponApplyBackground' => '#FFFAF0',
		'sgsCouponApplyColour'     => '#3A2A22',
		'sgsCouponApplyRadius'     => array( 'desktop' => '14px' ),
		'sgsCouponApplyFontSize'   => 13,
		'sgsCouponApplyFontWeight' => '700',
		'sgsCouponApplyPadding'    => array( 'desktop' => array( 'left' => '16px', 'right' => '16px' ) ),
	);

	/**
	 * The writer's CSS for a block, run in a child process (its include files define functions the PHPUnit process must not load).
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @param string               $block 'cart' or 'checkout'.
	 */
	private function css( array $attrs, string $block ): string {
		$root   = dirname( __DIR__, 2 ) . '/';
		$script = tempnam( sys_get_temp_dir(), 'sgscl' );
		file_put_contents(
			$script,
			"<?php\ndefine( 'ABSPATH', " . var_export( $root, true ) . " );\ndefine( 'SGS_BLOCKS_PATH', ABSPATH );\n"
			. "require ABSPATH . 'scripts/qa/lib/wp-stubs.php';\nrequire ABSPATH . 'includes/render-helpers.php';\n"
			. "require ABSPATH . 'includes/woocommerce/commerce-look/writer.php';\n"
			. 'echo \\SGS\\Blocks\\sgs_commerce_look_css( json_decode( ' . var_export( json_encode( $attrs ), true ) . ', true ), '
			. var_export( $block, true ) . ", 'sgs-x' );\n"
		);
		try {
			return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			unlink( $script );
		}
	}

	public function test_the_apply_look_prints_on_the_coupon_button_and_the_gift_card_button(): void {
		foreach ( array( 'cart', 'checkout' ) as $block ) {
			$css  = $this->css( self::LOOK, $block );
			$coupon = ".sgs-x .wp-block-woocommerce-{$block}-order-summary-coupon-form-block .wc-block-components-totals-coupon__button.wc-block-components-button";
			$gift   = '.sgs-x .sgs-gift-card-panel__apply.wc-block-components-button';
			$this->assertStringContainsString( "{$coupon},{$gift}{background-color:#FFFAF0;}", $css, "{$block}: the fill prints on both buttons" );
			$this->assertStringContainsString( "{$coupon},{$gift}{color:#3A2A22;}", $css, "{$block}: the text colour prints on both buttons" );
			$this->assertStringContainsString( "{$coupon},{$gift}{border-top-left-radius:14px;border-top-right-radius:14px;border-bottom-left-radius:14px;border-bottom-right-radius:14px;}", $css, "{$block}: the corner radius prints on both buttons" );
			$this->assertStringContainsString( "{$coupon},{$gift}{font-size:13px;}", $css, "{$block}: the font size prints on both buttons" );
			$this->assertStringContainsString( "{$coupon},{$gift}{font-weight:700;}", $css, "{$block}: the weight prints on both buttons" );
			$this->assertStringContainsString( "{$coupon},{$gift}{padding-right:16px;padding-left:16px;}", $css, "{$block}: the side padding prints on both buttons" );
		}
	}

	public function test_the_control_height_reaches_the_gift_card_button_too(): void {
		$css = $this->css( array( 'sgsCouponControlHeight' => array( 'desktop' => '48px' ) ), 'checkout' );
		$this->assertStringContainsString( '.sgs-x .sgs-gift-card-panel__apply.wc-block-components-button{min-height:48px;height:48px;}', $css );
	}

	public function test_a_block_with_none_of_them_set_prints_nothing_for_the_apply_buttons(): void {
		foreach ( array( 'cart', 'checkout' ) as $block ) {
			$css = $this->css( array( 'sgsItemBackground' => 'mm-paper' ), $block );
			$this->assertStringNotContainsString( 'coupon__button', $css, "{$block}: the coupon button is left to the theme" );
			$this->assertStringNotContainsString( 'sgs-gift-card-panel__apply', $css, "{$block}: the gift card button is left to the theme" );
		}
	}
}
