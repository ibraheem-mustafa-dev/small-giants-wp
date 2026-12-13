<?php
/**
 * R115: sgs/modal has a dialogPadding (box per device) that paints the dialog's inner wrapper, so a draft panel with
 * no padding of its own (0) is not stacked on the stylesheet's 3rem 2rem 2rem.
 *
 * Run: php vendor/bin/phpunit --filter FixR115Test
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class FixR115Test extends TestCase {
	use BlockHarnessRenderTrait;

	public function test_dialog_padding_zero_is_printed_on_the_inner_wrapper(): void {
		$zero = array( 'top' => '0px', 'right' => '0px', 'bottom' => '0px', 'left' => '0px' );
		$out  = $this->render_block( 'sgs/modal', array( 'triggerText' => 'Size guide', 'dialogPadding' => array( 'desktop' => $zero ) ) );
		$css  = $out['css'] . ( preg_match( '/<style[^>]*>(.*?)<\/style>/s', $out['html'], $m ) ? $m[1] : '' );
		preg_match_all( '/[^{}]*__inner[^{}]*\{[^}]*\}/', $css, $r );
		$rules = implode( "\n", $r[0] );
		$this->assertMatchesRegularExpression( '/padding(-top)?\s*:\s*0(px)?\b/', $rules, 'dialogPadding 0 prints no padding rule on .sgs-modal__inner; rules on __inner are: [' . $rules . ']' );
	}

	public function test_unset_dialog_padding_prints_nothing_so_existing_modals_keep_the_stylesheet_padding(): void {
		$out = $this->render_block( 'sgs/modal', array( 'triggerText' => 'Size guide' ) );
		$this->assertDoesNotMatchRegularExpression( '/__inner[^{}]*\{[^}]*padding/', $out['css'] );
	}

	public function test_dialog_padding_prints_per_device_boxes_on_the_inner_wrapper_only(): void {
		$out = $this->render_block(
			'sgs/modal',
			array(
				'triggerText'   => 'Size guide',
				'dialogPadding' => array(
					'desktop' => array( 'top' => '24px', 'right' => '32px', 'bottom' => '24px', 'left' => '32px' ),
					'mobile'  => array( 'top' => '12px', 'right' => '16px', 'bottom' => '12px', 'left' => '16px' ),
				),
			)
		);
		$css = $out['css'];
		$this->assertMatchesRegularExpression( '/\.sgs-modal-[0-9a-f]{8} \.sgs-modal__inner\{padding-top:24px;padding-right:32px;padding-bottom:24px;padding-left:32px;\}/', $css, 'the desktop box prints on the inner wrapper: ' . $css );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*\.sgs-modal__inner\{padding-top:12px;padding-right:16px;padding-bottom:12px;padding-left:16px/', $css, 'the mobile box prints in its own media query' );
		$this->assertDoesNotMatchRegularExpression( '/__dialog\{[^}]*padding/', $css, 'the dialog element itself gets no padding' );
	}

	/**
	 * The scope class (`sgs-modal-<hash>`) hashes the attributes WordPress hands render.php, defaults included, so a default on a new
	 * attribute would re-hash every saved modal. `dialogPadding` therefore declares none; unset means the stylesheet's padding.
	 */
	public function test_dialog_padding_declares_no_default(): void {
		$json = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/modal/block.json' ), true );
		$this->assertArrayHasKey( 'dialogPadding', $json['attributes'] );
		$this->assertArrayNotHasKey( 'default', $json['attributes']['dialogPadding'], 'a default re-hashes every saved modal' );
	}
}
