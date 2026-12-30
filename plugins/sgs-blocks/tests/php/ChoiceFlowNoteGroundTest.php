<?php
/**
 * Tests: the choice flow help note's ground at rest and under the pointer.
 *
 * Run with: vendor/bin/phpunit --filter ChoiceFlowNoteGroundTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

/**
 * Which custom properties each saved ground prints.
 */
final class ChoiceFlowNoteGroundTest extends TestCase {
	use BlockHarnessRenderTrait;

	/**
	 * The block's printed CSS, without spaces.
	 *
	 * @param array<string,mixed> $attributes Saved settings.
	 * @return string
	 */
	private function css( array $attributes ): string {
		return (string) preg_replace( '/\s+/', '', $this->render_block( 'sgs/choice-flow', $attributes )['css'] );
	}

	/**
	 * Nothing saved prints nothing, so the stylesheet's own ground shows.
	 */
	public function test_unset_prints_nothing(): void {
		$css = $this->css( array() );
		$this->assertStringNotContainsString( '--sgs-choice-flow-note:', $css );
		$this->assertStringNotContainsString( '--sgs-choice-flow-note-gradient:', $css );
		$this->assertStringNotContainsString( '--sgs-choice-flow-note-hover', $css );
	}

	/**
	 * The resting and hover grounds print as a pair, each with its gradient.
	 */
	public function test_each_state_prints_its_colour_and_gradient(): void {
		$css = $this->css( array( 'stageNoteColour' => 'accent', 'stageNoteHoverColour' => 'primary' ) );
		$this->assertStringContainsString( '--sgs-choice-flow-note:var(--wp--preset--color--accent,currentColor)', $css );
		$this->assertStringContainsString( '--sgs-choice-flow-note-hover:var(--wp--preset--color--primary,currentColor)', $css );
		$this->assertStringNotContainsString( '-gradient:none', $css );

		$gradient = 'linear-gradient(90deg,#000000 0%,#ffffff 100%)';
		$css      = $this->css( array( 'stageNoteColourGradient' => $gradient, 'stageNoteHoverColourGradient' => $gradient ) );
		$this->assertStringContainsString( '--sgs-choice-flow-note-gradient:linear-gradient(', $css );
		$this->assertStringContainsString( '--sgs-choice-flow-note-hover-gradient:linear-gradient(', $css );
	}

	/**
	 * A flat hover colour covers a resting gradient.
	 */
	public function test_a_flat_hover_colour_covers_a_resting_gradient(): void {
		$css = $this->css( array( 'stageNoteColourGradient' => 'linear-gradient(90deg,#000000 0%,#ffffff 100%)', 'stageNoteHoverColour' => 'primary' ) );
		$this->assertStringContainsString( '--sgs-choice-flow-note-hover-gradient:none', $css );
	}
}
