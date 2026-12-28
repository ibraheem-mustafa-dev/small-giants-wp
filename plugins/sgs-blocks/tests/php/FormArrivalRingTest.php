<?php
/**
 * A form's arrival ring: the rule paints the box holding the form while the form's `arrived` state is on, and a form
 * with no ring colour prints nothing and asks for no state helper.
 *
 * Run: php vendor/phpunit/phpunit/phpunit --filter FormArrivalRingTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class FormArrivalRingTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function html( array $attrs ): string {
		$result = $this->render_block( 'sgs/form', array_merge( array( 'formId' => 'careers' ), $attrs ), array(), array(), '<div class="sgs-form-field">x</div>', true );
		return $result['output'] ?? (string) reset( $result );
	}

	public function test_ring_paints_the_box_holding_the_form(): void {
		$html = $this->html( array( 'arrivalRingColour' => '#d8ca50', 'arrivalRingDelay' => 700 ) );
		$this->assertStringContainsString( '40%{box-shadow:0 0 0 8px #d8ca50;}', $html );
		$this->assertStringContainsString( ':has(> .sgs-container__inner > .sgs-form-', $html );
		$this->assertStringContainsString( '1600ms ease-out 700ms;', $html );
		$this->assertStringContainsString( 'prefers-reduced-motion:no-preference', $html );
		$this->assertStringContainsString( 'data-sgs-state-paint', $html );
	}

	public function test_no_colour_prints_no_ring(): void {
		$html = $this->html( array() );
		$this->assertStringNotContainsString( 'sgs-arrival-', $html );
		$this->assertStringNotContainsString( 'data-sgs-state-paint', $html );
	}

	public function test_unknown_curve_falls_back(): void {
		$html = $this->html( array( 'arrivalRingColour' => '#d8ca50', 'arrivalRingEasing' => 'ease;}body{color:red' ) );
		$this->assertStringContainsString( '1600ms ease-out 650ms;', $html );
		$this->assertStringNotContainsString( 'color:red', $html );
	}
}
