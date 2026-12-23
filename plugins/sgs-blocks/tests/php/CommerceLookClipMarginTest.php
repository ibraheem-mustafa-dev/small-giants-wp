<?php
/**
 * The Cart and Checkout clip edge (includes/woocommerce/commerce-look/summary.php::sgs_commerce_look_clip_css and the
 * theme's clip rules in theme/sgs-theme/assets/css/woocommerce.css): a shadow the look sets that reaches past its element
 * moves the block's clip edge out by that reach, so the order summary card's shadow is not cut where the card sits flush
 * with the block's edge; a block with no such shadow prints nothing and keeps the theme's plain sideways clip.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter CommerceLookClipMarginTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CommerceLookClipMarginTest extends TestCase {

	private function root(): string {
		return dirname( __DIR__, 2 ) . '/';
	}

	/**
	 * The writer's CSS for a block, run in a child process (its include files define functions the PHPUnit process
	 * must not load).
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @param string               $block 'cart' or 'checkout'.
	 */
	private function css( array $attrs, string $block = 'cart' ): string {
		$root   = $this->root();
		$script = tempnam( sys_get_temp_dir(), 'sgscm' );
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

	private const EDGE = '/\.sgs-x\{--sgs-commerce-clip-y:clip;--sgs-commerce-clip-margin:([\d.]+)px;\}/';

	private function margin( string $css ): ?string {
		return 1 === preg_match( self::EDGE, $css, $m ) ? $m[1] : null;
	}

	public function test_must_fail_a_summary_card_shadow_moves_the_clip_edge_out_by_its_reach(): void {
		$attrs = array(
			'sgsSummaryShadow'       => '8px 8px 0 0',
			'sgsSummaryShadowColour' => 'mm-cocoa',
		);
		foreach ( array( 'cart', 'checkout' ) as $block ) {
			$this->assertSame( '8', $this->margin( $this->css( $attrs, $block ) ), "{$block}: an 8px offset shadow needs 8px past the edge" );
		}
	}

	public function test_must_fail_the_edge_is_the_furthest_reach_of_every_shadow_on_any_side_blur_and_spread_included(): void {
		$css = $this->css(
			array(
				'sgsSummaryShadow' => '8px 8px 0 0',
				'sgsItemShadow'    => '0 2px 12px 2px',
				'sgsStepShadow'    => '-4px 0 0 0',
			)
		);
		$this->assertSame( '16', $this->margin( $css ), 'the item shadow reaches 2 + 12 + 2 = 16px below its card' );
		$this->assertSame( '10.5', $this->margin( $this->css( array( 'sgsStepShadow' => '-10.5px 0 0 0' ) ) ), 'a shadow cast to the left reaches past the left edge' );
	}

	public function test_negative_control_no_shadow_an_inset_one_a_preset_or_a_colour_alone_moves_nothing(): void {
		foreach ( array(
			'none set'      => array( 'sgsSummaryBackground' => 'mm-pink-soft' ),
			'inset'         => array( 'sgsSummaryShadow' => 'inset 8px 8px 0 0' ),
			'none'          => array( 'sgsSummaryShadow' => 'none' ),
			'preset'        => array( 'sgsSummaryShadow' => 'natural' ),
			'colour alone'  => array( 'sgsSummaryShadowColour' => 'mm-cocoa' ),
			'not the look'  => array( 'boxShadow' => '8px 8px 0 0' ),
		) as $why => $attrs ) {
			$this->assertStringNotContainsString( '--sgs-commerce-clip', $this->css( $attrs ), "{$why}: no clip edge is printed" );
		}
	}

	public function test_must_fail_every_theme_clip_on_the_shop_blocks_is_clip_and_reads_the_edge(): void {
		$css = (string) file_get_contents( dirname( __DIR__, 4 ) . '/theme/sgs-theme/assets/css/woocommerce.css' );
		$css = (string) preg_replace( '#/\*.*?\*/#s', '', $css );
		preg_match_all( '/([^{}]+)\{([^{}]*overflow-x\s*:[^{}]*)\}/', $css, $rules, PREG_SET_ORDER );
		$shop = array_filter( $rules, static fn( $r ) => 1 === preg_match( '/\.wp-block-woocommerce-(cart|checkout)(-items-block|-line-items-block|-fields-block)?\s*(,|$)/', trim( $r[1] ) ) );
		$this->assertGreaterThanOrEqual( 4, count( $shop ), 'the cart and checkout blocks and their narrow-screen inner blocks are clipped sideways' );
		foreach ( $shop as $rule ) {
			$selector = preg_replace( '/\s+/', ' ', trim( $rule[1] ) );
			$this->assertMatchesRegularExpression( '/overflow-x\s*:\s*clip\s*;/', $rule[2], "{$selector}: clip, never hidden (hidden turns the other axis to auto)" );
			$this->assertStringContainsString( 'overflow-y: var(--sgs-commerce-clip-y, visible)', $rule[2], "{$selector}: the vertical axis clips only when the look asks" );
			$this->assertStringContainsString( 'overflow-clip-margin: var(--sgs-commerce-clip-margin, 0px)', $rule[2], "{$selector}: the clip edge follows the look's shadow reach" );
		}
	}
}
