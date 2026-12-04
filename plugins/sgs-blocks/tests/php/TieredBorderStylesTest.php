<?php
/**
 * Tests: a composite border (`{desktop|tablet|mobile: {width, style, colour}}`) takes the nine border styles, the same
 * set the shared border control offers and the assembler prints.
 *
 * Run with:
 *   vendor/bin/phpunit --filter TieredBorderStylesTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

/**
 * The style member of sgs_tiered_border_specs().
 */
final class TieredBorderStylesTest extends TestCase {

	/**
	 * Load the helper under test.
	 */
	public static function setUpBeforeClass(): void {
		require_once dirname( __DIR__, 2 ) . '/includes/helpers-tiered-border.php';
	}

	/**
	 * The style value the specs carry for a raw composite, or null when no style spec is produced.
	 *
	 * @param array $raw The composite.
	 * @return mixed
	 */
	private function style_of( array $raw ) {
		foreach ( sgs_tiered_border_specs( $raw ) as $spec ) {
			if ( 'border-style' === $spec['css'] ) {
				$transform = $spec['transform'];
				return $transform( $spec['value']['desktop'] );
			}
		}
		return null;
	}

	/**
	 * Every one of the nine styles is kept; an unknown keyword is dropped.
	 */
	public function test_the_nine_styles_pass_and_an_unknown_one_does_not(): void {
		foreach ( array( 'none', 'solid', 'dashed', 'dotted', 'double', 'groove', 'ridge', 'inset', 'outset' ) as $style ) {
			$this->assertSame( $style, $this->style_of( array( 'desktop' => array( 'style' => $style ) ) ), $style );
		}
		$this->assertNull( $this->style_of( array( 'desktop' => array( 'style' => 'wavy' ) ) ) );
	}
}
