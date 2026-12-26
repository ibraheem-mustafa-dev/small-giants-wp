<?php
/**
 * A form step that draws its own box (a background or a border) carries `sgs-form-step--boxed`, so a result card inside it
 * drops its own box instead of drawing a second one. Padding alone draws no box, so it sets no marker.
 *
 * Run: php vendor/bin/phpunit --filter FormStepBoxedMarkerTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class FormStepBoxedMarkerTest extends TestCase {
	use BlockHarnessRenderTrait;

	private function boxed( array $attrs ): bool {
		$out = $this->render_block( 'sgs/form-step', array_merge( array( 'label' => 'Delivery' ), $attrs ), array(), array(), '<p>x</p>', true );
		return str_contains( $out['html'], 'sgs-form-step--boxed' );
	}

	public function test_a_step_that_draws_a_box_says_so(): void {
		$side = array(
			'desktop' => array(
				'top'    => '1px',
				'right'  => '1px',
				'bottom' => '1px',
				'left'   => '1px',
			),
		);
		$this->assertTrue( $this->boxed( array( 'backgroundColour' => 'white' ) ), 'saved background' );
		$this->assertTrue(
			$this->boxed(
				array(
					'borderWidth' => $side,
					'borderStyle' => 'solid',
				)
			),
			'saved border'
		);
		$this->assertTrue( $this->boxed( array( 'backgroundColourGradient' => 'linear-gradient(90deg,#fff,#000)' ) ), 'saved gradient' );
	}

	public function test_a_step_that_draws_no_box_does_not(): void {
		$zero = array(
			'desktop' => array(
				'top'    => '0px',
				'right'  => '0px',
				'bottom' => '0px',
				'left'   => '0px',
			),
		);
		$this->assertFalse( $this->boxed( array() ), 'nothing saved' );
		$this->assertFalse( $this->boxed( array( 'padding' => array( 'desktop' => array( 'top' => '28px' ) ) ) ), 'padding only' );
		$this->assertFalse(
			$this->boxed(
				array(
					'borderWidth' => $zero,
					'borderStyle' => 'solid',
				)
			),
			'zero border'
		);
		$this->assertFalse(
			$this->boxed(
				array(
					'borderWidth' => array( 'desktop' => array( 'top' => '1px' ) ),
					'borderStyle' => 'none',
				)
			),
			'style none'
		);
	}
}
