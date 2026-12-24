<?php
/**
 * The modal's per-device height ceiling (`dialogMaxHeight`) reaches the dialog as `max-height`; a modal that sets none
 * prints no height rule of its own, so the stylesheet's `max-height: 90vh` stands.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter ModalDialogMaxHeightTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class ModalDialogMaxHeightTest extends TestCase {

	use BlockHarnessRenderTrait;

	/** A calc() ceiling per tier is printed on the dialog, the phone's under its media query. */
	public function test_each_tier_prints_its_own_max_height_on_the_dialog(): void {
		$css = $this->render_block(
			'sgs/modal',
			array(
				'dialogMaxHeight' => array(
					'desktop' => 'calc((100dvh - 64px) * 0.88)',
					'mobile'  => 'calc((100dvh - 32px) * 0.88)',
				),
			)
		)['css'];

		$this->assertMatchesRegularExpression( '/\.sgs-modal__dialog\{[^}]*max-height:calc\(\(100dvh - 64px\) \* 0\.88\)/', $css );
		$this->assertMatchesRegularExpression( '/@media[^{]*max-width[^{]*\{[^{}]*\.sgs-modal__dialog\{[^}]*max-height:calc\(\(100dvh - 32px\) \* 0\.88\)/', $css );
	}

	/** An unset, empty or unsafe value prints no height rule. */
	public function test_a_modal_with_no_ceiling_prints_no_height_rule(): void {
		foreach ( array( array(), array( 'dialogMaxHeight' => array() ), array( 'dialogMaxHeight' => array( 'desktop' => '' ) ), array( 'dialogMaxHeight' => array( 'desktop' => '1px;color:red' ) ) ) as $attrs ) {
			$this->assertStringNotContainsString( 'max-height', $this->render_block( 'sgs/modal', $attrs )['css'] );
		}
	}

	/** The block declares the setting and maps the dialog's `max-height` to it, which is how cloning finds it. */
	public function test_the_dialog_element_maps_max_height_to_the_setting(): void {
		$block = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/modal/block.json' ), true );

		$this->assertSame( 'object', $block['attributes']['dialogMaxHeight']['type'] ?? null );
		$this->assertSame( array(), $block['attributes']['dialogMaxHeight']['default'] ?? null );
		$this->assertSame( 'dialogMaxHeight', $block['supports']['sgs']['elements']['dialog']['attrMap']['css:max-height'] ?? null );
	}
}
