<?php
/**
 * R109: a button whose hover changes its gap eases the gap over the instance's own hover movement duration and easing
 * (the draft: gap .3s cubic-bezier(.2,.8,.2,1)), not the preset's 0.18s default.
 *
 * Run: php vendor/bin/phpunit --filter FixR109Test
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class FixR109Test extends TestCase {
	use BlockHarnessRenderTrait;

	/** Every CSS declaration of the render that mentions `gap`, other than the hover `gap:14px` value itself. */
	private function gap_transition_decls(): array {
		$out = $this->render_block(
			'sgs/button',
			array(
				'text'         => 'Read our story',
				'url'          => '#',
				'icon'         => 'arrow-right',
				'iconGapHover' => array( 'desktop' => '14px' ),
				'sgsMotion'    => array(
					'v'        => 1,
					'elements' => array(
						'root' => array(
							'hover' => array(
								'state' => array(
									'values' => array(
										'duration' => 300,
										'easing'   => 'cubic-bezier(0.2, 0.8, 0.2, 1)',
									),
								),
							),
						),
					),
				),
			)
		);
		preg_match_all( '/([a-z-]*gap[a-z-]*)\s*:\s*([^;}]+)/i', $out['css'], $m, PREG_SET_ORDER );
		$decls = array();
		foreach ( $m as $d ) {
			if ( 'gap' === $d[1] ) { // The hover gap value itself.
				continue;
			}
			$decls[] = $d[1] . ':' . $d[2];
		}
		// A shorthand `transition` that names gap also counts.
		preg_match_all( '/transition\s*:\s*([^;}]*\bgap\b[^;}]*)/i', $out['css'], $t );
		return array_merge( $decls, $t[1] );
	}

	public function test_gap_transition_uses_the_instances_movement_duration(): void {
		$joined = implode( ' | ', $this->gap_transition_decls() );
		$this->assertMatchesRegularExpression( '/300ms|0?\.3s/', $joined, "gap transition declarations are [{$joined}]; expected the movement duration 300ms" );
	}

	public function test_gap_transition_uses_the_instances_movement_easing(): void {
		$joined = implode( ' | ', $this->gap_transition_decls() );
		$this->assertMatchesRegularExpression( '/cubic-bezier\(0\.2,\s*0\.8,\s*0\.2,\s*1\)/', $joined, "gap transition declarations are [{$joined}]; expected the movement easing" );
	}

	/** The button's rendered CSS for the given attributes. */
	private function css_of( array $extra ): string {
		$out = $this->render_block( 'sgs/button', array_merge( array( 'text' => 'Read our story', 'url' => '#', 'icon' => 'arrow-right' ), $extra ) );
		return $out['css'];
	}

	private function motion_hover( array $values ): array {
		return array( 'v' => 1, 'elements' => array( 'root' => array( 'hover' => array( 'state' => array( 'values' => $values ) ) ) ) );
	}

	public function test_without_a_motion_hover_state_the_gap_follows_the_styles_hover_duration(): void {
		$css = $this->css_of( array( 'iconGapHover' => array( 'desktop' => '14px' ) ) );
		$this->assertStringContainsString( '--sgs-btn-gap-transition:var(--sgs-btn-transition-duration,0.18s);', $css );
		$this->assertStringNotContainsString( '--sgs-btn-gap-easing', $css, 'no movement easing is stated, so none is printed' );
	}

	public function test_a_token_duration_prints_as_its_custom_property(): void {
		$css = $this->css_of( array( 'iconGapHover' => array( 'desktop' => '14px' ), 'sgsMotion' => $this->motion_hover( array( 'duration' => 'token:duration.fast' ) ) ) );
		$this->assertMatchesRegularExpression( '/--sgs-btn-gap-transition:var\(--wp--custom--duration--fast[^;]*;/', $css );
	}

	public function test_no_hover_gap_prints_no_gap_transition_whatever_the_motion_says(): void {
		$css = $this->css_of( array( 'sgsMotion' => $this->motion_hover( array( 'duration' => 300, 'easing' => 'cubic-bezier(0.2, 0.8, 0.2, 1)' ) ) ) );
		$this->assertStringNotContainsString( '--sgs-btn-gap', $css );
	}

	public function test_a_motion_state_with_no_timing_keeps_the_styles_duration(): void {
		$css = $this->css_of( array( 'iconGapHover' => array( 'desktop' => '14px' ), 'sgsMotion' => $this->motion_hover( array( 'translateY' => -2 ) ) ) );
		$this->assertStringContainsString( '--sgs-btn-gap-transition:var(--sgs-btn-transition-duration,0.18s);', $css );
	}

	public function test_the_motion_emitters_transition_list_keeps_the_gap_entry(): void {
		// A hover motion state writes one scoped `transition` that replaces the stylesheet's: the gap entry rides along with the lift's.
		$entries = \SGS\Blocks\Motion\Sgs_Motion_Base_Transitions::entries( 'sgs/button', 'root' );
		$gap     = array_values( array_filter( $entries, static fn( $e ) => 0 === strpos( $e, 'gap ' ) ) );
		$this->assertCount( 1, $gap, 'the button root keeps a gap entry beside transform, translate and opacity: ' . implode( ' | ', $entries ) );
		$this->assertStringContainsString( '--sgs-btn-gap-easing', $gap[0] );
		$this->assertStringContainsString( '--sgs-btn-gap-transition', $gap[0] );
	}
}
