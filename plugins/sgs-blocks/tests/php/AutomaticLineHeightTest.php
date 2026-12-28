<?php
/**
 * The Automatic line height (a line height unit of `normal`) prints the keyword, whatever number is held, for every device.
 *
 * Run with: vendor/bin/phpunit --filter AutomaticLineHeightTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class AutomaticLineHeightTest extends TestCase {

	protected function setUp(): void {
		if ( ! function_exists( 'sgs_typography_css_rule' ) ) {
			require_once dirname( __DIR__, 2 ) . '/includes/helpers-typography.php';
		}
	}

	public function test_normal_prints_the_keyword_and_no_number(): void {
		foreach ( array( array( 'desktop' => 1.2, 'mobile' => 1.1 ), 1.2, null ) as $held ) {
			$attributes = array_filter( array( 'lineHeight' => $held, 'lineHeightUnit' => 'normal' ) );
			$css        = sgs_typography_css_rule( $attributes, '', '.x', '', false, false, array( 'lineHeight' ) );
			$this->assertStringContainsString( '.x{line-height:normal;}', $css );
			$this->assertStringNotContainsString( '1.', $css );
		}
	}

	public function test_negative_control_an_empty_unit_prints_the_number(): void {
		$this->assertStringContainsString( 'line-height:1.2;', sgs_typography_css_rule( array( 'lineHeight' => 1.2, 'lineHeightUnit' => '' ), '', '.x' ) );
	}
}
