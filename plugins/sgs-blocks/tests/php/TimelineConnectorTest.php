<?php
/**
 * The timeline's connector line: it hides per device (`connectorHidden`, the shape sgs/process-steps uses) and can draw in once
 * when the timeline scrolls into view (`connectorDrawIn`), as the framework's Sweep band driven by the shared scroll reveal.
 * A timeline that sets neither prints exactly what it printed before.
 *
 * Run: php vendor/bin/phpunit --filter TimelineConnectorTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class TimelineConnectorTest extends TestCase {
	use BlockHarnessRenderTrait;

	private function block( array $extra = array(), string $orientation = 'horizontal' ): array {
		return $this->render_block(
			'sgs/timeline',
			array_merge(
				array(
					'orientation' => $orientation,
					'entries'     => array(
						array( 'date' => '1962', 'title' => 'Opened', 'description' => 'x', 'icon' => '', 'image' => 0 ),
						array( 'date' => '1972', 'title' => 'Grew', 'description' => 'y', 'icon' => '', 'image' => 0 ),
					),
				),
				$extra
			)
		);
	}

	/** The rule body a media query holds for the line parts, or '' when none. */
	private function hide_rule( string $css, string $query ): string {
		$pattern = '/@media[^{]*' . $query . '[^{]*\{[^{}]*::before[^{}]*\{([^{}]*)\}\}/';
		return 1 === preg_match( $pattern, $css, $m ) ? $m[1] : '';
	}

	public function test_MUST_FAIL_on_old_code_a_device_marked_hidden_hides_the_line_and_its_dots_on_that_device_only(): void {
		$out = $this->block( array( 'connectorHidden' => array( 'tablet' => true, 'mobile' => true ) ) );
		$this->assertMatchesRegularExpression( '/::before,[^{}]*\.sgs-timeline__node[^{}]*\{visibility:hidden;\}/', $out['css'], 'the hidden devices carry one rule for the line, the dots and the progress fill' );
		$this->assertSame( 'visibility:hidden;', $this->hide_rule( $out['css'], '1023' ), 'tablet hides the line' );
		$this->assertDoesNotMatchRegularExpression( '/\.sgs-timeline(?:::before|\.[a-z-]+::before)[^{}]*\{visibility:hidden;\}(?!\})/', preg_replace( '/@media[^{]*\{.*?\}\}/s', '', $out['css'] ), 'the desktop rule is not printed when only tablet and mobile hide' );
	}

	public function test_MUST_FAIL_on_old_code_a_device_set_to_shown_after_a_hidden_one_shows_the_line_again(): void {
		$out = $this->block( array( 'connectorHidden' => array( 'desktop' => true, 'tablet' => false ) ) );
		$this->assertMatchesRegularExpression( '/::before[^{}]*\{visibility:hidden;\}/', $out['css'], 'desktop hides' );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*::before[^{}]*\{visibility:visible;\}\}/', $out['css'], 'tablet shows it again' );
	}

	public function test_no_hidden_device_prints_no_visibility_rule_for_the_line(): void {
		$none = $this->block();
		$this->assertStringNotContainsString( 'visibility:hidden', $none['css'] );
		$this->assertStringNotContainsString( 'sgs-timeline--line-draw', $none['html'] );
		$this->assertStringNotContainsString( 'data-sgs-me', $none['html'] );
		$empty = $this->block( array( 'connectorHidden' => array() ) );
		$uid = static fn( string $css ): string => (string) preg_replace( '/sgs-tl-[0-9a-f]+/', 'sgs-tl-x', $css );
		$this->assertSame( $uid( $none['css'] ), $uid( $empty['css'] ) );
	}

	public function test_MUST_FAIL_on_old_code_draw_in_marks_the_root_for_the_shared_scroll_reveal(): void {
		$out = $this->block( array( 'connectorDrawIn' => true ) );
		$this->assertMatchesRegularExpression( '/<div class="[^"]*\bsgs-timeline--line-draw\b[^"]*"[^>]*\bdata-sgs-me="scroll"/', $out['html'] );
	}

	public function test_MUST_FAIL_on_old_code_draw_in_carries_the_sweep_band_duration_and_delay(): void {
		$out = $this->block( array( 'connectorDrawIn' => true, 'connectorDrawMs' => 1400, 'connectorDrawDelayMs' => 200 ) );
		$this->assertStringContainsString( '--sgs-tl-draw-dur:1400ms', $out['css'] );
		$this->assertStringContainsString( '--sgs-tl-draw-delay:200ms', $out['css'] );
		$this->assertStringContainsString( '--sgs-tl-draw-grad:linear-gradient(90deg,#000 50%,transparent 50%)', $out['css'], 'a horizontal line sweeps left to right with the helper\'s own band' );
		$this->assertStringContainsString( '--sgs-tl-draw-rest:100% 0%', $out['css'] );
		$this->assertStringContainsString( '--sgs-tl-draw-end:0% 0%', $out['css'] );
	}

	public function test_a_vertical_line_sweeps_top_to_bottom_and_a_set_angle_wins(): void {
		$vertical = $this->block( array( 'connectorDrawIn' => true ), 'vertical' );
		$this->assertStringContainsString( '--sgs-tl-draw-grad:linear-gradient(180deg,#000 50%,transparent 50%)', $vertical['css'] );
		$this->assertStringContainsString( '--sgs-tl-draw-rest:0% 100%', $vertical['css'] );
		$this->assertStringNotContainsString( 'sgs-timeline--draw-angled', $vertical['html'] );

		$set = $this->block( array( 'connectorDrawIn' => true, 'connectorDrawAngle' => 270 ) );
		$this->assertStringContainsString( '--sgs-tl-draw-grad:linear-gradient(270deg,#000 50%,transparent 50%)', $set['css'] );
		$this->assertStringContainsString( 'sgs-timeline--draw-angled', $set['html'], 'a set angle holds at every width' );
	}

	public function test_draw_in_off_prints_none_of_it(): void {
		$off = $this->block( array( 'connectorDrawIn' => false, 'connectorDrawMs' => 900 ) );
		$this->assertStringNotContainsString( '--sgs-tl-draw', $off['css'] );
		$this->assertStringNotContainsString( 'data-sgs-me', $off['html'] );
	}

	/** The declarations style.scss gives a selector that contains the given text, joined. */
	private function scss_rules( string $needle ): string {
		$css = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/timeline/style.scss' );
		preg_match_all( '/([^{}\/;]+)\{([^{}]*)\}/', $css, $all, PREG_SET_ORDER );
		$out = '';
		foreach ( $all as $m ) {
			if ( false !== strpos( $m[1], $needle ) ) {
				$out .= $m[2];
			}
		}
		return $out;
	}

	public function test_MUST_FAIL_on_old_code_the_draw_plays_for_any_trigger_a_root_entrance_may_set(): void {
		// The renderer replaces the block's `data-sgs-me="scroll"` with a root entrance's own trigger (it joins only
		// `data-sgs-mc` and `data-sgs-fx`). With `load` the reveal never sets `data-sgs-in`, so the line must not wait for it.
		$run = $this->scss_rules( ".sgs-motion-ready .sgs-timeline--line-draw::before" );
		$this->assertStringContainsString( 'animation-name: sgs-tl-draw', $run, 'the draw is a keyframe animation on the line, not a transition waiting for data-sgs-in' );
		$held = $this->scss_rules( "data-sgs-me~='scroll']:not([data-sgs-in])::before" );
		$this->assertStringContainsString( 'animation-play-state: paused', $held, 'only a scroll-marked root with no data-sgs-in holds the first frame' );
		$this->assertStringNotContainsString( 'mask-position', $held, 'a load-trigger root must never be left at the hidden position' );
	}

	public function test_MUST_FAIL_on_old_code_the_draw_leaves_the_lines_own_transition_alone(): void {
		$this->assertStringNotContainsString( 'transition', $this->scss_rules( '.sgs-timeline--line-draw' ) );
	}
}
