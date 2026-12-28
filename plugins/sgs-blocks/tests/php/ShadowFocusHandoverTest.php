<?php
/**
 * The shared shadow printer hands every shadow it prints to the focus ring (--sgs-focus-under).
 *
 * Run with: vendor/bin/phpunit --filter ShadowFocusHandoverTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

foreach ( array( 'helpers-responsive.php', 'helpers-tokens.php', 'helpers-css-safety.php', 'helpers-hover-state.php', 'helpers-shadow-layers.php', 'helpers-shadow-hover.php', 'helpers-colour-variants.php' ) as $sgs_file ) {
	require_once dirname( __DIR__, 2 ) . '/includes/' . $sgs_file;
}

final class ShadowFocusHandoverTest extends TestCase {

	/** Every `box-shadow:X` of the CSS is followed by `--sgs-focus-under:X`.
	 *
	 * @param string $css Declarations or rules.
	 */
	private function assert_paired( string $css ): void {
		preg_match_all( '/(?<![-\w])box-shadow:([^;{}]+);(?!--sgs-focus-under:\1)/', $css, $unpaired );
		$this->assertSame( array(), array_values( array_diff( $unpaired[1], array( 'none' ) ) ) );
	}

	public function test_resting_and_hover_values_are_both_handed_over(): void {
		$decls = sgs_shadow_decls(
			array(
				'boxShadow'       => '0 4 0 0',
				'boxShadowHover'  => '0 9 0 0',
				'boxShadowColour' => '#112233',
			),
			array(
				'base'   => 'boxShadow',
				'colour' => 'boxShadowColour',
				'hover'  => 'boxShadowHover',
			)
		);
		$this->assert_paired( implode( ';', $decls['normal'] ) . ';' );
		$this->assert_paired( implode( ';', $decls['hover'] ) . ';' );
		$this->assertContains( '--sgs-focus-under:0px 9px 0px 0px #112233', $decls['hover'] );
	}

	public function test_no_shadow_hands_over_nothing(): void {
		$this->assertSame( array(), sgs_shadow_box_decls( '', '' ) );
		$this->assertSame( array( 'box-shadow:none' ), sgs_shadow_box_decls( 'none', '' ) );
	}

	public function test_a_shadow_that_follows_a_cut_out_shape_is_left_alone(): void {
		$decls = sgs_shadow_decls(
			array(
				'boxShadow'       => '0 4 6 0',
				'boxShadowColour' => '#112233',
			),
			array(
				'base'         => 'boxShadow',
				'colour'       => 'boxShadowColour',
				'follow_shape' => true,
			)
		);
		$this->assertStringNotContainsString( '--sgs-focus-under', implode( ';', array_merge( $decls['normal'], $decls['hover'] ) ) );
	}
}
